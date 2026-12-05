import { EmailNotificationTypeEnum, PaymentOutcomeEnum } from "./enums.js";

export interface SimulatePaymentDto {
  outcome: PaymentOutcomeEnum;
}

export interface SendOrderEmailJobData {
  emailLogId: string;
  orderId: string;
  type: EmailNotificationTypeEnum;
}

export interface IdempotencyCachedResponse {
  status: "IN_PROGRESS" | "COMPLETED";
  statusCode?: number;
  body?: unknown;
}
