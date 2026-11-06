/**
 * Formatting options for number formatting
 */
interface FormatNumberOptions {
  decimals?: number;
  thousandsSeparator?: string;
  decimalSeparator?: string;
  addPercentage?: boolean;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  compact?: boolean;
  addPlusSign?: boolean;
  locale?: string;
  style?: "decimal" | "currency" | "percent";
  currency?: string;
  fallback?: string;
}

/**
 * Formats a number with thousand separators and optional decimal places
 */
export function formatNumber(
  num: number | string | null | undefined,
  options: FormatNumberOptions = {},
): string {
  const {
    decimals = 0,
    thousandsSeparator = ",",
    decimalSeparator = ".",
    addPercentage = false,
    minimumFractionDigits = 0,
    maximumFractionDigits = 0,
    compact = false,
    addPlusSign = false,
    locale = "en-US",
    style = "decimal",
    currency = "USD",
    fallback = "N/A",
  } = options;

  if (num === null || num === undefined) {
    return fallback;
  }

  let number: number;
  if (typeof num === "string") {
    const cleaned = num.replace(/,/g, "");
    number = parseFloat(cleaned);
  } else {
    number = num;
  }

  if (isNaN(number) || !isFinite(number)) {
    return fallback;
  }

  if (compact) {
    const formatter = new Intl.NumberFormat(locale, {
      notation: "compact",
      compactDisplay: "short",
      minimumFractionDigits: minimumFractionDigits || decimals,
      maximumFractionDigits: maximumFractionDigits || decimals,
      style: style,
      currency: currency,
    });

    let result = formatter.format(number);

    if (addPlusSign && number > 0) {
      result = "+" + result;
    }

    if (addPercentage && style !== "percent") {
      result += "%";
    }

    return result;
  }

  const factor = Math.pow(10, decimals);
  const rounded = Math.round(number * factor) / factor;

  const parts = rounded.toFixed(decimals).split(".");
  let integerPart = parts[0];
  const decimalPart = parts[1] || "";

  const isNegative = integerPart.startsWith("-");
  const absInteger = isNegative ? integerPart.slice(1) : integerPart;
  const formattedInteger = absInteger.replace(
    /\B(?=(\d{3})+(?!\d))/g,
    thousandsSeparator,
  );

  let result = (isNegative ? "-" : "") + formattedInteger;

  if (decimals > 0 && decimalPart) {
    result += decimalSeparator + decimalPart;
  }

  if (addPlusSign && number > 0) {
    result = "+" + result;
  }

  if (addPercentage) {
    result += "%";
  }

  return result;
}
