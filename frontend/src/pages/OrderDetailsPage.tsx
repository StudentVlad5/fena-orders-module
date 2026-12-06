import type { ToastType } from "../components/UI/Toast/Toast";
import { Button } from "../components/UI/Button/Button";
import { useOrderDetails } from "../hooks/orders/useOrderDetails";
import { OrderInfoCard } from "../components/orders/details_form/OrderInfoCard";
import { PaymentAttemptsLog } from "../components/orders/details_form/PaymentAttemptsLog";
import { EmailOutboxLog } from "../components/orders/details_form/EmailOutboxLog";

interface OrderDetailsPageProps {
  orderId: string;
  onBack: () => void;
  onNotify?: (type: ToastType, text: string) => void;
}

export function OrderDetailsPage({
  orderId,
  onBack,
  onNotify,
}: OrderDetailsPageProps) {
  const details = useOrderDetails({ orderId, onNotify });

  if (details.isLoading || !details.order) {
    return <p className="text-sm text-slate-500">Loading order details...</p>;
  }

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={onBack}>
        ← Back to Orders List
      </Button>

      <OrderInfoCard
        order={details.order}
        secondsLeft={details.secondsLeft}
        lastPaymentKey={details.lastPaymentKey}
        isPaying={details.isPaying}
        isRefunding={details.isRefunding}
        actionMessage={details.actionMessage}
        actionError={details.actionError}
        onSimulatePayment={details.simulatePayment}
        onRequestRefund={details.requestRefund}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <PaymentAttemptsLog attempts={details.order.paymentAttempts} />

        <EmailOutboxLog
          emailLogs={details.order.emailLogs}
          simulateEmailFailure={details.simulateEmailFailure}
          onToggleSimulateFailure={details.toggleEmailSimulation}
        />
      </div>
    </div>
  );
}
