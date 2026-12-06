import type { Customer } from "../../../types/models";
import { OrderStatusEnum } from "../../../types/enums";

interface OrdersFiltersBarProps {
  customers: Customer[];
  customerFilter: string;
  onCustomerChange: (customerId: string) => void;
  statusFilter: OrderStatusEnum | "ALL";
  onStatusChange: (status: OrderStatusEnum | "ALL") => void;
}

const FILTER_TABS: Array<OrderStatusEnum | "ALL"> = [
  "ALL",
  OrderStatusEnum.PENDING,
  OrderStatusEnum.PAID,
  OrderStatusEnum.EXPIRED,
  OrderStatusEnum.REFUNDED,
];

export function OrdersFiltersBar({
  customers,
  customerFilter,
  onCustomerChange,
  statusFilter,
  onStatusChange,
}: OrdersFiltersBarProps) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <h2 className="text-lg font-semibold text-slate-900">
        Orders Management
      </h2>

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={customerFilter}
          onChange={(e) => onCustomerChange(e.target.value)}
          aria-label="Filter by customer"
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
        >
          <option value="ALL">All Customers</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.name} ({customer.email})
            </option>
          ))}
        </select>

        <div className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => onStatusChange(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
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
    </div>
  );
}
