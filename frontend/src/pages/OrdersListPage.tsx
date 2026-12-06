import { useOrdersList } from "../hooks/orders/useOrdersList";
import { OrdersFiltersBar } from "../components/orders/list/OrdersFiltersBar";
import { OrdersSummaryBar } from "../components/orders/list/OrdersSummaryBar";
import { OrdersTable } from "../components/orders/list/OrdersTable";
import { OrdersPagination } from "../components/orders/list/OrdersPagination";

interface OrdersListPageProps {
  onSelectOrder: (orderId: string) => void;
}

export function OrdersListPage({ onSelectOrder }: OrdersListPageProps) {
  const {
    orders,
    totalCount,
    totalPages,
    totalsByCurrency,
    isLoading,
    customers,
    statusFilter,
    customerFilter,
    page,
    limit,
    setPage,
    handleStatusChange,
    handleCustomerChange,
    handleLimitChange,
  } = useOrdersList();

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-5">
      <OrdersFiltersBar
        customers={customers}
        customerFilter={customerFilter}
        onCustomerChange={handleCustomerChange}
        statusFilter={statusFilter}
        onStatusChange={handleStatusChange}
      />

      <OrdersSummaryBar
        totalCount={totalCount}
        totalsByCurrency={totalsByCurrency}
      />

      {isLoading ? (
        <p className="text-sm text-slate-500 py-6 text-center">
          Loading orders...
        </p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-slate-500 py-8 text-center">
          No orders match the selected filters.
        </p>
      ) : (
        <>
          <OrdersTable orders={orders} onSelectOrder={onSelectOrder} />

          <OrdersPagination
            page={page}
            limit={limit}
            totalCount={totalCount}
            totalPages={totalPages}
            onPageChange={setPage}
            onLimitChange={handleLimitChange}
          />
        </>
      )}
    </div>
  );
}
