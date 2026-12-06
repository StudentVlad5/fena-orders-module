import crypto from "node:crypto";
import { Worker } from "bullmq";
import { EmailStatus, OrderStatus } from "@prisma/client";
import { redis } from "../config/redis.js";
import { prisma } from "../config/prisma.js";
import { APP_CONSTANTS } from "../config/constants.js";
import { logger } from "./logger.js";
import {
  EMAIL_QUEUE_NAME,
  EXPIRATION_QUEUE_NAME,
} from "../queues/order.queues.js";
import { ExpireOrderJobData } from "../types/order.types.js";
import { SendOrderEmailJobData } from "../types/payment.types.js";
import { EmailNotificationTypeEnum } from "../types/enums.js";
import { ordersService } from "../services/orders.service.js";
import { emailService } from "../services/email.service.js";

const WORKER_INSTANCE_ID = crypto.randomUUID();
const SWEEP_LOCK_KEY = "worker:sweep:lock";

let isShuttingDown = false;
let activeSweepPromise: Promise<void> | null = null;

/**
 * Atomic release of a distributed Redis lock (compare-and-delete via Lua).
 * Ensures that an instance deletes only its own lock, even if the TTL has already expired.
 */
async function releaseLock(lockKey: string, instanceId: string): Promise<void> {
  const luaScript = `
    if redis.call("GET", KEYS[1]) == ARGV[1] then
      return redis.call("DEL", KEYS[1])
    end
    return 0
  `;

  try {
    await redis.eval(luaScript, 1, lockKey, instanceId);
  } catch (err) {
    logger.warn("Failed to release Redis lock", {
      workerInstanceId: WORKER_INSTANCE_ID,
      lockKey,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

logger.info("Starting background workers", {
  workerInstanceId: WORKER_INSTANCE_ID,
});

/**
 * 1.Worker for automatic order cancellation after 10 minutes
 */
const expirationWorker = new Worker<ExpireOrderJobData>(
  EXPIRATION_QUEUE_NAME,
  async (job) => {
    const { orderId } = job.data;
    const expired = await ordersService.expireOrderIfUnpaid(orderId);
    if (expired) {
      logger.info("Order expired by scheduled job and stock restored", {
        workerInstanceId: WORKER_INSTANCE_ID,
        orderId,
        jobId: job.id,
      });
    }
  },
  { connection: redis },
);

/**
 * 2. Insurance Sweep-worker with distributed Redis lock, sorting by expiresAt and atomic release
 */
async function runOverdueSweep(): Promise<void> {
  if (isShuttingDown) return;

  const lockAcquired = await redis.set(
    SWEEP_LOCK_KEY,
    WORKER_INSTANCE_ID,
    "EX",
    APP_CONSTANTS.SWEEP_LOCK_TTL_SEC,
    "NX",
  );

  if (!lockAcquired) {
    return;
  }

  try {
    const overdueOrders = await prisma.order.findMany({
      where: {
        status: OrderStatus.PENDING,
        expiresAt: { lte: new Date() },
      },
      select: { id: true, expiresAt: true },
      orderBy: { expiresAt: "asc" },
      take: APP_CONSTANTS.SWEEP_BATCH_SIZE,
    });

    for (const order of overdueOrders) {
      if (isShuttingDown) break; // Interrupt the batch during shutdown to quickly release the lock.

      const expired = await ordersService.expireOrderIfUnpaid(order.id);
      if (expired) {
        logger.info("Overdue order expired by sweep worker", {
          workerInstanceId: WORKER_INSTANCE_ID,
          orderId: order.id,
          expiresAt: order.expiresAt.toISOString(),
        });
      }
    }
  } catch (err) {
    logger.error("Sweep worker iteration failed", {
      workerInstanceId: WORKER_INSTANCE_ID,
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    await releaseLock(SWEEP_LOCK_KEY, WORKER_INSTANCE_ID);
  }
}

const sweepInterval = setInterval(() => {
  if (activeSweepPromise || isShuttingDown) return;

  activeSweepPromise = runOverdueSweep().finally(() => {
    activeSweepPromise = null;
  });
}, APP_CONSTANTS.SWEEP_INTERVAL_MS);

/**
 * 3. Worker for asynchronous email sending with separation of SMTP and DB errors
 */
const emailWorker = new Worker<SendOrderEmailJobData>(
  EMAIL_QUEUE_NAME,
  async (job) => {
    const { emailLogId, orderId, type } = job.data;
    const lockKey = `worker:email:lock:${emailLogId}`;

    const lockAcquired = await redis.set(
      lockKey,
      WORKER_INSTANCE_ID,
      "EX",
      APP_CONSTANTS.EMAIL_PROCESSING_LOCK_TTL_SEC,
      "NX",
    );

    if (!lockAcquired) {
      // Throw an error to prevent BullMQ from considering the job completed, and retry it later
      throw new Error(
        `Email lock ${lockKey} is currently held by another worker instance`,
      );
    }

    try {
      const emailLog = await prisma.emailLog.findUnique({
        where: { id: emailLogId },
        include: {
          order: { include: { items: true } },
        },
      });

      if (!emailLog || emailLog.status === EmailStatus.SENT) {
        return;
      }

      const attemptNumber = job.attemptsMade + 1;
      const maxAttempts =
        job.opts.attempts ?? APP_CONSTANTS.EMAIL_QUEUE_MAX_ATTEMPTS;

      await prisma.emailLog.update({
        where: { id: emailLogId },
        data: { attempts: attemptNumber },
      });

      const body =
        type === EmailNotificationTypeEnum.ORDER_PAID
          ? `Thank you for your order ${emailLog.order.orderNumber}. Total paid: ${emailLog.order.totalMinor} ${emailLog.order.currencyCode}.`
          : `Your order ${emailLog.order.orderNumber} has been fully refunded.`;

      // Isolated block for external SMTP delivery
      try {
        await emailService.sendSimulatedEmail({
          idempotencyKey: emailLog.id,
          to: emailLog.recipient,
          subject: emailLog.subject,
          body,
        });
      } catch (smtpErr) {
        const errorMessage =
          smtpErr instanceof Error ? smtpErr.message : "Unknown SMTP error";
        const isFinalAttempt = attemptNumber >= maxAttempts;

        await prisma.emailLog.update({
          where: { id: emailLogId },
          data: {
            status: isFinalAttempt ? EmailStatus.FAILED : EmailStatus.QUEUED,
            lastError: errorMessage,
          },
        });

        logger.warn("SMTP delivery attempt failed", {
          workerInstanceId: WORKER_INSTANCE_ID,
          orderId,
          emailLogId,
          attemptNumber,
          maxAttempts,
          error: errorMessage,
        });

        throw smtpErr;
      }

      // Isolated block for persisting the result in the database after successful SMTP delivery.
      // If the database is temporarily unavailable at this point, the error will NOT be recorded as an SMTP failure,
      // but the provider will reject the duplicate upon retry based on the idempotencyKey = emailLog.id.
      try {
        await prisma.emailLog.update({
          where: { id: emailLogId },
          data: {
            status: EmailStatus.SENT,
            lastError: null,
            sentAt: new Date(),
          },
        });
      } catch (dbErr) {
        logger.error(
          "SMTP succeeded, but failed to persist SENT status in PostgreSQL",
          {
            workerInstanceId: WORKER_INSTANCE_ID,
            orderId,
            emailLogId,
            idempotencyKey: emailLog.id,
            error: dbErr instanceof Error ? dbErr.message : String(dbErr),
          },
        );
        throw dbErr;
      }
    } finally {
      await releaseLock(lockKey, WORKER_INSTANCE_ID);
    }
  },
  { connection: redis },
);

/**
 * 4. Sequential Graceful Shutdown with Protection Timeout
 */
async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info("Shutting down worker gracefully", {
    workerInstanceId: WORKER_INSTANCE_ID,
    signal,
  });

  clearInterval(sweepInterval);

  const forceExitTimer = setTimeout(() => {
    logger.error("Graceful shutdown timed out, forcing exit", {
      workerInstanceId: WORKER_INSTANCE_ID,
      timeoutMs: APP_CONSTANTS.SHUTDOWN_TIMEOUT_MS,
    });
    process.exit(1);
  }, APP_CONSTANTS.SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  try {
    // 1. Спочатку зупиняємо прийом нових джобів і чекаємо завершення активних
    await expirationWorker.close();
    await emailWorker.close();

    // 2. Чекаємо завершення активного Sweep-циклу (він сам звільнить lock у finally)
    if (activeSweepPromise) {
      await activeSweepPromise;
    }

    // 3. Тільки після повної зупинки воркерів закриваємо інфраструктурні клієнти
    await prisma.$disconnect();
    await redis.quit();

    clearTimeout(forceExitTimer);
    logger.info("Worker shutdown completed cleanly", {
      workerInstanceId: WORKER_INSTANCE_ID,
    });
    process.exit(0);
  } catch (err) {
    logger.error("Graceful shutdown failed", {
      workerInstanceId: WORKER_INSTANCE_ID,
      error: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  }
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
