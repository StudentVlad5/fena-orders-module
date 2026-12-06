import type { PaymentAttempt } from "../../../types/models";
import { formatUtcDateTime } from "../../../utils/formatters";

interface PaymentAttemptsLogProps {
  attempts?: PaymentAttempt[];
}

export function PaymentAttemptsLog({ attempts }: PaymentAttemptsLogProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
      <h3 className="text-sm font-semibold text-slate-900 mb-3">
        Payment Attempts Log
      </h3>
      {!attempts || attempts.length === 0 ? (
        <p className="text-xs text-slate-500">No payment attempts yet.</p>
      ) : (
        <div className="space-y-2.5">
          {attempts.map((attempt) => (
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
                  {formatUtcDateTime(attempt.createdAt)}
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
  );
}
