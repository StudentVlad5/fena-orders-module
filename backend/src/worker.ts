import { Worker } from "bullmq";
import { EmailStatus, OrderStatus } from "@prisma/client";
import { redis } from "./config/redis.js";
import { prisma } from "./config/prisma.js";
import {
  EMAIL_QUEUE_NAME,
  EXPIRATION_QUEUE_NAME,
} from "./queues/order.queues.js";
import { ExpireOrderJobData } from "./types/order.types.js";
import { SendOrderEmailJobData } from "./types/payment.types.js";
import { EmailNotificationTypeEnum } from "./types/enums.js";
import { ordersService } from "./services/orders.service.js";
import { emailService } from "./services/email.service.js";

console.log("[Worker] Starting background workers...");

const expirationWorker = new Worker<ExpireOrderJobData>(
  EXPIRATION_QUEUE_NAME,
  async (job) => {
    const { orderId } = job.data;
    const expired = await ordersService.expireOrderIfUnpaid(orderId);
    if (expired) {
      console.log(
        `[ExpirationWorker] Order ${orderId} marked as EXPIRED and stock restored.`,
      );
    }
  },
  { connection: redis },
);

const sweepInterval = setInterval(async () => {
  try {
    const overdueOrders = await prisma.order.findMany({
      where: {
        status: OrderStatus.PENDING,
        expiresAt: { lte: new Date() },
      },
      select: { id: true },
      take: 50,
    });

    for (const order of overdueOrders) {
      const expired = await ordersService.expireOrderIfUnpaid(order.id);
      if (expired) {
        console.log(
          `[SweepWorker] Overdue order ${order.id} marked as EXPIRED.`,
        );
      }
    }
  } catch (err) {
    console.error("[SweepWorker] Error checking overdue orders:", err);
  }
}, 15_000);

const emailWorker = new Worker<SendOrderEmailJobData>(
  EMAIL_QUEUE_NAME,
  async (job) => {
    const { emailLogId, orderId, type } = job.data;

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

    try {
      const body =
        type === EmailNotificationTypeEnum.ORDER_PAID
          ? `Thank you for your order ${emailLog.order.orderNumber}. Total paid: ${emailLog.order.totalMinor} ${emailLog.order.currencyCode}.`
          : `Your order ${emailLog.order.orderNumber} has been fully refunded.`;

      await emailService.sendSimulatedEmail({
        to: emailLog.recipient,
        subject: emailLog.subject,
        body,
      });

      await prisma.emailLog.update({
        where: { id: emailLogId },
        data: {
          status: EmailStatus.SENT,
          attempts: attemptNumber,
          lastError: null,
          sentAt: new Date(),
        },
      });
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Unknown email error";
      const maxAttempts = job.opts.attempts ?? 4;
      const isFinalAttempt = attemptNumber >= maxAttempts;

      await prisma.emailLog.update({
        where: { id: emailLogId },
        data: {
          status: isFinalAttempt ? EmailStatus.FAILED : EmailStatus.QUEUED,
          attempts: attemptNumber,
          lastError: errorMessage,
        },
      });

      console.warn(
        `[EmailWorker] Attempt ${attemptNumber}/${maxAttempts} failed for order ${orderId}: ${errorMessage}`,
      );

      throw err;
    }
  },
  { connection: redis },
);

async function shutdown() {
  console.log("[Worker] Shutting down gracefully...");
  clearInterval(sweepInterval);
  await expirationWorker.close();
  await emailWorker.close();
  await prisma.$disconnect();
  await redis.quit();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
