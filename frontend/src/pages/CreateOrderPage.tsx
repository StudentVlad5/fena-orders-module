import { useMemo, useState, useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, extractErrorMessage } from "../api/client";
import type { CartItem, Customer, Product } from "../types/models";
import { CurrencyCodeEnum } from "../types/enums";
import { formatMoney } from "../utils/formatters";

interface CreateOrderPageProps {
  onOrderCreated: (orderId: string) => void;
}

export function CreateOrderPage({ onOrderCreated }: CreateOrderPageProps) {
  const queryClient = useQueryClient();

  const [emailInput, setEmailInput] = useState("alice.smith@example.co.uk");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null,
  );
  const [customerLookupError, setCustomerLookupError] = useState<string | null>(
    null,
  );

  const [cart, setCart] = useState<CartItem[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { data: products = [], isLoading: productsLoading } = useQuery({
    queryKey: ["products"],
    queryFn: api.getProducts,
  });

  const { data: seedCustomers = [] } = useQuery({
    queryKey: ["customers"],
    queryFn: api.getCustomers,
  });

  const lookupCustomerMutation = useMutation({
    mutationFn: api.getCustomerByEmail,
    onSuccess: (customer) => {
      setSelectedCustomer(customer);
      setCustomerLookupError(null);
      setCouponCode("");
      // Очищаємо з кошика товари, які не мають ціни у валюті нового клієнта
      setCart((prev) =>
        prev.filter((item) =>
          customer.orderCurrencyCode === CurrencyCodeEnum.GBP
            ? item.product.gbpMinor != null
            : item.product.eurMinor != null,
        ),
      );
    },
    onError: (err) => {
      setSelectedCustomer(null);
      setCustomerLookupError(extractErrorMessage(err));
    },
  });

  const createOrderMutation = useMutation({
    mutationFn: () => {
      const idempotencyKey = crypto.randomUUID();
      return api.createOrder(
        {
          customerEmail: emailInput.trim(),
          couponCode: couponCode.trim() || undefined,
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
          })),
        },
        idempotencyKey,
      );
    },
    onSuccess: (createdOrder) => {
      setCart([]);
      setCouponCode("");
      setSubmitError(null);
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      onOrderCreated(createdOrder.id);
    },
    onError: (err) => {
      setSubmitError(extractErrorMessage(err));
    },
  });

  const activeCurrency =
    selectedCustomer?.orderCurrencyCode ?? CurrencyCodeEnum.GBP;
  const activeVatRate = selectedCustomer?.deliveryCountry.vatRatePercent ?? 20;

  const getProductPriceMinor = useCallback(
    (product: Product): number | null => {
      return activeCurrency === CurrencyCodeEnum.GBP
        ? product.gbpMinor
        : product.eurMinor;
    },
    [activeCurrency],
  );

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: Math.max(0, item.quantity + delta) }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  // Live-розрахунок замовлення (ідентичний логіці бекенду)
  const previewTotals = useMemo(() => {
    const matchedCoupon =
      selectedCustomer && couponCode.trim()
        ? selectedCustomer.discountCoupons.find(
            (c) =>
              c.code.toUpperCase() === couponCode.trim().toUpperCase() &&
              !c.expired,
          )
        : null;

    let subtotalMinor = 0;
    let discountMinor = 0;

    for (const item of cart) {
      const unitPrice = getProductPriceMinor(item.product) ?? 0;
      const lineSubtotal = unitPrice * item.quantity;
      const applicable =
        matchedCoupon != null &&
        (matchedCoupon.categoryCode === null ||
          matchedCoupon.categoryCode === item.product.categoryCode);

      const lineDiscount = applicable
        ? Math.round((lineSubtotal * matchedCoupon.discountPercentage) / 100)
        : 0;

      subtotalMinor += lineSubtotal;
      discountMinor += lineDiscount;
    }

    const taxable = subtotalMinor - discountMinor;
    const taxMinor = Math.round((taxable * activeVatRate) / 100);
    const totalMinor = taxable + taxMinor;

    return {
      subtotalMinor,
      discountMinor,
      taxMinor,
      totalMinor,
      matchedCoupon,
    };
  }, [selectedCustomer, couponCode, activeVatRate, cart, getProductPriceMinor]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Ліва колонка: Клієнт + Каталог товарів */}
      <div className="lg:col-span-2 space-y-6">
        {/* Блок вибору клієнта */}
        <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-3">
            1. Customer Identification
          </h2>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="Enter customer email..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={() => lookupCustomerMutation.mutate(emailInput)}
              disabled={lookupCustomerMutation.isPending || !emailInput.trim()}
              className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {lookupCustomerMutation.isPending
                ? "Checking..."
                : "Verify Customer"}
            </button>
          </div>

          {/* Швидкий вибір тестових клієнтів із БД */}
          {seedCustomers.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Quick select:</span>
              {seedCustomers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setEmailInput(c.email);
                    lookupCustomerMutation.mutate(c.email);
                  }}
                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                >
                  {c.name} ({c.deliveryCountryCode} / {c.orderCurrencyCode})
                </button>
              ))}
            </div>
          )}

          {customerLookupError && (
            <p className="mt-2 text-sm text-red-600">{customerLookupError}</p>
          )}

          {selectedCustomer && (
            <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 flex flex-wrap gap-4">
              <span>
                <strong>Customer:</strong> {selectedCustomer.name}
              </span>
              <span>
                <strong>Country:</strong>{" "}
                {selectedCustomer.deliveryCountry.name} (VAT{" "}
                {selectedCustomer.deliveryCountry.vatRatePercent}%)
              </span>
              <span>
                <strong>Currency:</strong> {selectedCustomer.orderCurrencyCode}
              </span>
              <span>
                <strong>History:</strong>{" "}
                {selectedCustomer.completedOrdersCount} completed /{" "}
                {selectedCustomer.abandonedOrdersCount} abandoned
              </span>
            </div>
          )}
        </section>

        {/* Каталог товарів */}
        <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              2. Product Catalog
            </h2>
            <span className="text-xs text-slate-500">
              Prices shown in {activeCurrency} (excl. VAT)
            </span>
          </div>

          {productsLoading ? (
            <p className="text-sm text-slate-500">Loading products...</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {products.map((product) => {
                const priceMinor = getProductPriceMinor(product);
                const inCartQty =
                  cart.find((item) => item.product.id === product.id)
                    ?.quantity ?? 0;
                const isOutOfStock =
                  product.inStock <= 0 && !product.allowSellingWhenOutOfStock;
                const reachedMaxStock =
                  !product.allowSellingWhenOutOfStock &&
                  inCartQty >= product.inStock;
                const isUnavailableInCurrency = priceMinor == null;

                return (
                  <div
                    key={product.id}
                    className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between bg-slate-50/40"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-slate-900 text-sm">
                          {product.name}
                        </h3>
                        {product.category && (
                          <span className="text-[11px] uppercase tracking-wide px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                            {product.category.name}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        {product.shortDescription}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {priceMinor != null
                            ? formatMoney(priceMinor, activeCurrency)
                            : `N/A in ${activeCurrency}`}
                        </div>
                        <div className="text-xs text-slate-500">
                          {product.inStock > 0
                            ? `In stock: ${product.inStock}`
                            : product.allowSellingWhenOutOfStock
                              ? "Backorder available"
                              : "Out of stock"}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={
                          isOutOfStock ||
                          reachedMaxStock ||
                          isUnavailableInCurrency
                        }
                        onClick={() => addToCart(product)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 transition"
                      >
                        {inCartQty > 0
                          ? `Add More (${inCartQty})`
                          : "Add to Order"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Права колонка: Підсумок замовлення */}
      <div className="lg:col-span-1">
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
                  item.product.allowSellingWhenOutOfStock ||
                  item.quantity < item.product.inStock;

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
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.product.id, -1)}
                        className="w-6 h-6 rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
                      >
                        -
                      </button>
                      <span className="w-6 text-center font-medium">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={!canIncrement}
                        onClick={() => updateQuantity(item.product.id, 1)}
                        className="w-6 h-6 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Поле введення купона */}
          <div className="mb-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Discount Coupon (optional)
            </label>
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="e.g. TECH15, WELCOME10"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm uppercase"
            />
            {selectedCustomer &&
              selectedCustomer.discountCoupons.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {selectedCustomer.discountCoupons.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCouponCode(c.code)}
                      className={`text-[11px] px-2 py-0.5 rounded border ${
                        c.expired
                          ? "bg-red-50 text-red-600 border-red-200 line-through"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                      }`}
                    >
                      {c.code} (-{c.discountPercentage}%
                      {c.categoryCode ? ` ${c.categoryCode}` : ""})
                    </button>
                  ))}
                </div>
              )}
          </div>

          {/* Фінансовий розрахунок */}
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
              <span>
                {formatMoney(previewTotals.totalMinor, activeCurrency)}
              </span>
            </div>
          </div>

          {submitError && (
            <div className="mt-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {submitError}
            </div>
          )}

          <button
            type="button"
            disabled={
              cart.length === 0 ||
              !emailInput.trim() ||
              createOrderMutation.isPending
            }
            onClick={() => createOrderMutation.mutate()}
            className="mt-4 w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-lg disabled:opacity-50 transition"
          >
            {createOrderMutation.isPending
              ? "Creating Order..."
              : "Place Order"}
          </button>
        </section>
      </div>
    </div>
  );
}
