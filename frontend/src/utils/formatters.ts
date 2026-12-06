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

export function formatUtcDateTime(isoString: string): string {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(date);
}
