import express from "express";
import cors from "cors";
import { apiRouter } from "./routes/index.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use("/api", apiRouter);
  app.use(errorMiddleware);
  return app;
}
