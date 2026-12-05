export enum OrderStatusEnum {
  PENDING = "PENDING",
  PAID = "PAID",
  EXPIRED = "EXPIRED",
  REFUNDED = "REFUNDED",
}

export enum EmailStatusEnum {
  QUEUED = "QUEUED",
  SENT = "SENT",
  FAILED = "FAILED",
}

export enum PaymentOutcomeEnum {
  SUCCESS = "SUCCESS",
  FAILURE = "FAILURE",
}

export enum CountryCodeEnum {
  GB = "GB",
  IE = "IE",
}

export enum CurrencyCodeEnum {
  GBP = "GBP",
  EUR = "EUR",
}

export enum ProductCategoryEnum {
  FURNITURE = "furniture",
  ELECTRONICS = "electronics",
}

export enum EmailNotificationTypeEnum {
  ORDER_PAID = "ORDER_PAID",
  ORDER_REFUNDED = "ORDER_REFUNDED",
}
