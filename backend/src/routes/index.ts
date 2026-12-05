import { Router } from "express";
import { ordersRouter } from "./orders.routes.js";
import { productsRouter } from "./products.routes.js";
import { customersRouter } from "./customers.routes.js";
import { systemRouter } from "./system.routes.js";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

apiRouter.use("/orders", ordersRouter);
apiRouter.use("/products", productsRouter);
apiRouter.use("/customers", customersRouter);
apiRouter.use("/system", systemRouter);
