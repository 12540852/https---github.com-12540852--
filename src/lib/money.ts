import type { CurrencyCode, FxRate } from '../types/domain';

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; minorUnit: number; label: string }
> = {
  TWD: { symbol: 'NT$', minorUnit: 1, label: '新台幣 (TWD)' },
  USD: { symbol: 'US$', minorUnit: 100, label: '美元 (USD)' },
  JPY: { symbol: '¥', minorUnit: 1, label: '日圓 (JPY)' },
  EUR: { symbol: '€', minorUnit: 100, label: '歐元 (EUR)' },
};

/**
 * Convert user-entered major currency amount (e.g. 120.50 USD or 350 TWD)
 * into integer minor units to prevent floating-point drift.
 */
export function toMinorUnits(majorAmount: number, currency: CurrencyCode): number {
  const factor = CURRENCY_META[currency].minorUnit;
  return Math.round(majorAmount * factor);
}

/**
 * Convert stored integer minor units back to major units for display/math.
 */
export function toMajorUnits(minorAmount: number, currency: CurrencyCode): number {
  const factor = CURRENCY_META[currency].minorUnit;
  return minorAmount / factor;
}

/**
 * Format an integer minor-unit amount with thousands separators and consistent sign (N7).
 */
export function formatMoney(
  minorAmount: number,
  currency: CurrencyCode = 'TWD',
  options?: { showSign?: boolean }
): string {
  const meta = CURRENCY_META[currency];
  const major = toMajorUnits(minorAmount, currency);
  const absMajor = Math.abs(major);
  const decimals = meta.minorUnit === 100 ? 2 : 0;
  const formatted = absMajor.toLocaleString('zh-TW', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  if (minorAmount < 0) {
    return `-${meta.symbol}${formatted}`;
  }
  if (options?.showSign && minorAmount > 0) {
    return `+${meta.symbol}${formatted}`;
  }
  return `${meta.symbol}${formatted}`;
}

export function formatPercent(ratio: number, options?: { showSign?: boolean; decimals?: number }): string {
  const decimals = options?.decimals ?? 2;
  const pct = ratio * 100;
  const absStr = Math.abs(pct).toFixed(decimals);
  if (pct < 0) return `-${absStr}%`;
  if (options?.showSign && pct > 0) return `+${absStr}%`;
  return `${absStr}%`;
}

/**
 * Convert an integer minor-unit amount in `currency` to integer TWD.
 */
export function convertToTwd(
  minorAmount: number,
  currency: CurrencyCode,
  fxRates: Record<string, FxRate>
): { twd: number; rateDate?: string; rate?: number; missingRate: boolean } {
  if (currency === 'TWD') {
    return { twd: Math.round(minorAmount), rate: 1, missingRate: false };
  }
  const pair = `${currency}_TWD`;
  const fx = fxRates[pair];
  if (!fx) {
    return { twd: Math.round(toMajorUnits(minorAmount, currency)), missingRate: true };
  }
  const major = toMajorUnits(minorAmount, currency);
  return {
    twd: Math.round(major * fx.rate),
    rateDate: fx.rateDate,
    rate: fx.rate,
    missingRate: false,
  };
}

/**
 * Semantic text color classes supporting Taiwan (red up / green down) and international conventions.
 * Always paired with explicit +/- signs (N7 / N10).
 */
export function getPnLTextClass(value: number, convention: 'tw' | 'intl' = 'tw'): string {
  if (value === 0) return 'text-slate-600 dark:text-slate-300';
  const isPositive = value > 0;
  if (convention === 'tw') {
    return isPositive
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-emerald-600 dark:text-emerald-400';
  }
  return isPositive
    ? 'text-emerald-600 dark:text-emerald-400'
    : 'text-rose-600 dark:text-rose-400';
}
