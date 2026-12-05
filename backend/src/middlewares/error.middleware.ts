import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { BusinessError } from "../types/errors.js";

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Validation error",
      details: err.errors.map((e) => `${e.path.join(".")}: ${e.message}`),
    });
    return;
  }

  if (err instanceof BusinessError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  console.error("[API Error]", err);
  res.status(500).json({ error: "Internal server error" });
}
