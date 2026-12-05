import { describe, expect, it } from "vitest";
import { formatMoney } from "../src/utils/formatters";
import { CurrencyCodeEnum } from "../src/types/enums";

describe("formatMoney", () => {
  it("formats GBP minor units correctly", () => {
    expect(formatMoney(25000, CurrencyCodeEnum.GBP)).toBe("£250.00");
    expect(formatMoney(99, CurrencyCodeEnum.GBP)).toBe("£0.99");
  });

  it("formats EUR minor units correctly", () => {
    expect(formatMoney(17998, CurrencyCodeEnum.EUR)).toBe("€179.98");
  });
});
