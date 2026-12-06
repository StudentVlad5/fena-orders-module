import { EmailStatusEnum, OrderStatusEnum } from "../../../types/enums";

const ORDER_BADGE_STYLES: Record<OrderStatusEnum, string> = {
  [OrderStatusEnum.PENDING]: "bg-amber-100 text-amber-800 border-amber-200",
  [OrderStatusEnum.PAID]: "bg-emerald-100 text-emerald-800 border-emerald-200",
  [OrderStatusEnum.EXPIRED]: "bg-slate-200 text-slate-700 border-slate-300",
  [OrderStatusEnum.REFUNDED]: "bg-purple-100 text-purple-800 border-purple-200",
};

const EMAIL_BADGE_STYLES: Record<EmailStatusEnum, string> = {
  [EmailStatusEnum.QUEUED]: "bg-blue-100 text-blue-800 border-blue-200",
  [EmailStatusEnum.SENT]: "bg-emerald-100 text-emerald-800 border-emerald-200",
  [EmailStatusEnum.FAILED]: "bg-red-100 text-red-800 border-red-200",
};

export function OrderStatusBadge({ status }: { status: OrderStatusEnum }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${ORDER_BADGE_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function EmailStatusBadge({ status }: { status: EmailStatusEnum }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${EMAIL_BADGE_STYLES[status]}`}
    >
      {status}
    </span>
  );
}
