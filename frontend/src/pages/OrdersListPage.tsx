import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { OrderStatusEnum } from "../types/enums";
import { OrderStatusBadge } from "../components/StatusBadge";
import { formatMoney } from "../utils/formatters";

interface OrdersListPageProps {
  onSelectOrder: (orderId: string) => void;
}

export function OrdersListPage({ onSelectOrder }: OrdersListPageProps) {
  const [statusFilter, setStatusFilter] = useState<OrderStatusEnum | "ALL">(
    "ALL",
  );

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["orders", statusFilter],
    queryFn: () =>
      api.getOrders(statusFilter === "ALL" ? undefined : statusFilter),
    refetchInterval: 5000, // Автооновлення кожні 5 сек, щоб бачити перехід у EXPIRED
  });

  const filterTabs: Array<OrderStatusEnum | "ALL"> = [
    "ALL",
    OrderStatusEnum.PENDING,
    OrderStatusEnum.PAID,
    OrderStatusEnum.EXPIRED,
    OrderStatusEnum.REFUNDED,
  ];

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <h2 className="text-lg font-semibold text-slate-900">
          Orders Management
        </h2>

        <div className="flex flex-wrap gap-1.5">
          {filterTabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                statusFilter === tab
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading orders...</p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-slate-500 py-8 text-center">
          No orders found.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2.5 px-3">Order #</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Items</th>
                <th className="py-2.5 px-3">Total</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Created</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((order) => (
                <tr key={order.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3 font-mono text-xs font-semibold text-slate-900">
                    {order.orderNumber}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-medium text-slate-800">
                      {order.customer.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {order.customer.email}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-slate-600">
                    {order.items.length} item(s)
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-900">
                    {formatMoney(order.totalMinor, order.currencyCode)}
                  </td>
                  <td className="py-3 px-3">
                    <OrderStatusBadge status={order.status} />
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-500">
                    {new Date(order.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectOrder(order.id)}
                      className="px-3 py-1 rounded border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
