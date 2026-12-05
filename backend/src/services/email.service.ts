import { env } from "../config/env.js";

let simulateFailureFlag = env.SIMULATE_EMAIL_FAILURE;

export const emailService = {
  setSimulateFailure(value: boolean): void {
    simulateFailureFlag = value;
  },

  getSimulateFailure(): boolean {
    return simulateFailureFlag;
  },

  async sendSimulatedEmail(params: {
    to: string;
    subject: string;
    body: string;
  }): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 250));

    if (simulateFailureFlag) {
      throw new Error(
        "Simulated SMTP provider timeout (503 Service Unavailable)",
      );
    }

    console.log(
      `[EmailService] Sent email to ${params.to} | Subject: "${params.subject}"`,
    );
  },
};
