import type { EmailLog } from "../../../types/models";
import { EmailStatusBadge } from "./StatusBadge";

interface EmailOutboxLogProps {
  emailLogs?: EmailLog[];
  simulateEmailFailure: boolean;
  onToggleSimulateFailure: (checked: boolean) => void;
}

export function EmailOutboxLog({
  emailLogs,
  simulateEmailFailure,
  onToggleSimulateFailure,
}: EmailOutboxLogProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Async Email Outbox / Worker
        </h3>
        <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={simulateEmailFailure}
            onChange={(e) => onToggleSimulateFailure(e.target.checked)}
            className="rounded border-slate-300 cursor-pointer"
          />
          Simulate SMTP failure
        </label>
      </div>

      {!emailLogs || emailLogs.length === 0 ? (
        <p className="text-xs text-slate-500">
          No emails queued for this order.
        </p>
      ) : (
        <div className="space-y-2.5">
          {emailLogs.map((log) => (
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
  );
}
