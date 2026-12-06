export const APP_CONSTANTS = {
  // Order Lifecycle
  ORDER_EXPIRATION_MINUTES: 10,
  SWEEP_INTERVAL_MS: 15_000, // Insurance Auditor for Overdue Orders
  SWEEP_BATCH_SIZE: 50,
  MAX_BACKORDER_QUANTITY_PER_ITEM: 5,
  SWEEP_LOCK_TTL_SEC: 60, // + finally release

  // Queues and Retries (BullMQ)
  EMAIL_QUEUE_MAX_ATTEMPTS: 4,
  EMAIL_QUEUE_BACKOFF_MS: 3_000, // 3s -> 6s -> 12s -> 24s
  EMAIL_SIMULATION_DELAY_MS: 250,
  EMAIL_PROCESSING_LOCK_TTL_SEC: 30,

  // Idempotence (Redis)
  IDEMPOTENCY_LOCK_TTL_SEC: 60,
  IDEMPOTENCY_CACHE_TTL_SEC: 60 * 60 * 24, // 24 hours
  SHUTDOWN_TIMEOUT_MS: 10_000,

  // Finance and Number Generation
  PERCENTAGE_DIVISOR: 100,
  ORDER_PREFIX: "ORD",
  PAYMENT_TXN_PREFIX: "txn_fena",
  REFUND_TXN_PREFIX: "ref_fena",
} as const;
