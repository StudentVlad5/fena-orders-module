import { Router } from "express";
import { ordersController } from "../controllers/orders.controller.js";
import { idempotencyMiddleware } from "../middlewares/idempotency.middleware.js";

export const ordersRouter = Router();

ordersRouter.get("/", ordersController.getAll);
ordersRouter.get("/:id", ordersController.getById);
ordersRouter.post("/", idempotencyMiddleware, ordersController.create);
ordersRouter.post("/:id/pay", idempotencyMiddleware, ordersController.pay);
ordersRouter.post(
  "/:id/refund",
  idempotencyMiddleware,
  ordersController.refund,
);
