import {
  CalculatedOrderItem,
  CouponInput,
  OrderPricingResult,
  PricedProductInput,
} from "../types/order.types.js";

export const pricingService = {
  calculateOrderPricing(
    items: PricedProductInput[],
    taxRatePercent: number,
    coupon?: CouponInput | null,
  ): OrderPricingResult {
    let subtotalMinor = 0;
    let totalDiscountMinor = 0;

    const calculatedItems: CalculatedOrderItem[] = items.map((item) => {
      const lineSubtotalMinor = item.unitPriceMinor * item.quantity;

      const isCouponApplicable =
        coupon != null &&
        (coupon.categoryCode === null ||
          coupon.categoryCode === item.categoryCode);

      const discountMinor = isCouponApplicable
        ? Math.round((lineSubtotalMinor * coupon.discountPercentage) / 100)
        : 0;

      const lineTotalMinor = lineSubtotalMinor - discountMinor;

      subtotalMinor += lineSubtotalMinor;
      totalDiscountMinor += discountMinor;

      return {
        productId: item.productId,
        productName: item.productName,
        productCategoryCode: item.categoryCode,
        quantity: item.quantity,
        unitPriceMinor: item.unitPriceMinor,
        lineSubtotalMinor,
        discountMinor,
        lineTotalMinor,
      };
    });

    const taxableAmountMinor = subtotalMinor - totalDiscountMinor;
    const taxMinor = Math.round((taxableAmountMinor * taxRatePercent) / 100);
    const totalMinor = taxableAmountMinor + taxMinor;

    return {
      items: calculatedItems,
      subtotalMinor,
      discountMinor: totalDiscountMinor,
      taxableAmountMinor,
      taxRatePercent,
      taxMinor,
      totalMinor,
    };
  },
};
