import type { Order } from "../../../types/models";
import { OrderStatusEnum, PaymentOutcomeEnum } from "../../../types/enums";
import { OrderStatusBadge } from "./StatusBadge";
import { Button } from "../../UI/Button/Button";
import { formatMoney } from "../../../utils/formatters";

interface OrderInfoCardProps {
  order: Order;
  secondsLeft: number;
  lastPaymentKey: string | null;
  isPaying: boolean;
  isRefunding: boolean;
  actionMessage: string | null;
  actionError: string | null;
  onSimulatePayment: (outcome: PaymentOutcomeEnum, reuseKey?: string) => void;
  onRequestRefund: () => void;
}

export function OrderInfoCard({
  order,
  secondsLeft,
  lastPaymentKey,
  isPaying,
  isRefunding,
  actionMessage,
  actionError,
  onSimulatePayment,
  onRequestRefund,
}: OrderInfoCardProps) {
  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");

  return (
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
            <span>{formatMoney(order.subtotalMinor, order.currencyCode)}</span>
          </div>
          <div className="flex justify-between text-emerald-700">
            <span>Discount:</span>
            <span>-{formatMoney(order.discountMinor, order.currencyCode)}</span>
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

      {/* Панель дій */}
      <div className="mt-6 pt-4 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-800 mb-3">
          Order Actions & Simulation
        </h3>

        <div className="flex flex-wrap items-center gap-3">
          {order.status === OrderStatusEnum.PENDING && (
            <>
              <Button
                variant="success"
                isLoading={isPaying}
                onClick={() => onSimulatePayment(PaymentOutcomeEnum.SUCCESS)}
              >
                Simulate Payment Success
              </Button>
              <Button
                variant="danger"
                isLoading={isPaying}
                onClick={() => onSimulatePayment(PaymentOutcomeEnum.FAILURE)}
              >
                Simulate Payment Failure
              </Button>
            </>
          )}

          {order.status === OrderStatusEnum.PAID && (
            <Button
              variant="purple"
              isLoading={isRefunding}
              onClick={onRequestRefund}
            >
              Request Full Refund
            </Button>
          )}

          {lastPaymentKey && (
            <Button
              variant="ghost"
              size="sm"
              disabled={isPaying}
              onClick={() =>
                onSimulatePayment(PaymentOutcomeEnum.SUCCESS, lastPaymentKey)
              }
            >
              Replay Last Payment (Same Idempotency-Key)
            </Button>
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
  );
}
