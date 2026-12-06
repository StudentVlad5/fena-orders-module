import { OrderStatusEnum } from "./enums";

export interface CreateOrderItemDto {
  productId: string;
  quantity: number;
}

export interface CreateOrderDto {
  customerEmail: string;
  couponCode?: string;
  items: CreateOrderItemDto[];
}

export interface PricedProductInput {
  productId: string;
  productName: string;
  categoryCode: string | null;
  quantity: number;
  unitPriceMinor: number;
}

export interface CouponInput {
  code: string;
  discountPercentage: number;
  categoryCode: string | null;
}

export interface CalculatedOrderItem {
  productId: string;
  productName: string;
  productCategoryCode: string | null;
  quantity: number;
  unitPriceMinor: number;
  lineSubtotalMinor: number;
  discountMinor: number;
  lineTotalMinor: number;
}

export interface OrderPricingResult {
  items: CalculatedOrderItem[];
  subtotalMinor: number;
  discountMinor: number;
  taxableAmountMinor: number;
  taxRatePercent: number;
  taxMinor: number;
  totalMinor: number;
}

export interface ExpireOrderJobData {
  orderId: string;
}

export interface ListOrdersQueryDto {
  status?: OrderStatusEnum;
  customerId?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedOrdersResponse<T> {
  items: T[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  totalsByCurrency: Record<string, number>;
}
