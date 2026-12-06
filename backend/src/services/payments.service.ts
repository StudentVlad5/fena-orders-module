import crypto from "node:crypto";
import { EmailStatus, OrderStatus, Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import {
  EmailNotificationTypeEnum,
  PaymentOutcomeEnum,
} from "../types/enums.js";
import { BusinessError } from "../types/errors.js";
import { ordersService } from "./orders.service.js";
import { enqueueOrderEmail } from "../queues/order.queues.js";
import { APP_CONSTANTS } from "../config/constants.js";

const ORDER_DETAILS_INCLUDE = {
  customer: true,
  items: true,
  paymentAttempts: { orderBy: { createdAt: "desc" } },
  emailLogs: { orderBy: { createdAt: "desc" } },
} satisfies Prisma.OrderInclude;

export const paymentsService = {
  async simulatePayment(
    orderId: string,
    outcome: PaymentOutcomeEnum,
    idempotencyKey?: string,
  ) {
    const existingOrder = await prisma.order.findUnique({
      where: { id: orderId },
      include: { customer: true },
    });

    if (!existingOrder) {
      throw new BusinessError(404, "Order not found.");
    }

    if (
      existingOrder.status === OrderStatus.PENDING &&
      existingOrder.expiresAt <= new Date()
    ) {
      await ordersService.expireOrderIfUnpaid(orderId);
      throw new BusinessError(
        409,
        "Order has expired and can no longer be paid.",
      );
    }

    if (existingOrder.status !== OrderStatus.PENDING) {
      throw new BusinessError(
        409,
        `Cannot process payment for order in status "${existingOrder.status}".`,
      );
    }

    if (outcome === PaymentOutcomeEnum.FAILURE) {
      await prisma.paymentAttempt.create({
        data: {
          orderId,
          success: false,
          failureReason: "Simulated card decline (insufficient funds)",
          idempotencyKey: idempotencyKey ?? null,
        },
      });

      return prisma.order.findUnique({
        where: { id: orderId },
        include: ORDER_DETAILS_INCLUDE,
      });
    }

    const providerTransactionId = `${APP_CONSTANTS.PAYMENT_TXN_PREFIX}_${crypto.randomUUID()}`;

    const { updatedOrder, emailLog } = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: {
          id: orderId,
          status: OrderStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
        data: {
          status: OrderStatus.PAID,
          paymentTransactionId: providerTransactionId,
          paidAt: new Date(),
        },
      });

      if (updated.count === 0) {
        throw new BusinessError(
          409,
          "Order is no longer payable (already paid or expired).",
        );
      }

      await tx.paymentAttempt.create({
        data: {
          orderId,
          success: true,
          providerTransactionId,
          idempotencyKey: idempotencyKey ?? null,
        },
      });

      await tx.customer.update({
        where: { id: existingOrder.customerId },
        data: { completedOrdersCount: { increment: 1 } },
      });

      const createdEmailLog = await tx.emailLog.create({
        data: {
          orderId,
          recipient: existingOrder.customer.email,
          subject: `Order Confirmation — ${existingOrder.orderNumber}`,
          status: EmailStatus.QUEUED,
        },
      });

      const fullOrder = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: ORDER_DETAILS_INCLUDE,
      });

      return { updatedOrder: fullOrder, emailLog: createdEmailLog };
    });

    await enqueueOrderEmail({
      emailLogId: emailLog.id,
      orderId: updatedOrder.id,
      type: EmailNotificationTypeEnum.ORDER_PAID,
    });

    return updatedOrder;
  },

  async requestFullRefund(orderId: string) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { customer: true, items: true },
    });

    if (!order) {
      throw new BusinessError(404, "Order not found.");
    }

    if (order.status !== OrderStatus.PAID) {
      throw new BusinessError(
        409,
        `Only PAID orders can be refunded. Current status: "${order.status}".`,
      );
    }

    if (!order.paymentTransactionId) {
      throw new BusinessError(
        400,
        "Missing provider payment transaction reference for refund.",
      );
    }

    const refundTransactionId = `${APP_CONSTANTS.REFUND_TXN_PREFIX}_${crypto.randomUUID()}`;

    const { refundedOrder, emailLog } = await prisma.$transaction(
      async (tx) => {
        const updated = await tx.order.updateMany({
          where: {
            id: orderId,
            status: OrderStatus.PAID,
          },
          data: {
            status: OrderStatus.REFUNDED,
            refundTransactionId,
            refundedAt: new Date(),
          },
        });

        if (updated.count === 0) {
          throw new BusinessError(409, "Order was already refunded.");
        }

        for (const item of order.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { inStock: { increment: item.quantity } },
          });
        }

        // Releasing a one-time coupon upon a full return of an order
        await tx.discountCoupon.updateMany({
          where: { usedInOrderId: orderId },
          data: {
            usedInOrderId: null,
            usedAt: null,
          },
        });

        const createdEmailLog = await tx.emailLog.create({
          data: {
            orderId,
            recipient: order.customer.email,
            subject: `Full Refund Processed — ${order.orderNumber}`,
            status: EmailStatus.QUEUED,
          },
        });

        const fullOrder = await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          include: ORDER_DETAILS_INCLUDE,
        });

        return { refundedOrder: fullOrder, emailLog: createdEmailLog };
      },
    );

    await enqueueOrderEmail({
      emailLogId: emailLog.id,
      orderId: refundedOrder.id,
      type: EmailNotificationTypeEnum.ORDER_REFUNDED,
    });

    return refundedOrder;
  },
};
