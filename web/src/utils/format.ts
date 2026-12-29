import {
  CURRENCY_SYMBOLS,
  DEFAULT_RATES_TO_CNY,
  type CurrencyCode,
  type SubscriptionCycle,
} from '../../../shared/types';

export function isCapacitorNative(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    )
  );
}

export function subscriptionMonthlyCents(amountCents: number, cycle: SubscriptionCycle): number {
  if (cycle === '每年') return Math.round(amountCents / 12);
  if (cycle === '每季') return Math.round(amountCents / 3);
  return amountCents;
}

export function convertCents(
  cents: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  ratesToCny?: Partial<Record<CurrencyCode, number>>
): number {
  if (fromCurrency === toCurrency || cents === 0) return cents;
  const fromRate = ratesToCny?.[fromCurrency] || DEFAULT_RATES_TO_CNY[fromCurrency] || 1;
  const toRate = ratesToCny?.[toCurrency] || DEFAULT_RATES_TO_CNY[toCurrency] || 1;
  return Math.round((cents * fromRate) / toRate);
}

export function getCrossRate(
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  ratesToCny?: Partial<Record<CurrencyCode, number>>
): number {
  if (fromCurrency === toCurrency) return 1;
  const fromRate = ratesToCny?.[fromCurrency] || DEFAULT_RATES_TO_CNY[fromCurrency] || 1;
  const toRate = ratesToCny?.[toCurrency] || DEFAULT_RATES_TO_CNY[toCurrency] || 1;
  return fromRate / toRate;
}

export function fmtCents(
  cents: number,
  currency: CurrencyCode = 'CNY',
  opts?: { showSign?: boolean; masked?: boolean }
): string {
  if (opts?.masked) return '••••••';
  const sym = CURRENCY_SYMBOLS[currency] || '¥';
  const zeroDec = currency === 'JPY' || currency === 'KRW';
  const absVal = (Math.abs(cents) / 100).toLocaleString('zh-CN', {
    minimumFractionDigits: zeroDec ? 0 : 2,
    maximumFractionDigits: zeroDec ? 0 : 2,
  });
  if (opts?.showSign) {
    return `${cents < 0 ? '-' : '+'}${sym}${absVal}`;
  }
  return `${cents < 0 ? '-' : ''}${sym}${absVal}`;
}

export function formatDateIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayIso(): string {
  return formatDateIso(new Date());
}

/** Returns Monday..Sunday range (ISO strings + Date objects) containing (year, month, day). */
export function getWeekRange(year: number, month: number, day: number): {
  start: Date;
  end: Date;
  startIso: string;
  endIso: string;
  days: Array<{ date: Date; iso: string; weekdayLabel: string }>;
} {
  const anchor = new Date(year, month - 1, day);
  const dow = (anchor.getDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - dow);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  const weekdayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const days = weekdayNames.map((weekdayLabel, idx) => {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + idx);
    return { date: dt, iso: formatDateIso(dt), weekdayLabel };
  });
  return {
    start,
    end,
    startIso: formatDateIso(start),
    endIso: formatDateIso(end),
    days,
  };
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = new Date(fromIso + 'T00:00:00').getTime();
  const b = new Date(toIso + 'T00:00:00').getTime();
  return Math.round((b - a) / 86400000);
}
