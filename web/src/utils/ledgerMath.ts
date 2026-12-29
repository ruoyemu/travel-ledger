import type {
  AccountItem,
  HealthAlert,
  SubscriptionCycle,
  SubscriptionItem,
  TransactionItem,
} from '../../../shared/types';
import { daysBetweenIso, fmtCents, todayIso } from './format';

export function createLocalId(prefix: 'tx' | 'plan' | 'sub' | 'loan' | 'acc'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function clampDayInMonth(year: number, month: number, day: number): number {
  const maxDay = new Date(year, month, 0).getDate();
  return Math.max(1, Math.min(day, maxDay));
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() + 1 === m && dt.getDate() === d;
}

export function advanceSubscriptionDateLocal(isoDate: string, cycle: SubscriptionCycle): string {
  const base = isValidIsoDate(isoDate) ? isoDate : todayIso();
  const [y, m, d] = base.split('-').map(Number);
  const monthsToAdd = cycle === '每年' ? 12 : cycle === '每季' ? 3 : 1;
  const totalMonths = y * 12 + (m - 1) + monthsToAdd;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  const nextDay = clampDayInMonth(nextYear, nextMonth, d);
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(nextDay).padStart(2, '0')}`;
}

/**
 * Single source of truth for applying (direction = 1) or reversing (direction = -1)
 * a transaction's balance effect across accounts.
 * - expense: deducts amountCents (negative refund amountCents adds back automatically)
 * - income: adds amountCents
 * - transfer: deducts amountCents from accountId, adds toAmountCents (fallback abs(amountCents)) to toAccountId
 */
export function applyTxBalanceDelta(
  accounts: AccountItem[],
  tx: Pick<TransactionItem, 'type' | 'accountId' | 'toAccountId' | 'amountCents' | 'toAmountCents'>,
  direction: 1 | -1
): AccountItem[] {
  const nowIso = new Date().toISOString();
  const toAmt = tx.toAmountCents != null ? tx.toAmountCents : Math.abs(tx.amountCents);

  return accounts.map((acc) => {
    let delta = 0;
    if (tx.type === 'expense') {
      if (acc.id === tx.accountId) delta += -tx.amountCents * direction;
    } else if (tx.type === 'income') {
      if (acc.id === tx.accountId) delta += tx.amountCents * direction;
    } else if (tx.type === 'transfer') {
      if (acc.id === tx.accountId) delta += -tx.amountCents * direction;
      if (tx.toAccountId && acc.id === tx.toAccountId) delta += toAmt * direction;
    }
    if (delta === 0) return acc;
    return {
      ...acc,
      balanceCents: acc.balanceCents + delta,
      updatedAt: nowIso,
    };
  });
}

export function computeLocalHealthAlerts(
  transactions: TransactionItem[],
  subscriptions: SubscriptionItem[],
  today = todayIso()
): HealthAlert[] {
  const alerts: HealthAlert[] = [];
  const activeTxs = transactions.filter((t) => !t.deletedAt);

  // 1. Potential duplicates: same date + type + account + amountCents (non-transfer)
  const dupBuckets = new Map<string, TransactionItem[]>();
  for (const tx of activeTxs) {
    if (tx.type === 'transfer') continue;
    const key = `${tx.date}|${tx.type}|${tx.accountId}|${tx.amountCents}`;
    const bucket = dupBuckets.get(key);
    if (bucket) bucket.push(tx);
    else dupBuckets.set(key, [tx]);
  }
  let dupCount = 0;
  for (const [key, list] of dupBuckets.entries()) {
    if (list.length < 2) continue;
    dupCount += 1;
    if (dupCount > 5) break;
    const sample = list[0];
    alerts.push({
      id: `alert_dup_${key}`,
      kind: 'duplicate',
      severity: 'amber',
      title: `疑似重复记账 (${list.length} 笔)`,
      detail: `${sample.date} 同账户出现 ${list.length} 笔 ${fmtCents(Math.abs(sample.amountCents), sample.currency)}（${sample.note || '无备注'}）`,
      targetView: 'transactions',
    });
  }

  // 2. Large single expense in current month (>= ¥500 and >= 25% of month expenses)
  const curMonthPrefix = today.slice(0, 7);
  const monthExpenses = activeTxs.filter(
    (t) => t.type === 'expense' && t.date.startsWith(curMonthPrefix)
  );
  const netMonthExpenseBase = monthExpenses.reduce((s, t) => s + t.baseAmountCents, 0);
  if (netMonthExpenseBase > 0) {
    const largeCandidates = monthExpenses
      .filter((t) => !t.isRefund && t.baseAmountCents >= 50000 && t.baseAmountCents / netMonthExpenseBase >= 0.25)
      .sort((a, b) => b.baseAmountCents - a.baseAmountCents)
      .slice(0, 3);
    for (const tx of largeCandidates) {
      const pct = Math.min(100, Math.round((tx.baseAmountCents / netMonthExpenseBase) * 100));
      alerts.push({
        id: `alert_large_${tx.id}`,
        kind: 'large_expense',
        severity: 'rose',
        title: '本月单笔大额支出',
        detail: `「${tx.note || '未命名支出'}」${fmtCents(tx.amountCents, tx.currency)}，占本月支出 ${pct}%`,
        targetView: 'transactions',
      });
    }
  }

  // 3. Subscriptions due within next 7 days (or overdue within 3 days) and unpaid for current cycle
  const dueSubs = subscriptions
    .filter((s) => s.active && !s.deletedAt && s.paidCycleDate !== s.nextDate && isValidIsoDate(s.nextDate))
    .map((s) => ({ sub: s, days: daysBetweenIso(today, s.nextDate) }))
    .filter((x) => x.days >= -3 && x.days <= 7)
    .sort((a, b) => a.days - b.days)
    .slice(0, 5);

  for (const { sub, days } of dueSubs) {
    const timing = days < 0 ? `已逾期 ${Math.abs(days)} 天` : days === 0 ? '今日到期' : `${days} 天后`;
    alerts.push({
      id: `alert_sub_${sub.id}_${sub.nextDate}`,
      kind: 'sub_due',
      severity: 'indigo',
      title: days <= 0 ? '订阅待核对扣款' : '订阅即将续费',
      detail: `「${sub.name}」${timing}（${sub.nextDate}）预计扣款 ${fmtCents(sub.amountCents, sub.currency)}`,
      targetView: 'health',
    });
  }

  return alerts;
}
