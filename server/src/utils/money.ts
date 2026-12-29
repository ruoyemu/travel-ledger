import type { CurrencyCode } from '../../../shared/types.js';
import { CURRENCY_SYMBOLS } from '../../../shared/types.js';

export function toBaseCents(amountCents: number, fxRateToBase: number): number {
  return Math.round(amountCents * fxRateToBase);
}

export function formatMoney(cents: number, currency: CurrencyCode = 'CNY'): string {
  const sym = CURRENCY_SYMBOLS[currency] || '¥';
  const sign = cents < 0 ? '-' : '';
  const abs = (Math.abs(cents) / 100).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${sym}${abs}`;
}

export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysAgoIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function advanceSubscriptionDate(isoDate: string, cycle: '每月' | '每季' | '每年'): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const monthsToAdd = cycle === '每年' ? 12 : cycle === '每季' ? 3 : 1;
  const totalMonths = (y || new Date().getFullYear()) * 12 + ((m || 1) - 1) + monthsToAdd;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  const maxDay = new Date(nextYear, nextMonth, 0).getDate();
  const nextDay = Math.max(1, Math.min(d || 1, maxDay));
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(nextDay).padStart(2, '0')}`;
}
