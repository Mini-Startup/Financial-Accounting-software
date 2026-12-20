import { formatCurrencySymbol, getCurrencyLocale } from './currency';
import {
  formatDateForInput,
  formatDisplayDate as _formatDisplayDate,
  getLocalISODate,
  replaceIsoDatesInText,
} from './dateUtils';

/** Typographic minus sign (U+2212) — never use ASCII hyphen for negative financial values. */
export const MINUS_SIGN = '\u2212';

/** Em-dash placeholder for null / undefined / unavailable values. */
export const EMPTY_PLACEHOLDER = '\u2014';

export type NumericInput = number | string | null | undefined;

function toFiniteNumber(value: NumericInput): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const cleaned = String(value).replace(/[,\s\u2212]/g, (m) => (m === '\u2212' ? '-' : ''));
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Canonical UI display date: "24 Nov 2026" (DD MMM YYYY, space-separated, 4-digit year).
 * Zero ISO leakage. Defaults to em-dash ("—") for empty/invalid inputs.
 */
export function formatDisplayDate(
  dateVal: string | number | Date | null | undefined,
  fallback: string = EMPTY_PLACEHOLDER
): string {
  return _formatDisplayDate(dateVal, fallback);
}

/**
 * Formats a date range as "01 Nov 2026 – 24 Nov 2026" (or single date if both match).
 */
export function formatDisplayDateRange(
  from: string | number | Date | null | undefined,
  to: string | number | Date | null | undefined,
  separator = ' \u2013 '
): string {
  const f = _formatDisplayDate(from, '');
  const t = _formatDisplayDate(to, '');
  if (f && t) return f === t ? f : `${f}${separator}${t}`;
  return f || t || EMPTY_PLACEHOLDER;
}

export { formatDateForInput, getLocalISODate, replaceIsoDatesInText, getCurrencyLocale };

export interface FormatMoneyOptions {
  /** Fixed decimal places (default: 2). */
  decimals?: number;
  /** Minimum decimal places (overrides decimals if provided). */
  minDecimals?: number;
  /** Maximum decimal places (overrides decimals if provided). */
  maxDecimals?: number;
  /** Whether to prefix currency symbol (default: true). */
  showSymbol?: boolean;
  /** Explicit currency symbol override. */
  symbol?: string | null;
  /** Prefix positive non-zero values with "+" (default: false). */
  showPlus?: boolean;
  /** Placeholder when null/undefined/NaN (default: "—"). */
  fallback?: string;
}

/**
 * Formats monetary values with locale-aware grouping:
 * - INR -> en-IN (lakh/crore: 1,23,456.00)
 * - USD / AED / MYR / EUR / GBP / others -> en-US (3-digit: 123,456.00)
 * Always uses typographic minus (U+2212) "−" for negative values and "—" for null/NaN.
 */
export function formatMoney(
  value: NumericInput,
  currencyCode?: string | null,
  options: FormatMoneyOptions = {}
): string {
  const {
    decimals = 2,
    minDecimals = decimals,
    maxDecimals = decimals,
    showSymbol = true,
    symbol,
    showPlus = false,
    fallback = EMPTY_PLACEHOLDER,
  } = options;

  const num = toFiniteNumber(value);
  if (num === null) return fallback;

  const isNegative = num < 0 && Math.abs(num) >= 0.5 * Math.pow(10, -maxDecimals);
  const absVal = Math.abs(num);
  const cleanZero = absVal < 0.5 * Math.pow(10, -maxDecimals) ? 0 : absVal;

  const locale = getCurrencyLocale(currencyCode);
  const formattedAbs = cleanZero.toLocaleString(locale, {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  });

  const sym = showSymbol ? formatCurrencySymbol(symbol, currencyCode) : '';
  if (isNegative) return `${MINUS_SIGN}${sym}${formattedAbs}`;
  if (showPlus && cleanZero > 0) return `+${sym}${formattedAbs}`;
  return `${sym}${formattedAbs}`;
}

export interface FormatRateOptions {
  /** Minimum decimal places (default: 2). */
  minDecimals?: number;
  /** Maximum decimal places (default: 4). */
  maxDecimals?: number;
  /** Currency code for grouping & optional symbol (default: USD/3-digit grouping). */
  currencyCode?: string | null;
  /** Whether to prefix currency symbol (default: false). */
  showSymbol?: boolean;
  /** Explicit symbol override. */
  symbol?: string | null;
  /** Placeholder when null/undefined/NaN (default: "—"). */
  fallback?: string;
}

/**
 * Formats market/execution/closing/settlement rates.
 * Uses 3-digit grouping (or lakh/crore if INR), 2–4 decimals by default, and "—" for null.
 */
export function formatRate(value: NumericInput, options: FormatRateOptions = {}): string {
  const {
    minDecimals = 2,
    maxDecimals = 4,
    currencyCode,
    showSymbol = false,
    symbol,
    fallback = EMPTY_PLACEHOLDER,
  } = options;

  return formatMoney(value, currencyCode, {
    minDecimals,
    maxDecimals,
    showSymbol,
    symbol,
    fallback,
  });
}

export interface FormatQtyOptions {
  /** Maximum decimal places (default: 2; integers render without trailing zeros). */
  maxDecimals?: number;
  /** Minimum decimal places (default: 0). */
  minDecimals?: number;
  /** Show leading "+" for positive quantities (default: false). */
  showPlus?: boolean;
  /** Grouping locale (default: "en-US"). */
  locale?: 'en-IN' | 'en-US';
  /** Placeholder when null/undefined/NaN (default: "—"). */
  fallback?: string;
}

/**
 * Formats contract quantities / lots / units with typographic minus "−" and tabular-nums friendly output.
 */
export function formatQty(value: NumericInput, options: FormatQtyOptions = {}): string {
  const {
    maxDecimals = 2,
    minDecimals = 0,
    showPlus = false,
    locale = 'en-US',
    fallback = EMPTY_PLACEHOLDER,
  } = options;

  const num = toFiniteNumber(value);
  if (num === null) return fallback;

  const threshold = 0.5 * Math.pow(10, -maxDecimals);
  const isNegative = num < 0 && Math.abs(num) >= threshold;
  const cleanAbs = Math.abs(num) < threshold ? 0 : Math.abs(num);

  const formatted = cleanAbs.toLocaleString(locale, {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  });

  if (isNegative) return `${MINUS_SIGN}${formatted}`;
  if (showPlus && cleanAbs > 0) return `+${formatted}`;
  return formatted;
}

export interface FormatDeltaOptions {
  /** Decimal places for absolute delta (default: 2). */
  decimals?: number;
  /** Optional percent change (already computed as percentage, e.g. -1.25 for -1.25%). */
  pct?: NumericInput;
  /** Decimal places for percentage (default: 2). */
  pctDecimals?: number;
  /** Currency code if formatting a currency delta. */
  currencyCode?: string | null;
  /** Show currency symbol (default: false). */
  showSymbol?: boolean;
  /** Explicit symbol override. */
  symbol?: string | null;
  /** Placeholder when delta is null/undefined/NaN (default: "—"). */
  fallback?: string;
}

/**
 * Formats signed price/PnL delta with typographic minus "−" and optional percentage in parens.
 * Example: "+12.50 (+1.25%)" or "−4.20 (−0.80%)" or "0.00".
 */
export function formatDelta(value: NumericInput, options: FormatDeltaOptions = {}): string {
  const {
    decimals = 2,
    pct,
    pctDecimals = 2,
    currencyCode,
    showSymbol = false,
    symbol,
    fallback = EMPTY_PLACEHOLDER,
  } = options;

  const num = toFiniteNumber(value);
  if (num === null) return fallback;

  const base = formatMoney(num, currencyCode, {
    decimals,
    showSymbol,
    symbol,
    showPlus: true,
    fallback,
  });

  const pctNum = toFiniteNumber(pct);
  if (pctNum === null) return base;

  const pctThreshold = 0.5 * Math.pow(10, -pctDecimals);
  const pctIsNeg = pctNum < 0 && Math.abs(pctNum) >= pctThreshold;
  const pctAbs = (Math.abs(pctNum) < pctThreshold ? 0 : Math.abs(pctNum)).toFixed(pctDecimals);
  const pctSign = pctIsNeg ? MINUS_SIGN : pctNum >= pctThreshold ? '+' : '';
  return `${base} (${pctSign}${pctAbs}%)`;
}

export interface FormatDrCrOptions {
  currencyCode?: string | null;
  showSymbol?: boolean;
  symbol?: string | null;
  decimals?: number;
  /** Explicit Dr/Cr side override; if omitted, inferred from sign of value. */
  side?: 'Dr' | 'Cr' | null;
  /** When inferring from sign: true means negative = Dr, positive = Cr (default: true). */
  negativeMeansDr?: boolean;
  fallback?: string;
}

export interface FormattedDrCr {
  /** Combined string e.g. "1,234.50 Dr" or "0.00" or "—". */
  text: string;
  /** Unsigned formatted amount string e.g. "₹1,23,456.00". */
  amount: string;
  /** Neutral suffix "Dr" | "Cr" | null (null when zero or unavailable). */
  side: 'Dr' | 'Cr' | null;
  isZero: boolean;
}

/**
 * Formats accounting balances with a strictly neutral Dr / Cr suffix (no +/- sign).
 * Per design spec: Dr/Cr is always neutral slate; only standalone signed negatives get #B42318.
 */
export function formatDrCr(
  value: NumericInput,
  options: FormatDrCrOptions = {}
): FormattedDrCr {
  const {
    currencyCode = 'INR',
    showSymbol = true,
    symbol,
    decimals = 2,
    side: explicitSide,
    negativeMeansDr = true,
    fallback = EMPTY_PLACEHOLDER,
  } = options;

  const num = toFiniteNumber(value);
  if (num === null) {
    return { text: fallback, amount: fallback, side: null, isZero: false };
  }

  const threshold = 0.5 * Math.pow(10, -decimals);
  const isZero = Math.abs(num) < threshold;
  const amount = formatMoney(Math.abs(num), currencyCode, {
    decimals,
    showSymbol,
    symbol,
    showPlus: false,
    fallback,
  });

  if (isZero) {
    return { text: amount, amount, side: null, isZero: true };
  }

  const side: 'Dr' | 'Cr' =
    explicitSide ??
    (negativeMeansDr ? (num < 0 ? 'Dr' : 'Cr') : num > 0 ? 'Dr' : 'Cr');

  return {
    text: `${amount} ${side}`,
    amount,
    side,
    isZero: false,
  };
}

/**
 * Normalizes raw security names for clean table display:
 * - Converts embedded DD-MMM-YY or DDMMMYY tokens to readable "DD MMM YYYY" (e.g. "28-MAY-26" -> "28 May 2026")
 * - Collapses extra whitespace without destroying ticker, strike price, or Call/Put markers.
 */
export function formatSecurityDisplay(securityName?: string | null, fallback = EMPTY_PLACEHOLDER): string {
  if (!securityName) return fallback;
  const trimmed = String(securityName).replace(/\s+/g, ' ').trim();
  if (!trimmed) return fallback;

  const monthMap: Record<string, string> = {
    JAN: 'Jan', FEB: 'Feb', MAR: 'Mar', APR: 'Apr', MAY: 'May', JUN: 'Jun',
    JUL: 'Jul', AUG: 'Aug', SEP: 'Sep', OCT: 'Oct', NOV: 'Nov', DEC: 'Dec',
  };

  return trimmed
    .replace(/\b(\d{4})-(\d{2})-(\d{2})(?:T[\d:.]+Z?)?\b/g, (full, y, m, d) => {
      const mKeys = Object.values(monthMap);
      const idx = parseInt(m, 10) - 1;
      return idx >= 0 && idx < 12 ? `${d} ${mKeys[idx]} ${y}` : full;
    })
    .replace(/\b(\d{1,2})-?([A-Za-z]{3})-?(\d{2}|\d{4})\b/g, (full, d, mon, yr) => {
      const key = mon.toUpperCase();
      if (!monthMap[key]) return full;
      const year = yr.length === 2 ? `20${yr}` : yr;
      const day = String(d).padStart(2, '0');
      return `${day} ${monthMap[key]} ${year}`;
    });
}
