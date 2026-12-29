import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { getRateToBase } from '../services/rates.js';
import { toBaseCents } from '../utils/money.js';
import type { CurrencyCode } from '../../../shared/types.js';

export const CURRENCY_ENUM = ['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP', 'KRW', 'USDT'] as const;

export const planBodySchema = z.object({
  title: z.string().min(1, '请输入计划名称').max(80),
  amountCents: z.number().int().positive('金额必须大于 0'),
  currency: z.enum(CURRENCY_ENUM).default('CNY'),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  remindTime: z.string().regex(/^\d{2}:\d{2}$/).default('10:00'),
  accountId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  note: z.string().max(240).optional(),
});

export const subBodySchema = z.object({
  name: z.string().min(1, '请输入订阅名称').max(80),
  amountCents: z.number().int().positive('金额必须大于 0'),
  currency: z.enum(CURRENCY_ENUM).default('CNY'),
  cycle: z.enum(['每月', '每季', '每年']).default('每月'),
  nextDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  accountId: z.string().nullable().optional(),
  color: z.string().max(20).default('#6366f1'),
});

export const loanBodySchema = z.object({
  person: z.string().min(1, '请输入往来对象').max(50),
  direction: z.enum(['lend', 'borrow']),
  amountCents: z.number().int().positive('金额必须大于 0'),
  accountId: z.string().min(1, '请选择关联资金账户'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().max(240).optional(),
});

export const SCHEDULE_TABLE_MAP: Record<string, string> = {
  plans: 'planned_expenses',
  subscriptions: 'subscriptions',
  loans: 'loans',
};

export function resolveUserAccount(
  userId: string,
  preferredId: string | null | undefined
): { id: string; currency: CurrencyCode } | null {
  const db = getDb();
  if (preferredId) {
    const exact = db
      .prepare('SELECT id, currency FROM accounts WHERE id = ? AND user_id = ?')
      .get(preferredId, userId) as { id: string; currency: CurrencyCode } | undefined;
    if (exact) return exact;
  }
  const first = db
    .prepare('SELECT id, currency FROM accounts WHERE user_id = ? ORDER BY created_at ASC LIMIT 1')
    .get(userId) as { id: string; currency: CurrencyCode } | undefined;
  return first || null;
}

export function convertToAccountCurrencyCents(
  amountCents: number,
  fromCurrency: CurrencyCode,
  targetCurrency: CurrencyCode
): number {
  if (fromCurrency === targetCurrency) return amountCents;
  const baseCents = toBaseCents(amountCents, getRateToBase(fromCurrency));
  const targetRate = getRateToBase(targetCurrency);
  return Math.round(baseCents / targetRate);
}
