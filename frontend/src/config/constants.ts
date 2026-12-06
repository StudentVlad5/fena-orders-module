export const UI_CONSTANTS = {
  // Polling intervals and timers
  ORDER_EXPIRATION_MINUTES: 10,
  ORDERS_LIST_POLL_INTERVAL_MS: 5_000,
  ORDER_DETAILS_POLL_INTERVAL_MS: 3_000,
  TIMER_TICK_INTERVAL_MS: 1_000,

  // Formatting and default values
  DEFAULT_CUSTOMER_EMAIL: "alice.smith@example.co.uk",
  MINOR_UNITS_DIVISOR: 100,
  DECIMAL_PLACES: 2,
  TOAST_AUTO_DISMISS_MS: 4_500,

  // Business limits for orders (e.g., for backorder items)
  MAX_BACKORDER_QUANTITY_PER_ITEM: 5,

  // Pagination settings for orders list
  DEFAULT_ORDERS_PAGE_SIZE: 10,
  ORDERS_PAGE_SIZE_OPTIONS: [5, 10, 25, 50] as const,
} as const;
