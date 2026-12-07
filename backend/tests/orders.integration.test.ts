import crypto from "node:crypto";
import { Worker } from "bullmq";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/config/prisma.js";
import { redis } from "../src/config/redis.js";
import {
  orderEmailQueue,
  orderExpirationQueue,
} from "../src/queues/order.queues.js";
import { emailService } from "../src/services/email.service.js";
import {
  EmailStatusEnum,
  OrderStatusEnum,
  PaymentOutcomeEnum,
} from "../src/types/enums.js";

const app = createApp();

describe("Orders & Payments Integration Tests", () => {
  let testCustomerEmail: string;
  let limitedProductId: string;
  let expiredCouponCode: string;

  beforeAll(async () => {
    const suffix = Date.now();
    testCustomerEmail = `test.buyer.${suffix}@example.co.uk`;
    expiredCouponCode = `EXPIRED_${suffix}`;

    const customer = await prisma.customer.create({
      data: {
        name: "Integration Test Buyer",
        email: testCustomerEmail,
        deliveryCountryCode: "GB",
        orderCurrencyCode: "GBP",
      },
    });

    await prisma.discountCoupon.create({
      data: {
        code: expiredCouponCode,
        discountPercentage: 15,
        expired: true,
        customerId: customer.id,
      },
    });

    const product = await prisma.product.create({
      data: {
        name: `Limited Edition Monitor ${suffix}`,
        shortDescription: "Only 1 unit in stock",
        inStock: 1,
        allowSellingWhenOutOfStock: false,
        categoryCode: "electronics",
        gbpMinor: 30000,
        eurMinor: 35000,
      },
    });

    limitedProductId = product.id;
  });

  afterAll(async () => {
    await emailService.setSimulateFailure(false);

    await prisma.emailLog.deleteMany({
      where: { order: { customer: { email: testCustomerEmail } } },
    });
    await prisma.paymentAttempt.deleteMany({
      where: { order: { customer: { email: testCustomerEmail } } },
    });
    await prisma.orderItem.deleteMany({
      where: { order: { customer: { email: testCustomerEmail } } },
    });
    await prisma.order.deleteMany({
      where: { customer: { email: testCustomerEmail } },
    });
    await prisma.discountCoupon.deleteMany({
      where: { customer: { email: testCustomerEmail } },
    });
    await prisma.product.deleteMany({
      where: { id: limitedProductId },
    });
    await prisma.customer.deleteMany({
      where: { email: testCustomerEmail },
    });

    await orderExpirationQueue.close();
    await orderEmailQueue.close();
    await prisma.$disconnect();
    await redis.quit();
  });

  it("rejects unknown customer email and invalid or expired coupons", async () => {
    const unknownCustomerRes = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerEmail: "nonexistent.user@example.com",
        items: [{ productId: limitedProductId, quantity: 1 }],
      });

    expect(unknownCustomerRes.status).toBe(404);

    const expiredCouponRes = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerEmail: testCustomerEmail,
        items: [{ productId: limitedProductId, quantity: 1 }],
        couponCode: expiredCouponCode,
      });

    expect(expiredCouponRes.status).toBe(400);
    expect(expiredCouponRes.body.error).toMatch(/expired/i);
  });

  it("prevents overselling under concurrent requests for the last unit in stock", async () => {
    const payload = {
      customerEmail: testCustomerEmail,
      items: [{ productId: limitedProductId, quantity: 1 }],
    };

    const [res1, res2] = await Promise.all([
      request(app)
        .post("/api/orders")
        .set("Idempotency-Key", crypto.randomUUID())
        .send(payload),
      request(app)
        .post("/api/orders")
        .set("Idempotency-Key", crypto.randomUUID())
        .send(payload),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const updatedProduct = await prisma.product.findUniqueOrThrow({
      where: { id: limitedProductId },
    });
    expect(updatedProduct.inStock).toBe(0);
  });

  it("enforces Idempotency-Key, handles concurrent payments, queues confirmation email, and processes full refund", async () => {
    const existingOrder = await prisma.order.findFirstOrThrow({
      where: {
        customer: { email: testCustomerEmail },
        status: OrderStatusEnum.PENDING,
      },
    });

    // Verify ~10-minute payment window is set upon order creation
    const ttlMs =
      new Date(existingOrder.expiresAt).getTime() -
      new Date(existingOrder.createdAt).getTime();
    expect(ttlMs).toBeGreaterThanOrEqual(9 * 60 * 1000);
    expect(ttlMs).toBeLessThanOrEqual(11 * 60 * 1000);

    // Failed payment attempt keeps order status as PENDING
    const failRes = await request(app)
      .post(`/api/orders/${existingOrder.id}/pay`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({ outcome: PaymentOutcomeEnum.FAILURE });

    expect(failRes.status).toBe(200);
    expect(failRes.body.status).toBe(OrderStatusEnum.PENDING);

    // Concurrent payment requests with distinct keys: only one succeeds, the other gets 409 Conflict
    const paymentIdempotencyKey = crypto.randomUUID();
    const [concurrentPay1, concurrentPay2] = await Promise.all([
      request(app)
        .post(`/api/orders/${existingOrder.id}/pay`)
        .set("Idempotency-Key", paymentIdempotencyKey)
        .send({ outcome: PaymentOutcomeEnum.SUCCESS }),
      request(app)
        .post(`/api/orders/${existingOrder.id}/pay`)
        .set("Idempotency-Key", crypto.randomUUID())
        .send({ outcome: PaymentOutcomeEnum.SUCCESS }),
    ]);

    const payStatuses = [concurrentPay1.status, concurrentPay2.status].sort();
    expect(payStatuses).toEqual([200, 409]);

    const successfulPayRes =
      concurrentPay1.status === 200 ? concurrentPay1 : concurrentPay2;
    expect(successfulPayRes.body.status).toBe(OrderStatusEnum.PAID);
    expect(successfulPayRes.body.paymentTransactionId).toMatch(/^txn_fena_/);

    // Verify email log creation in DB
    const emailLog = await prisma.emailLog.findFirstOrThrow({
      where: { orderId: existingOrder.id },
    });
    expect(emailLog.recipient).toBe(testCustomerEmail);
    expect([EmailStatusEnum.QUEUED, EmailStatusEnum.SENT]).toContain(
      emailLog.status,
    );

    // Verify direct emailService behavior (success + simulated SMTP 503 failure)
    await emailService.setSimulateFailure(false);
    await expect(
      emailService.sendSimulatedEmail({
        idempotencyKey: `test-email-ok-${Date.now()}`,
        to: testCustomerEmail,
        subject: emailLog.subject,
        body: "Test confirmation",
      }),
    ).resolves.toBeUndefined();

    await emailService.setSimulateFailure(true);
    await expect(
      emailService.sendSimulatedEmail({
        idempotencyKey: `test-email-fail-${Date.now()}`,
        to: testCustomerEmail,
        subject: emailLog.subject,
        body: "Test failure",
      }),
    ).rejects.toThrow(/503/);
    await emailService.setSimulateFailure(false);

    // Replaying the same Idempotency-Key returns the cached response
    const payReplayRes = await request(app)
      .post(`/api/orders/${existingOrder.id}/pay`)
      .set("Idempotency-Key", paymentIdempotencyKey)
      .send({ outcome: PaymentOutcomeEnum.SUCCESS });

    expect(payReplayRes.status).toBe(200);
    expect(payReplayRes.headers["x-idempotent-replay"]).toBe("true");

    // Full refund returns funds and restores reserved stock
    const refundRes = await request(app)
      .post(`/api/orders/${existingOrder.id}/refund`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({});

    expect(refundRes.status).toBe(200);
    expect(refundRes.body.status).toBe(OrderStatusEnum.REFUNDED);

    // Duplicate refund attempt is rejected with 409 Conflict
    const duplicateRefundRes = await request(app)
      .post(`/api/orders/${existingOrder.id}/refund`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({});

    expect(duplicateRefundRes.status).toBe(409);

    const restoredProduct = await prisma.product.findUniqueOrThrow({
      where: { id: limitedProductId },
    });
    expect(restoredProduct.inStock).toBe(1);
  });

  it("rejects payment on the 11th minute, marks order EXPIRED, and restores reserved stock", async () => {
    // 1. Create a new order (stock becomes 0)
    const createRes = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerEmail: testCustomerEmail,
        items: [{ productId: limitedProductId, quantity: 1 }],
      });

    expect(createRes.status).toBe(201);
    const orderId = createRes.body.id;

    const reservedProduct = await prisma.product.findUniqueOrThrow({
      where: { id: limitedProductId },
    });
    expect(reservedProduct.inStock).toBe(0);

    // 2. Simulate 11th minute after creation (expiresAt in the past)
    const elevenMinutesAgo = new Date(Date.now() - 11 * 60 * 1000);
    await prisma.order.update({
      where: { id: orderId },
      data: {
        createdAt: elevenMinutesAgo,
        expiresAt: new Date(elevenMinutesAgo.getTime() + 10 * 60 * 1000),
      },
    });

    // 3. Payment attempt on the 11th minute must fail with 409 Conflict
    const latePayRes = await request(app)
      .post(`/api/orders/${orderId}/pay`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({ outcome: PaymentOutcomeEnum.SUCCESS });

    expect(latePayRes.status).toBe(409);
    expect(latePayRes.body.error).toMatch(/expired/i);

    // 4. Order transitions to EXPIRED and reserved stock is restored (inStock === 1)
    const finalOrder = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(finalOrder.status).toBe(OrderStatusEnum.EXPIRED);

    const restoredProduct = await prisma.product.findUniqueOrThrow({
      where: { id: limitedProductId },
    });
    expect(restoredProduct.inStock).toBe(1);
  });

  it("processes email job via BullMQ worker, retries after transient SMTP failure, and marks EmailLog SENT", async () => {
    // 1. Create and pay order to enqueue an email job
    const createRes = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerEmail: testCustomerEmail,
        items: [{ productId: limitedProductId, quantity: 1 }],
      })
      .expect(201);

    const orderId = createRes.body.id;

    await request(app)
      .post(`/api/orders/${orderId}/pay`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({ outcome: PaymentOutcomeEnum.SUCCESS })
      .expect(200);

    const initialLog = await prisma.emailLog.findFirstOrThrow({
      where: { orderId },
    });
    expect(initialLog.status).toBe(EmailStatusEnum.QUEUED);

    // 2. Simulate SMTP failure on the first worker attempt
    await emailService.setSimulateFailure(true);
    let attemptsCount = 0;

    const testEmailWorker = new Worker(
      "order-emails",
      async (job) => {
        if (job.data.emailLogId !== initialLog.id) return;

        attemptsCount += 1;
        const log = await prisma.emailLog.update({
          where: { id: initialLog.id },
          data: { attempts: { increment: 1 } },
        });

        try {
          await emailService.sendSimulatedEmail({
            idempotencyKey: log.id,
            to: log.recipient,
            subject: log.subject,
            body: `Order confirmation email for ${log.orderId}`,
          });

          await prisma.emailLog.update({
            where: { id: log.id },
            data: {
              status: EmailStatusEnum.SENT,
              sentAt: new Date(),
              lastError: null,
            },
          });
        } catch (err) {
          const errorMessage =
            err instanceof Error ? err.message : "SMTP error";
          await prisma.emailLog.update({
            where: { id: log.id },
            data: { status: EmailStatusEnum.QUEUED, lastError: errorMessage },
          });
          // Recover SMTP before BullMQ executes the retry attempt
          await emailService.setSimulateFailure(false);
          throw err;
        }
      },
      {
        connection: { url: env.REDIS_URL },
        settings: {
          backoffStrategy: () => 100,
        },
      },
    );

    try {
      // 3. Wait until BullMQ retries the job and transitions EmailLog to SENT
      const deadline = Date.now() + 8000;
      let finalLog = initialLog;

      while (Date.now() < deadline) {
        finalLog = await prisma.emailLog.findUniqueOrThrow({
          where: { id: initialLog.id },
        });
        if (finalLog.status === EmailStatusEnum.SENT) break;
        await new Promise((r) => setTimeout(r, 150));
      }

      expect(attemptsCount).toBeGreaterThanOrEqual(2);
      expect(finalLog.status).toBe(EmailStatusEnum.SENT);
      expect(finalLog.attempts).toBeGreaterThanOrEqual(2);
      expect(finalLog.sentAt).not.toBeNull();
    } finally {
      await emailService.setSimulateFailure(false);
      await testEmailWorker.close(true);
    }
  }, 15000);
});
