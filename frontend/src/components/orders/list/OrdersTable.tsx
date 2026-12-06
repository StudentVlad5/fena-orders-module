import type { Order } from "../../../types/models";
import { OrderStatusBadge } from "../details_form/StatusBadge";
import { Button } from "../../UI/Button/Button";
import { formatMoney, formatUtcDateTime } from "../../../utils/formatters";

interface OrdersTableProps {
  orders: Order[];
  onSelectOrder: (orderId: string) => void;
}

export function OrdersTable({ orders, onSelectOrder }: OrdersTableProps) {
  return (
    <div className="overflow-x-auto border border-slate-200 rounded-lg">
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="bg-slate-100/80 border-b border-slate-200 text-xs uppercase text-slate-600">
            <th className="py-2.5 px-3">Order #</th>
            <th className="py-2.5 px-3">Customer</th>
            <th className="py-2.5 px-3">Items</th>
            <th className="py-2.5 px-3">Total</th>
            <th className="py-2.5 px-3">Status</th>
            <th className="py-2.5 px-3">Created</th>
            <th className="py-2.5 px-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {orders.map((order) => (
            <tr
              key={order.id}
              className="odd:bg-white even:bg-slate-50/90 hover:bg-indigo-50/40 transition-colors"
            >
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
                {formatUtcDateTime(order.createdAt)}
              </td>
              <td className="py-3 px-3 text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onSelectOrder(order.id)}
                >
                  View Details
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
