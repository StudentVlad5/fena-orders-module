export const OrderStatusEnum = {
  PENDING: "PENDING",
  PAID: "PAID",
  EXPIRED: "EXPIRED",
  REFUNDED: "REFUNDED",
} as const;
export type OrderStatusEnum =
  (typeof OrderStatusEnum)[keyof typeof OrderStatusEnum];

export const EmailStatusEnum = {
  QUEUED: "QUEUED",
  SENT: "SENT",
  FAILED: "FAILED",
} as const;
export type EmailStatusEnum =
  (typeof EmailStatusEnum)[keyof typeof EmailStatusEnum];

export const PaymentOutcomeEnum = {
  SUCCESS: "SUCCESS",
  FAILURE: "FAILURE",
} as const;
export type PaymentOutcomeEnum =
  (typeof PaymentOutcomeEnum)[keyof typeof PaymentOutcomeEnum];

export const CurrencyCodeEnum = {
  GBP: "GBP",
  EUR: "EUR",
} as const;
export type CurrencyCodeEnum =
  (typeof CurrencyCodeEnum)[keyof typeof CurrencyCodeEnum];
