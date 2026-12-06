import { formatMoney } from "../../../utils/formatters";

interface OrdersSummaryBarProps {
  totalCount: number;
  totalsByCurrency: Record<string, number>;
}

export function OrdersSummaryBar({
  totalCount,
  totalsByCurrency,
}: OrdersSummaryBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
      <div className="flex flex-wrap items-center gap-4 text-slate-700">
        <span>
          Total orders found:{" "}
          <strong className="text-slate-900 text-sm">{totalCount}</strong>
        </span>

        {Object.keys(totalsByCurrency).length > 0 && (
          <span className="flex items-center gap-2">
            <span>Total amount:</span>
            {Object.entries(totalsByCurrency).map(([currency, sumMinor]) => (
              <strong
                key={currency}
                className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-900 text-sm"
              >
                {formatMoney(sumMinor, currency)}
              </strong>
            ))}
          </span>
        )}
      </div>

      <span className="text-slate-400">Sorted by newest first</span>
    </div>
  );
}
