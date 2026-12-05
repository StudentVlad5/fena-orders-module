import { Redis } from "ioredis";
import { env } from "./env.js";

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null, // for BullMQ
});

redis.on("error", (err) => {
  console.error("[Redis] Connection error:", err.message);
});
