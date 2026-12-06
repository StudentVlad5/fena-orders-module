import { Queue } from "bullmq";
import { redis } from "../config/redis.js";
import { env } from "../config/env.js";
import { ExpireOrderJobData } from "../types/order.types.js";
import { SendOrderEmailJobData } from "../types/payment.types.js";
import { APP_CONSTANTS } from "../config/constants.js";

export const EXPIRATION_QUEUE_NAME = "order-expiration";
export const EMAIL_QUEUE_NAME = "order-emails";

export const orderExpirationQueue = new Queue<ExpireOrderJobData>(
  EXPIRATION_QUEUE_NAME,
  {
    connection: redis,
  },
);

export const orderEmailQueue = new Queue<SendOrderEmailJobData>(
  EMAIL_QUEUE_NAME,
  {
    connection: redis,
    defaultJobOptions: {
      attempts: APP_CONSTANTS.EMAIL_QUEUE_MAX_ATTEMPTS,
      backoff: {
        type: "exponential",
        delay: APP_CONSTANTS.EMAIL_QUEUE_BACKOFF_MS,
      },
      removeOnComplete: 100,
      removeOnFail: false,
    },
  },
);

export async function scheduleOrderExpiration(orderId: string): Promise<void> {
  const delayMs = env.ORDER_EXPIRATION_MINUTES * 60 * 1000;

  await orderExpirationQueue.add(
    "expire-unpaid-order",
    { orderId },
    {
      jobId: `expire-${orderId}`,
      delay: delayMs,
      removeOnComplete: true,
    },
  );
}

export async function enqueueOrderEmail(
  data: SendOrderEmailJobData,
): Promise<void> {
  await orderEmailQueue.add("send-confirmation-email", data, {
    jobId: `email-${data.emailLogId}`,
  });
}
