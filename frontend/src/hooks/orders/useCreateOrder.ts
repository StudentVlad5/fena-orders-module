import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, extractErrorMessage } from "../../api/client";
import { UI_CONSTANTS } from "../../config/constants";
import type { CartItem, Customer, Product } from "../../types/models";
import { CurrencyCodeEnum } from "../../types/enums";
import type { ToastType } from "../../components/UI/Toast/Toast";

interface UseCreateOrderParams {
  onOrderCreated: (orderId: string) => void;
  onNotify?: (type: ToastType, text: string) => void;
}

export function useCreateOrder({
  onOrderCreated,
  onNotify,
}: UseCreateOrderParams) {
  const queryClient = useQueryClient();

  const [emailInput, setEmailInput] = useState<string>(
    UI_CONSTANTS.DEFAULT_CUSTOMER_EMAIL,
  );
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
    mutationFn: () =>
      api.createOrder(
        {
          customerEmail: emailInput.trim(),
          couponCode: couponCode.trim() || undefined,
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
          })),
        },
        crypto.randomUUID(),
      ),
    onSuccess: (createdOrder) => {
      setCart([]);
      setCouponCode("");
      setSubmitError(null);
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      onNotify?.(
        "success",
        `Order ${createdOrder.orderNumber} created! You have ${UI_CONSTANTS.ORDER_EXPIRATION_MINUTES} minutes to complete payment.`,
      );
      onOrderCreated(createdOrder.id);
    },
    onError: (err) => {
      const msg = extractErrorMessage(err);
      setSubmitError(msg);
      onNotify?.("error", msg);
    },
  });

  const activeCurrency =
    selectedCustomer?.orderCurrencyCode ?? CurrencyCodeEnum.GBP;
  const activeVatRate = selectedCustomer?.deliveryCountry.vatRatePercent ?? 20;

  const getProductPriceMinor = (product: Product): number | null =>
    activeCurrency === CurrencyCodeEnum.GBP
      ? product.gbpMinor
      : product.eurMinor;

  const getMaxAllowedQuantity = (product: Product): number => {
    if (!product.allowSellingWhenOutOfStock) {
      return Math.max(0, product.inStock);
    }
    return (
      Math.max(0, product.inStock) +
      UI_CONSTANTS.MAX_BACKORDER_QUANTITY_PER_ITEM
    );
  };

  const addToCart = (product: Product) => {
    const maxAllowed = getMaxAllowedQuantity(product);
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (existing.quantity >= maxAllowed) return prev;
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      if (maxAllowed <= 0) return prev;
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const maxAllowed = getMaxAllowedQuantity(item.product);
          const nextQty = Math.min(
            maxAllowed,
            Math.max(0, item.quantity + delta),
          );
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0),
    );
  };

  const selectCustomerEmail = (email: string) => {
    setEmailInput(email);
    lookupCustomerMutation.mutate(email);
  };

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
      const unitPrice =
        activeCurrency === CurrencyCodeEnum.GBP
          ? (item.product.gbpMinor ?? 0)
          : (item.product.eurMinor ?? 0);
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
  }, [cart, selectedCustomer, couponCode, activeCurrency, activeVatRate]);

  return {
    emailInput,
    setEmailInput,
    selectedCustomer,
    customerLookupError,
    isLookingUpCustomer: lookupCustomerMutation.isPending,
    selectCustomerEmail,
    seedCustomers,
    products,
    productsLoading,
    activeCurrency,
    activeVatRate,
    getProductPriceMinor,
    getMaxAllowedQuantity,
    cart,
    addToCart,
    updateQuantity,
    couponCode,
    setCouponCode,
    previewTotals,
    submitError,
    isSubmittingOrder: createOrderMutation.isPending,
    submitOrder: () => createOrderMutation.mutate(),
  };
}
