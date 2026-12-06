import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { UI_CONSTANTS } from "../../config/constants";
import { OrderStatusEnum } from "../../types/enums";

export function useOrdersList() {
  const [statusFilter, setStatusFilter] = useState<OrderStatusEnum | "ALL">(
    "ALL",
  );
  const [customerFilter, setCustomerFilter] = useState<string>("ALL");
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(
    UI_CONSTANTS.DEFAULT_ORDERS_PAGE_SIZE,
  );

  const { data: customers = [] } = useQuery({
    queryKey: ["customers"],
    queryFn: api.getCustomers,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["orders", statusFilter, customerFilter, page, limit],
    queryFn: () =>
      api.getOrders({
        status: statusFilter === "ALL" ? undefined : statusFilter,
        customerId: customerFilter === "ALL" ? undefined : customerFilter,
        page,
        limit,
      }),
    refetchInterval: UI_CONSTANTS.ORDERS_LIST_POLL_INTERVAL_MS,
  });

  const handleStatusChange = (nextStatus: OrderStatusEnum | "ALL") => {
    setStatusFilter(nextStatus);
    setPage(1);
  };

  const handleCustomerChange = (nextCustomerId: string) => {
    setCustomerFilter(nextCustomerId);
    setPage(1);
  };

  const handleLimitChange = (nextLimit: number) => {
    setLimit(nextLimit);
    setPage(1);
  };

  return {
    orders: data?.items ?? [],
    totalCount: data?.totalCount ?? 0,
    totalPages: data?.totalPages ?? 1,
    totalsByCurrency: data?.totalsByCurrency ?? {},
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
  };
}
