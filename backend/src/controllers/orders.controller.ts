import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { OrderStatusEnum, PaymentOutcomeEnum } from "../types/enums.js";
import { ordersService } from "../services/orders.service.js";
import { paymentsService } from "../services/payments.service.js";

const createOrderSchema = z.object({
  customerEmail: z.string().email("Valid email is required"),
  couponCode: z.string().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive(),
      }),
    )
    .min(1, "Order must contain at least one product"),
});

const simulatePaymentSchema = z.object({
  outcome: z.nativeEnum(PaymentOutcomeEnum),
});

export const ordersController = {
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const statusParam = req.query.status as string | undefined;
      const status =
        statusParam &&
        Object.values(OrderStatusEnum).includes(statusParam as OrderStatusEnum)
          ? (statusParam as OrderStatusEnum)
          : undefined;

      const customerId = req.query.customerId
        ? String(req.query.customerId)
        : undefined;
      const page = req.query.page ? Number(req.query.page) : 1;
      const limit = req.query.limit ? Number(req.query.limit) : 10;

      const result = await ordersService.listOrders({
        status,
        customerId,
        page,
        limit,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const order = await ordersService.getOrderById(String(req.params.id));
      res.json(order);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = createOrderSchema.parse(req.body);
      const order = await ordersService.createOrder(dto);
      res.status(201).json(order);
    } catch (err) {
      next(err);
    }
  },

  async pay(req: Request, res: Response, next: NextFunction) {
    try {
      const { outcome } = simulatePaymentSchema.parse(req.body);
      const idempotencyKey = req.header("Idempotency-Key");
      const order = await paymentsService.simulatePayment(
        String(req.params.id),
        outcome,
        idempotencyKey,
      );
      res.json(order);
    } catch (err) {
      next(err);
    }
  },

  async refund(req: Request, res: Response, next: NextFunction) {
    try {
      const order = await paymentsService.requestFullRefund(
        String(req.params.id),
      );
      res.json(order);
    } catch (err) {
      next(err);
    }
  },
};
