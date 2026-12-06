import dotenv from "dotenv";
import { z } from "zod";
import { APP_CONSTANTS } from "./constants.js";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  ORDER_EXPIRATION_MINUTES: z.coerce
    .number()
    .positive()
    .default(APP_CONSTANTS.ORDER_EXPIRATION_MINUTES),
  SIMULATE_EMAIL_FAILURE: z
    .string()
    .optional()
    .transform((val) => val === "true"),
});

export const env = envSchema.parse(process.env);
