import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, extractErrorMessage } from "../api/client";
import { OrderStatusEnum, PaymentOutcomeEnum } from "../types/enums";
import { EmailStatusBadge, OrderStatusBadge } from "../components/StatusBadge";
import { formatMoney } from "../utils/formatters";

interface OrderDetailsPageProps {
  orderId: string;
  onBack: () => void;
}

export function OrderDetailsPage({ orderId, onBack }: OrderDetailsPageProps) {
  const queryClient = useQueryClient();
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastPaymentKey, setLastPaymentKey] = useState<string | null>(null);

  const { data: order, isLoading } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => api.getOrderById(orderId),
    refetchInterval: 3000, // Оновлюємо кожні 3 сек, щоб бачити доставку email та зміну статусу
  });

  const { data: simulateEmailFailure = false } = useQuery({
    queryKey: ["email-simulation"],
    queryFn: api.getEmailSimulation,
  });

  const toggleEmailSimMutation = useMutation({
    mutationFn: api.setEmailSimulation,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["email-simulation"] });
    },
  });

  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!order || order.status !== OrderStatusEnum.PENDING) {
      return;
    }

    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, [order]);

  const secondsLeft =
    order && order.status === OrderStatusEnum.PENDING
      ? Math.max(
          0,
          Math.floor((new Date(order.expiresAt).getTime() - now) / 1000),
        )
      : 0;

  const payMutation = useMutation({
    mutationFn: (params: {
      outcome: PaymentOutcomeEnum;
      reuseKey?: string;
    }) => {
      const key = params.reuseKey ?? crypto.randomUUID();
      setLastPaymentKey(key);
      return api.simulatePayment(orderId, params.outcome, key);
    },
    onSuccess: ({ replayed }) => {
      setActionError(null);
      setActionMessage(
        replayed
          ? "Idempotent replay: returned cached response without duplicate processing!"
          : "Payment attempt processed.",
      );
      void queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => {
      setActionMessage(null);
      setActionError(extractErrorMessage(err));
    },
  });

  const refundMutation = useMutation({
    mutationFn: () => api.requestRefund(orderId, crypto.randomUUID()),
    onSuccess: () => {
      setActionError(null);
      setActionMessage("Full refund processed and stock restored.");
      void queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => {
      setActionMessage(null);
      setActionError(extractErrorMessage(err));
    },
  });

  if (isLoading || !order) {
    return <p className="text-sm text-slate-500">Loading order details...</p>;
  }

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
      >
        ← Back to Orders List
      </button>

      {/* Верхня картка замовлення */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold text-slate-900 font-mono">
                {order.orderNumber}
              </h2>
              <OrderStatusBadge status={order.status} />
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Customer: <strong>{order.customer.name}</strong> (
              {order.customer.email}) • Country: {order.deliveryCountryCode} •
              Currency: {order.currencyCode}
            </p>
          </div>

          {order.status === OrderStatusEnum.PENDING && (
            <div className="px-3.5 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              Expires in:{" "}
              <span className="font-mono font-bold text-sm">
                {minutes}:{seconds}
              </span>
            </div>
          )}
        </div>

        {/* Позиції замовлення */}
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-slate-800 mb-2">
            Order Items
          </h3>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="p-3 flex items-center justify-between text-sm"
              >
                <div>
                  <span className="font-medium text-slate-900">
                    {item.productName}
                  </span>
                  <span className="text-slate-500 ml-2">× {item.quantity}</span>
                  {item.discountMinor > 0 && (
                    <span className="ml-2 text-xs text-emerald-700">
                      (Discount: -
                      {formatMoney(item.discountMinor, order.currencyCode)})
                    </span>
                  )}
                </div>
                <div className="font-semibold text-slate-900">
                  {formatMoney(item.lineTotalMinor, order.currencyCode)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Підсумок сум */}
        <div className="mt-4 flex flex-col sm:flex-row justify-between gap-4">
          <div className="text-xs text-slate-500 space-y-1">
            {order.appliedCouponCode && (
              <p>
                Applied Coupon: <strong>{order.appliedCouponCode}</strong>
              </p>
            )}
            {order.paymentTransactionId && (
              <p>
                Payment Txn ID:{" "}
                <span className="font-mono">{order.paymentTransactionId}</span>
              </p>
            )}
            {order.refundTransactionId && (
              <p>
                Refund Txn ID:{" "}
                <span className="font-mono">{order.refundTransactionId}</span>
              </p>
            )}
          </div>

          <div className="w-full sm:w-64 space-y-1 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span>
                {formatMoney(order.subtotalMinor, order.currencyCode)}
              </span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Discount:</span>
              <span>
                -{formatMoney(order.discountMinor, order.currencyCode)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>VAT ({order.taxRatePercent}%):</span>
              <span>{formatMoney(order.taxMinor, order.currencyCode)}</span>
            </div>
            <div className="flex justify-between font-bold text-base text-slate-900 border-t border-slate-200 pt-1">
              <span>Total:</span>
              <span>{formatMoney(order.totalMinor, order.currencyCode)}</span>
            </div>
          </div>
        </div>

        {/* Панель дій (оплата / рефанд / тест ідемпотентності) */}
        <div className="mt-6 pt-4 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-800 mb-3">
            Order Actions & Simulation
          </h3>

          <div className="flex flex-wrap items-center gap-3">
            {order.status === OrderStatusEnum.PENDING && (
              <>
                <button
                  type="button"
                  disabled={payMutation.isPending}
                  onClick={() =>
                    payMutation.mutate({ outcome: PaymentOutcomeEnum.SUCCESS })
                  }
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-50"
                >
                  Simulate Payment Success
                </button>
                <button
                  type="button"
                  disabled={payMutation.isPending}
                  onClick={() =>
                    payMutation.mutate({ outcome: PaymentOutcomeEnum.FAILURE })
                  }
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium disabled:opacity-50"
                >
                  Simulate Payment Failure
                </button>
              </>
            )}

            {order.status === OrderStatusEnum.PAID && (
              <button
                type="button"
                disabled={refundMutation.isPending}
                onClick={() => refundMutation.mutate()}
                className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium disabled:opacity-50"
              >
                Request Full Refund
              </button>
            )}

            {lastPaymentKey && (
              <button
                type="button"
                onClick={() =>
                  payMutation.mutate({
                    outcome: PaymentOutcomeEnum.SUCCESS,
                    reuseKey: lastPaymentKey,
                  })
                }
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Replay Last Payment (Same Idempotency-Key)
              </button>
            )}
          </div>

          {actionMessage && (
            <p className="mt-3 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg">
              {actionMessage}
            </p>
          )}
          {actionError && (
            <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg">
              {actionError}
            </p>
          )}
        </div>
      </div>

      {/* Аудит: Спроби оплати та Черга листів */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Payment Attempts Log
          </h3>
          {!order.paymentAttempts || order.paymentAttempts.length === 0 ? (
            <p className="text-xs text-slate-500">No payment attempts yet.</p>
          ) : (
            <div className="space-y-2.5">
              {order.paymentAttempts.map((attempt) => (
                <div
                  key={attempt.id}
                  className="p-3 rounded-lg border border-slate-200 text-xs space-y-1"
                >
                  <div className="flex justify-between font-semibold">
                    <span
                      className={
                        attempt.success ? "text-emerald-700" : "text-rose-700"
                      }
                    >
                      {attempt.success ? "SUCCESS" : "FAILED"}
                    </span>
                    <span className="text-slate-400">
                      {new Date(attempt.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  {attempt.providerTransactionId && (
                    <p className="font-mono text-slate-600">
                      {attempt.providerTransactionId}
                    </p>
                  )}
                  {attempt.failureReason && (
                    <p className="text-rose-600">{attempt.failureReason}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Async Email Outbox / Worker
            </h3>
            <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={simulateEmailFailure}
                onChange={(e) =>
                  toggleEmailSimMutation.mutate(e.target.checked)
                }
                className="rounded border-slate-300"
              />
              Simulate SMTP failure
            </label>
          </div>

          {!order.emailLogs || order.emailLogs.length === 0 ? (
            <p className="text-xs text-slate-500">
              No emails queued for this order.
            </p>
          ) : (
            <div className="space-y-2.5">
              {order.emailLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-lg border border-slate-200 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-800">
                      {log.subject}
                    </span>
                    <EmailStatusBadge status={log.status} />
                  </div>
                  <p className="text-slate-500">
                    To: {log.recipient} • Attempts: {log.attempts}
                  </p>
                  {log.lastError && (
                    <p className="text-rose-600">Error: {log.lastError}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
