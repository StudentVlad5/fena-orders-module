import { Request, Response, NextFunction } from "express";
import { redis } from "../config/redis.js";
import { IdempotencyCachedResponse } from "../types/payment.types.js";
import { APP_CONSTANTS } from "../config/constants.js";

const IDEMPOTENCY_TTL_SECONDS = APP_CONSTANTS.IDEMPOTENCY_CACHE_TTL_SEC; // 24 hours

export function idempotencyMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const key = req.header("Idempotency-Key");

  if (!key) {
    next();
    return;
  }

  const redisKey = `idempotency:${req.method}:${req.originalUrl}:${key}`;

  (async () => {
    const existingRaw = await redis.get(redisKey);

    if (existingRaw) {
      const existing: IdempotencyCachedResponse = JSON.parse(existingRaw);

      if (existing.status === "IN_PROGRESS") {
        res.status(409).json({
          error:
            "A request with this Idempotency-Key is currently being processed.",
        });
        return;
      }

      if (existing.status === "COMPLETED" && existing.statusCode) {
        res.setHeader("X-Idempotent-Replay", "true");
        res.status(existing.statusCode).json(existing.body);
        return;
      }
    }

    const acquired = await redis.set(
      redisKey,
      JSON.stringify({
        status: "IN_PROGRESS",
      } satisfies IdempotencyCachedResponse),
      "EX",
      APP_CONSTANTS.IDEMPOTENCY_LOCK_TTL_SEC,
      "NX",
    );

    if (!acquired) {
      res.status(409).json({
        error:
          "Concurrent duplicate request detected for this Idempotency-Key.",
      });
      return;
    }

    const originalJson = res.json.bind(res);
    res.json = (body: unknown) => {
      const statusCode = res.statusCode;

      if (statusCode >= 200 && statusCode < 500) {
        const payload: IdempotencyCachedResponse = {
          status: "COMPLETED",
          statusCode,
          body,
        };
        void redis.set(
          redisKey,
          JSON.stringify(payload),
          "EX",
          IDEMPOTENCY_TTL_SECONDS,
        );
      } else {
        void redis.del(redisKey);
      }

      return originalJson(body);
    };

    next();
  })().catch(next);
}
