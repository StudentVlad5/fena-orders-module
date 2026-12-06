import type {
  CurrencyCodeEnum,
  EmailStatusEnum,
  OrderStatusEnum,
} from "./enums";

export interface CountryDict {
  code: string;
  name: string;
  vatRatePercent: number;
  currencyCode: CurrencyCodeEnum;
}

export interface CurrencyDict {
  code: CurrencyCodeEnum;
  symbol: string;
  name: string;
}

export interface CategoryDict {
  code: string;
  name: string;
}

export interface DiscountCoupon {
  id: string;
  code: string;
  discountPercentage: number;
  expired: boolean;
  usedAt?: string | null;
  usedInOrderId?: string | null;
  categoryCode: string | null;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  deliveryCountryCode: string;
  orderCurrencyCode: CurrencyCodeEnum;
  completedOrdersCount: number;
  abandonedOrdersCount: number;
  deliveryCountry: CountryDict;
  orderCurrency: CurrencyDict;
  discountCoupons: DiscountCoupon[];
}

export interface Product {
  id: string;
  name: string;
  shortDescription: string;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  categoryCode: string | null;
  category: CategoryDict | null;
  gbpMinor: number | null;
  eurMinor: number | null;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  productCategoryCode: string | null;
  quantity: number;
  unitPriceMinor: number;
  discountMinor: number;
  lineTotalMinor: number;
}

export interface PaymentAttempt {
  id: string;
  success: boolean;
  providerTransactionId: string | null;
  failureReason: string | null;
  idempotencyKey: string | null;
  createdAt: string;
}

export interface EmailLog {
  id: string;
  recipient: string;
  subject: string;
  status: EmailStatusEnum;
  attempts: number;
  lastError: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customer: Customer;
  deliveryCountryCode: string;
  currencyCode: CurrencyCodeEnum;
  status: OrderStatusEnum;
  subtotalMinor: number;
  discountMinor: number;
  taxRatePercent: number;
  taxMinor: number;
  totalMinor: number;
  appliedCouponCode: string | null;
  paymentTransactionId: string | null;
  refundTransactionId: string | null;
  expiresAt: string;
  paidAt: string | null;
  refundedAt: string | null;
  createdAt: string;
  items: OrderItem[];
  paymentAttempts?: PaymentAttempt[];
  emailLogs?: EmailLog[];
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface PaginatedOrdersResponse {
  items: Order[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  totalsByCurrency: Record<string, number>;
}
