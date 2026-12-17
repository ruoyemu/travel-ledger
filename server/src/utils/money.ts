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

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function advanceSubscriptionDate(isoDate: string, cycle: '每月' | '每季' | '每年'): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const monthsToAdd = cycle === '每年' ? 12 : cycle === '每季' ? 3 : 1;
  const target = new Date(y, (m || 1) - 1 + monthsToAdd, d || 1);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
}
