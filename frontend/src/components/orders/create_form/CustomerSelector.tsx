import type { Customer } from "../../../types/models";
import { Button } from "../../UI/Button/Button";

interface CustomerSelectorProps {
  emailInput: string;
  onEmailChange: (value: string) => void;
  onVerify: (email: string) => void;
  isVerifying: boolean;
  seedCustomers: Customer[];
  selectedCustomer: Customer | null;
  lookupError: string | null;
}

export function CustomerSelector({
  emailInput,
  onEmailChange,
  onVerify,
  isVerifying,
  seedCustomers,
  selectedCustomer,
  lookupError,
}: CustomerSelectorProps) {
  return (
    <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900 mb-3">
        1. Customer Identification
      </h2>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          value={emailInput}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="Enter customer email..."
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <Button
          variant="primary"
          size="md"
          isLoading={isVerifying}
          disabled={!emailInput.trim()}
          onClick={() => onVerify(emailInput)}
        >
          Verify Customer
        </Button>
      </div>

      {seedCustomers.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Quick select:</span>
          {seedCustomers.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onVerify(c.email)}
              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
            >
              {c.name} ({c.deliveryCountryCode} / {c.orderCurrencyCode})
            </button>
          ))}
        </div>
      )}

      {lookupError && (
        <p className="mt-2 text-sm text-red-600">{lookupError}</p>
      )}

      {selectedCustomer && (
        <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 flex flex-wrap gap-4">
          <span>
            <strong>Customer:</strong> {selectedCustomer.name}
          </span>
          <span>
            <strong>Country:</strong> {selectedCustomer.deliveryCountry.name}{" "}
            (VAT {selectedCustomer.deliveryCountry.vatRatePercent}%)
          </span>
          <span>
            <strong>Currency:</strong> {selectedCustomer.orderCurrencyCode}
          </span>
          <span>
            <strong>History:</strong> {selectedCustomer.completedOrdersCount}{" "}
            completed / {selectedCustomer.abandonedOrdersCount} abandoned
          </span>
        </div>
      )}
    </section>
  );
}
