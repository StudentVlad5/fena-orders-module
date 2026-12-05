import { CurrencyCodeEnum } from "../types/enums";

export function formatMoney(
  minorAmount: number,
  currency: CurrencyCodeEnum | string,
): string {
  const symbol = currency === CurrencyCodeEnum.GBP ? "£" : "€";
  const sign = minorAmount < 0 ? "-" : "";
  const absoluteMajor = (Math.abs(minorAmount) / 100).toFixed(2);
  return `${sign}${symbol}${absoluteMajor}`;
}
