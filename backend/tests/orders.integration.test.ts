import crypto from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { redis } from "../src/config/redis.js";
import {
  orderExpirationQueue,
  orderEmailQueue,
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

  beforeAll(async () => {
    const suffix = Date.now();
    testCustomerEmail = `test.buyer.${suffix}@example.co.uk`;

    await prisma.customer.create({
      data: {
        name: "Integration Test Buyer",
        email: testCustomerEmail,
        deliveryCountryCode: "GB",
        orderCurrencyCode: "GBP",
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

  it("enforces Idempotency-Key, queues confirmation email, and processes full refund", async () => {
    const existingOrder = await prisma.order.findFirstOrThrow({
      where: {
        customer: { email: testCustomerEmail },
        status: OrderStatusEnum.PENDING,
      },
    });

    // Перевіряємо, що при створенні встановлено ~10-хвилинний термін оплати
    const ttlMs =
      new Date(existingOrder.expiresAt).getTime() -
      new Date(existingOrder.createdAt).getTime();
    expect(ttlMs).toBeGreaterThanOrEqual(9 * 60 * 1000);
    expect(ttlMs).toBeLessThanOrEqual(11 * 60 * 1000);

    // Невдала спроба оплати залишає статус PENDING
    const failRes = await request(app)
      .post(`/api/orders/${existingOrder.id}/pay`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({ outcome: PaymentOutcomeEnum.FAILURE });

    expect(failRes.status).toBe(200);
    expect(failRes.body.status).toBe(OrderStatusEnum.PENDING);

    // Успішна оплата
    const paymentIdempotencyKey = crypto.randomUUID();
    const payRes1 = await request(app)
      .post(`/api/orders/${existingOrder.id}/pay`)
      .set("Idempotency-Key", paymentIdempotencyKey)
      .send({ outcome: PaymentOutcomeEnum.SUCCESS });

    expect(payRes1.status).toBe(200);
    expect(payRes1.body.status).toBe(OrderStatusEnum.PAID);
    expect(payRes1.body.paymentTransactionId).toMatch(/^txn_fena_/);

    // Перевіряємо створення запису на відправку email у БД та задачі у черзі BullMQ
    const emailLog = await prisma.emailLog.findFirstOrThrow({
      where: { orderId: existingOrder.id },
    });
    expect(emailLog.recipient).toBe(testCustomerEmail);
    expect([EmailStatusEnum.QUEUED, EmailStatusEnum.SENT]).toContain(
      emailLog.status,
    );

    // Перевіряємо безпосередню роботу emailService (успіх + симуляція збою SMTP)
    emailService.setSimulateFailure(false);
    await expect(
      emailService.sendSimulatedEmail({
        to: testCustomerEmail,
        subject: emailLog.subject,
        body: "Test confirmation",
      }),
    ).resolves.toBeUndefined();

    emailService.setSimulateFailure(true);
    await expect(
      emailService.sendSimulatedEmail({
        to: testCustomerEmail,
        subject: emailLog.subject,
        body: "Test failure",
      }),
    ).rejects.toThrow(/503/);
    emailService.setSimulateFailure(false);

    // Повторний запит із тим самим Idempotency-Key повертає кеш
    const payRes2 = await request(app)
      .post(`/api/orders/${existingOrder.id}/pay`)
      .set("Idempotency-Key", paymentIdempotencyKey)
      .send({ outcome: PaymentOutcomeEnum.SUCCESS });

    expect(payRes2.status).toBe(200);
    expect(payRes2.headers["x-idempotent-replay"]).toBe("true");

    // Повний рефанд повертає кошти та відновлює залишок
    const refundRes = await request(app)
      .post(`/api/orders/${existingOrder.id}/refund`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({});

    expect(refundRes.status).toBe(200);
    expect(refundRes.body.status).toBe(OrderStatusEnum.REFUNDED);

    const restoredProduct = await prisma.product.findUniqueOrThrow({
      where: { id: limitedProductId },
    });
    expect(restoredProduct.inStock).toBe(1);
  });

  it("rejects payment on the 11th minute, marks order EXPIRED, and restores reserved stock", async () => {
    // 1. Створюємо нове замовлення (залишок стає 0)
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

    // 2. Імітуємо 11-ту хвилину після створення замовлення (expiresAt у минулому)
    const elevenMinutesAgo = new Date(Date.now() - 11 * 60 * 1000);
    await prisma.order.update({
      where: { id: orderId },
      data: {
        createdAt: elevenMinutesAgo,
        expiresAt: new Date(elevenMinutesAgo.getTime() + 10 * 60 * 1000), // прострочено на 1 хв
      },
    });

    // 3. Спроба оплатити на 11-й хвилині має повернути помилку 409
    const latePayRes = await request(app)
      .post(`/api/orders/${orderId}/pay`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({ outcome: PaymentOutcomeEnum.SUCCESS });

    expect(latePayRes.status).toBe(409);
    expect(latePayRes.body.error).toMatch(/expired/i);

    // 4. Замовлення переведено в EXPIRED, а товар повернувся на склад (inStock === 1)
    const finalOrder = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(finalOrder.status).toBe(OrderStatusEnum.EXPIRED);

    const restoredProduct = await prisma.product.findUniqueOrThrow({
      where: { id: limitedProductId },
    });
    expect(restoredProduct.inStock).toBe(1);
  });
});
