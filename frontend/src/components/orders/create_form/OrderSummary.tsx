import type {
  CartItem,
  Customer,
  DiscountCoupon,
  Product,
} from "../../../types/models";
import type { CurrencyCodeEnum } from "../../../types/enums";
import { formatMoney } from "../../../utils/formatters";
import { Button } from "../../UI/Button/Button";

interface OrderSummaryProps {
  cart: CartItem[];
  selectedCustomer: Customer | null;
  emailInput: string;
  activeCurrency: CurrencyCodeEnum;
  activeVatRate: number;
  couponCode: string;
  onCouponChange: (value: string) => void;
  getProductPriceMinor: (product: Product) => number | null;
  getMaxAllowedQuantity: (product: Product) => number;
  onUpdateQuantity: (productId: string, delta: number) => void;
  previewTotals: {
    subtotalMinor: number;
    discountMinor: number;
    taxMinor: number;
    totalMinor: number;
    matchedCoupon: DiscountCoupon | null | undefined;
  };
  submitError: string | null;
  isSubmitting: boolean;
  onSubmitOrder: () => void;
}

export function OrderSummary({
  cart,
  selectedCustomer,
  emailInput,
  activeCurrency,
  activeVatRate,
  couponCode,
  onCouponChange,
  getProductPriceMinor,
  getMaxAllowedQuantity,
  onUpdateQuantity,
  previewTotals,
  submitError,
  isSubmitting,
  onSubmitOrder,
}: OrderSummaryProps) {
  return (
    <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm sticky top-6">
      <h2 className="text-base font-semibold text-slate-900 mb-4">
        3. Order Review
      </h2>

      {cart.length === 0 ? (
        <p className="text-sm text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-lg">
          No products added yet.
        </p>
      ) : (
        <div className="space-y-3 mb-4">
          {cart.map((item) => {
            const price = getProductPriceMinor(item.product) ?? 0;
            const canIncrement =
              item.quantity < getMaxAllowedQuantity(item.product);

            return (
              <div
                key={item.product.id}
                className="flex items-center justify-between gap-2 text-sm border-b border-slate-100 pb-2"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-800 truncate">
                    {item.product.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatMoney(price, activeCurrency)} each
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="px-2! py-0.5!"
                    onClick={() => onUpdateQuantity(item.product.id, -1)}
                  >
                    -
                  </Button>
                  <span className="w-6 text-center font-medium">
                    {item.quantity}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="px-2! py-0.5!"
                    disabled={!canIncrement}
                    onClick={() => onUpdateQuantity(item.product.id, 1)}
                  >
                    +
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mb-4">
        <label className="block text-xs font-medium text-slate-700 mb-1">
          Discount Coupon (optional)
        </label>
        <input
          type="text"
          value={couponCode}
          onChange={(e) => onCouponChange(e.target.value)}
          placeholder="e.g. TECH15, WELCOME10"
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm uppercase"
        />
        {selectedCustomer && selectedCustomer.discountCoupons.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {selectedCustomer.discountCoupons.map((c) => {
              const isUsed = Boolean(c.usedInOrderId);
              const isUnavailable = c.expired || isUsed;

              const badgeStyle = c.expired
                ? "bg-red-50 text-red-600 border-red-200 line-through cursor-not-allowed opacity-75"
                : isUsed
                  ? "bg-slate-100 text-slate-500 border-slate-200 line-through cursor-not-allowed opacity-75"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 cursor-pointer";

              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={isUnavailable}
                  onClick={() => onCouponChange(c.code)}
                  title={
                    c.expired
                      ? "This coupon has expired"
                      : isUsed
                        ? "This coupon has already been used"
                        : "Click to apply coupon"
                  }
                  className={`text-[11px] px-2 py-0.5 rounded border transition-colors ${badgeStyle}`}
                >
                  {c.code} (-{c.discountPercentage}%
                  {c.categoryCode ? ` ${c.categoryCode}` : ""})
                  {c.expired ? " (expired)" : isUsed ? " (used)" : ""}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 pt-3 space-y-1.5 text-sm">
        <div className="flex justify-between text-slate-600">
          <span>Subtotal (excl. VAT)</span>
          <span>
            {formatMoney(previewTotals.subtotalMinor, activeCurrency)}
          </span>
        </div>
        <div className="flex justify-between text-emerald-700">
          <span>
            Discount{" "}
            {previewTotals.matchedCoupon
              ? `(${previewTotals.matchedCoupon.code})`
              : ""}
          </span>
          <span>
            -{formatMoney(previewTotals.discountMinor, activeCurrency)}
          </span>
        </div>
        <div className="flex justify-between text-slate-600">
          <span>VAT ({activeVatRate}%)</span>
          <span>{formatMoney(previewTotals.taxMinor, activeCurrency)}</span>
        </div>
        <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
          <span>Total Payable</span>
          <span>{formatMoney(previewTotals.totalMinor, activeCurrency)}</span>
        </div>
      </div>

      {submitError && (
        <div className="mt-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {submitError}
        </div>
      )}

      <Button
        variant="primary"
        size="md"
        className="mt-4 w-full py-2.5 font-semibold"
        isLoading={isSubmitting}
        disabled={cart.length === 0 || !emailInput.trim()}
        onClick={onSubmitOrder}
      >
        Place Order
      </Button>
    </section>
  );
}
