import axios from "axios";
import type {
  Customer,
  Order,
  PaginatedOrdersResponse,
  Product,
} from "../types/models";
import type { OrderStatusEnum, PaymentOutcomeEnum } from "../types/enums";

const baseURL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export const http = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
});

export function extractErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.error || err.message;
  }
  return err instanceof Error ? err.message : "Unexpected error";
}

export const api = {
  async getProducts(): Promise<Product[]> {
    const { data } = await http.get<Product[]>("/products");
    return data;
  },

  async getCustomers(): Promise<Customer[]> {
    const { data } = await http.get<Customer[]>("/customers");
    return data;
  },

  async getCustomerByEmail(email: string): Promise<Customer> {
    const { data } = await http.get<Customer>("/customers/by-email", {
      params: { email },
    });
    return data;
  },

  async getOrders(params?: {
    status?: OrderStatusEnum;
    customerId?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedOrdersResponse> {
    const { data } = await http.get<PaginatedOrdersResponse>("/orders", {
      params,
    });
    return data;
  },

  async getOrderById(id: string): Promise<Order> {
    const { data } = await http.get<Order>(`/orders/${id}`);
    return data;
  },

  async createOrder(
    payload: {
      customerEmail: string;
      couponCode?: string;
      items: Array<{ productId: string; quantity: number }>;
    },
    idempotencyKey: string,
  ): Promise<Order> {
    const { data } = await http.post<Order>("/orders", payload, {
      headers: { "Idempotency-Key": idempotencyKey },
    });
    return data;
  },

  async simulatePayment(
    orderId: string,
    outcome: PaymentOutcomeEnum,
    idempotencyKey: string,
  ): Promise<{ order: Order; replayed: boolean }> {
    const response = await http.post<Order>(
      `/orders/${orderId}/pay`,
      { outcome },
      { headers: { "Idempotency-Key": idempotencyKey } },
    );
    return {
      order: response.data,
      replayed: response.headers["x-idempotent-replay"] === "true",
    };
  },

  async requestRefund(orderId: string, idempotencyKey: string): Promise<Order> {
    const { data } = await http.post<Order>(
      `/orders/${orderId}/refund`,
      {},
      { headers: { "Idempotency-Key": idempotencyKey } },
    );
    return data;
  },

  async getEmailSimulation(): Promise<boolean> {
    const { data } = await http.get<{ simulateEmailFailure: boolean }>(
      "/system/email-simulation",
    );
    return data.simulateEmailFailure;
  },

  async setEmailSimulation(simulateEmailFailure: boolean): Promise<boolean> {
    const { data } = await http.post<{ simulateEmailFailure: boolean }>(
      "/system/email-simulation",
      { simulateEmailFailure },
    );
    return data.simulateEmailFailure;
  },
};
