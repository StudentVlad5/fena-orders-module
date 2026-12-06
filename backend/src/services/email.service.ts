import { env } from "../config/env.js";
import { redis } from "../config/redis.js";
import { APP_CONSTANTS } from "../config/constants.js";
import { logger } from "../utils/logger.js";

const SIMULATE_FAILURE_REDIS_KEY = "system:simulate-email-failure";

export const emailService = {
  async setSimulateFailure(value: boolean): Promise<void> {
    await redis.set(SIMULATE_FAILURE_REDIS_KEY, value ? "true" : "false");
  },

  async getSimulateFailure(): Promise<boolean> {
    const val = await redis.get(SIMULATE_FAILURE_REDIS_KEY);
    if (val === null) {
      return env.SIMULATE_EMAIL_FAILURE;
    }
    return val === "true";
  },

  async sendSimulatedEmail(params: {
    idempotencyKey: string;
    to: string;
    subject: string;
    body: string;
  }): Promise<void> {
    await new Promise((resolve) =>
      setTimeout(resolve, APP_CONSTANTS.EMAIL_SIMULATION_DELAY_MS),
    );

    const shouldFail = await this.getSimulateFailure();
    if (shouldFail) {
      throw new Error(
        "Simulated SMTP provider timeout (503 Service Unavailable)",
      );
    }

    // In production, the `Idempotency-Key` is passed in the header of the provider's SMTP/HTTP API.
    logger.info("Email dispatched to provider", {
      idempotencyKey: params.idempotencyKey,
      to: params.to,
      subject: params.subject,
    });
  },
};
