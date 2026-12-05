import { describe, expect, it } from "vitest";
import { pricingService } from "../src/services/pricing.service.js";
import { ProductCategoryEnum } from "../src/types/enums.js";

describe("pricingService.calculateOrderPricing", () => {
  const sampleItems = [
    {
      productId: "prod-1",
      productName: "Ergonomic Office Chair",
      categoryCode: ProductCategoryEnum.FURNITURE,
      quantity: 1,
      unitPriceMinor: 25000, // £250.00
    },
    {
      productId: "prod-2",
      productName: "Mechanical Keyboard",
      categoryCode: ProductCategoryEnum.ELECTRONICS,
      quantity: 2,
      unitPriceMinor: 8999, // £89.99 * 2 = £179.98 (17998)
    },
  ];

  it("calculates subtotal, UK VAT (20%), and total without coupon", () => {
    const result = pricingService.calculateOrderPricing(sampleItems, 20, null);

    expect(result.subtotalMinor).toBe(42998); // 25000 + 17998
    expect(result.discountMinor).toBe(0);
    expect(result.taxableAmountMinor).toBe(42998);
    expect(result.taxMinor).toBe(8600); // Math.round(42998 * 0.20) = 8599.6 -> 8600
    expect(result.totalMinor).toBe(51598);
  });

  it("applies category-restricted coupon ONLY to matching category items", () => {
    const electronicsCoupon = {
      code: "TECH15",
      discountPercentage: 15,
      categoryCode: ProductCategoryEnum.ELECTRONICS,
    };

    const result = pricingService.calculateOrderPricing(
      sampleItems,
      23,
      electronicsCoupon,
    );

    // Знижка 15% тільки на клавіатури (17998 * 0.15 = 2699.7 -> 2700), стілець без знижки
    expect(result.items[0].discountMinor).toBe(0);
    expect(result.items[1].discountMinor).toBe(2700);
    expect(result.discountMinor).toBe(2700);

    const expectedTaxable = 42998 - 2700; // 40298
    const expectedTax = Math.round((expectedTaxable * 23) / 100); // 9268.54 -> 9269
    expect(result.taxableAmountMinor).toBe(expectedTaxable);
    expect(result.taxMinor).toBe(expectedTax);
    expect(result.totalMinor).toBe(expectedTaxable + expectedTax);
  });

  it("applies global coupon (categoryCode = null) to all items", () => {
    const globalCoupon = {
      code: "WELCOME10",
      discountPercentage: 10,
      categoryCode: null,
    };

    const result = pricingService.calculateOrderPricing(
      sampleItems,
      20,
      globalCoupon,
    );

    // 10% від 25000 = 2500; 10% від 17998 = 1799.8 -> 1800
    expect(result.discountMinor).toBe(4300);
    expect(result.taxableAmountMinor).toBe(38698);
    expect(result.taxMinor).toBe(7740); // Math.round(38698 * 0.2) = 7739.6 -> 7740
    expect(result.totalMinor).toBe(46438);
  });
});
