import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, extractErrorMessage } from "../../api/client";
import { UI_CONSTANTS } from "../../config/constants";
import { OrderStatusEnum, PaymentOutcomeEnum } from "../../types/enums";
import type { ToastType } from "../../components/UI/Toast/Toast";

interface UseOrderDetailsParams {
  orderId: string;
  onNotify?: (type: ToastType, text: string) => void;
}

export function useOrderDetails({ orderId, onNotify }: UseOrderDetailsParams) {
  const queryClient = useQueryClient();
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastPaymentKey, setLastPaymentKey] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  const { data: order, isLoading } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => api.getOrderById(orderId),
    refetchInterval: UI_CONSTANTS.ORDER_DETAILS_POLL_INTERVAL_MS,
  });

  const { data: simulateEmailFailure = false } = useQuery({
    queryKey: ["email-simulation"],
    queryFn: api.getEmailSimulation,
  });

  const toggleEmailSimMutation = useMutation({
    mutationFn: api.setEmailSimulation,
    onMutate: async (newValue: boolean) => {
      await queryClient.cancelQueries({ queryKey: ["email-simulation"] });
      const previousValue = queryClient.getQueryData<boolean>([
        "email-simulation",
      ]);
      queryClient.setQueryData(["email-simulation"], newValue);
      return { previousValue };
    },
    onError: (_err, _newValue, context) => {
      if (context?.previousValue !== undefined) {
        queryClient.setQueryData(["email-simulation"], context.previousValue);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["email-simulation"] });
    },
  });

  useEffect(() => {
    if (!order || order.status !== OrderStatusEnum.PENDING) {
      return;
    }

    const interval = setInterval(() => {
      setNow(Date.now());
    }, UI_CONSTANTS.TIMER_TICK_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [order]);

  const secondsLeft =
    order && order.status === OrderStatusEnum.PENDING
      ? Math.max(
          0,
          Math.floor((new Date(order.expiresAt).getTime() - now) / 1000),
        )
      : 0;

  const invalidateOrderQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ["order", orderId] });
    void queryClient.invalidateQueries({ queryKey: ["orders"] });
    void queryClient.invalidateQueries({ queryKey: ["products"] });
  };

  const payMutation = useMutation({
    mutationFn: (params: {
      outcome: PaymentOutcomeEnum;
      reuseKey?: string;
    }) => {
      const key = params.reuseKey ?? crypto.randomUUID();
      setLastPaymentKey(key);
      return api.simulatePayment(orderId, params.outcome, key);
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(["order", orderId], data.order);

      const replayNote = data.replayed ? " (Idempotent replay)" : "";

      if (
        variables.outcome === PaymentOutcomeEnum.SUCCESS &&
        data.order.status === OrderStatusEnum.PAID
      ) {
        setActionMessage(
          `Payment successful! Order marked as PAID and confirmation email queued.${replayNote}`,
        );
      } else {
        setActionMessage(
          `Payment declined (simulated failure). Order remains PENDING.${replayNote}`,
        );
      }
    },
    onError: (err) => {
      const msg = extractErrorMessage(err);
      setActionMessage(null);
      setActionError(msg);
      onNotify?.("error", msg);
    },
  });

  const refundMutation = useMutation({
    mutationFn: () => api.requestRefund(orderId, crypto.randomUUID()),
    onSuccess: () => {
      const msg = "Full refund processed and stock restored.";
      setActionError(null);
      setActionMessage(msg);
      onNotify?.("success", msg);
      invalidateOrderQueries();
    },
    onError: (err) => {
      const msg = extractErrorMessage(err);
      setActionMessage(null);
      setActionError(msg);
      onNotify?.("error", msg);
    },
  });

  return {
    order,
    isLoading,
    secondsLeft,
    actionMessage,
    actionError,
    lastPaymentKey,
    isPaying: payMutation.isPending,
    isRefunding: refundMutation.isPending,
    simulatePayment: (outcome: PaymentOutcomeEnum, reuseKey?: string) =>
      payMutation.mutate({ outcome, reuseKey }),
    requestRefund: () => refundMutation.mutate(),
    simulateEmailFailure,
    toggleEmailSimulation: (checked: boolean) =>
      toggleEmailSimMutation.mutate(checked),
  };
}
