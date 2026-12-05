import { OrderStatus } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { CurrencyCodeEnum, OrderStatusEnum } from "../types/enums.js";
import { CreateOrderDto } from "../types/order.types.js";
import { BusinessError } from "../types/errors.js";
import { pricingService } from "./pricing.service.js";
import { scheduleOrderExpiration } from "../queues/order.queues.js";

export const ordersService = {
  async createOrder(input: CreateOrderDto) {
    const email = input.customerEmail.trim().toLowerCase();

    const customer = await prisma.customer.findUnique({
      where: { email },
      include: {
        deliveryCountry: true,
        orderCurrency: true,
        discountCoupons: true,
      },
    });

    if (!customer) {
      throw new BusinessError(
        404,
        `Customer with email "${input.customerEmail}" does not exist.`,
      );
    }

    const quantityByProduct = new Map<string, number>();
    for (const item of input.items) {
      quantityByProduct.set(
        item.productId,
        (quantityByProduct.get(item.productId) ?? 0) + item.quantity,
      );
    }

    const productIds = Array.from(quantityByProduct.keys());
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
    });

    if (products.length !== productIds.length) {
      throw new BusinessError(
        400,
        "One or more requested products do not exist.",
      );
    }

    const pricedItems = products.map((product) => {
      const quantity = quantityByProduct.get(product.id)!;
      const unitPriceMinor =
        customer.orderCurrencyCode === CurrencyCodeEnum.GBP
          ? product.gbpMinor
          : product.eurMinor;

      if (unitPriceMinor == null) {
        throw new BusinessError(
          400,
          `Product "${product.name}" is not available in currency ${customer.orderCurrencyCode}.`,
        );
      }

      return {
        productId: product.id,
        productName: product.name,
        categoryCode: product.categoryCode,
        quantity,
        unitPriceMinor,
        allowSellingWhenOutOfStock: product.allowSellingWhenOutOfStock,
      };
    });

    let appliedCoupon = null;
    if (input.couponCode && input.couponCode.trim() !== "") {
      const normalizedCode = input.couponCode.trim().toUpperCase();
      const coupon = customer.discountCoupons.find(
        (c) => c.code.toUpperCase() === normalizedCode,
      );

      if (!coupon) {
        throw new BusinessError(
          400,
          `Coupon "${input.couponCode}" is not valid for this customer.`,
        );
      }
      if (coupon.expired) {
        throw new BusinessError(400, `Coupon "${coupon.code}" has expired.`);
      }

      appliedCoupon = coupon;
    }

    const pricing = pricingService.calculateOrderPricing(
      pricedItems,
      customer.deliveryCountry.vatRatePercent,
      appliedCoupon,
    );

    const expiresAt = new Date(
      Date.now() + env.ORDER_EXPIRATION_MINUTES * 60 * 1000,
    );
    const orderNumber = `ORD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    const order = await prisma.$transaction(async (tx) => {
      for (const item of pricedItems) {
        if (!item.allowSellingWhenOutOfStock) {
          const updated = await tx.product.updateMany({
            where: {
              id: item.productId,
              inStock: { gte: item.quantity },
            },
            data: {
              inStock: { decrement: item.quantity },
            },
          });

          if (updated.count === 0) {
            throw new BusinessError(
              409,
              `Insufficient stock for product "${item.productName}".`,
            );
          }
        } else {
          await tx.product.update({
            where: { id: item.productId },
            data: { inStock: { decrement: item.quantity } },
          });
        }
      }

      return tx.order.create({
        data: {
          orderNumber,
          customerId: customer.id,
          deliveryCountryCode: customer.deliveryCountryCode,
          currencyCode: customer.orderCurrencyCode,
          status: OrderStatus.PENDING,
          subtotalMinor: pricing.subtotalMinor,
          discountMinor: pricing.discountMinor,
          taxRatePercent: pricing.taxRatePercent,
          taxMinor: pricing.taxMinor,
          totalMinor: pricing.totalMinor,
          appliedCouponId: appliedCoupon?.id ?? null,
          appliedCouponCode: appliedCoupon?.code ?? null,
          expiresAt,
          items: {
            create: pricing.items.map((item) => ({
              productId: item.productId,
              productName: item.productName,
              productCategoryCode: item.productCategoryCode,
              quantity: item.quantity,
              unitPriceMinor: item.unitPriceMinor,
              discountMinor: item.discountMinor,
              lineTotalMinor: item.lineTotalMinor,
            })),
          },
        },
        include: {
          customer: true,
          items: true,
          paymentAttempts: true,
          emailLogs: true,
        },
      });
    });

    await scheduleOrderExpiration(order.id);

    return order;
  },

  async expireOrderIfUnpaid(orderId: string): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      });

      if (!order || order.status !== OrderStatus.PENDING) {
        return false;
      }

      if (order.expiresAt > new Date()) {
        return false;
      }

      const updated = await tx.order.updateMany({
        where: {
          id: order.id,
          status: OrderStatus.PENDING,
        },
        data: {
          status: OrderStatus.EXPIRED,
        },
      });

      if (updated.count === 0) {
        return false;
      }

      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { inStock: { increment: item.quantity } },
        });
      }

      await tx.customer.update({
        where: { id: order.customerId },
        data: { abandonedOrdersCount: { increment: 1 } },
      });

      return true;
    });
  },

  async listOrders(status?: OrderStatusEnum) {
    return prisma.order.findMany({
      where: status ? { status: status as OrderStatus } : undefined,
      include: {
        customer: {
          select: { id: true, name: true, email: true },
        },
        items: true,
      },
      orderBy: { createdAt: "desc" },
    });
  },

  async getOrderById(orderId: string) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        customer: true,
        deliveryCountry: true,
        currency: true,
        items: true,
        paymentAttempts: { orderBy: { createdAt: "desc" } },
        emailLogs: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!order) {
      throw new BusinessError(404, "Order not found.");
    }

    return order;
  },
};
