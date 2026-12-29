import { getDb } from '../db/connection.js';
import type { HealthAlert } from '../../../shared/types.js';
import { formatMoney, todayIsoDate } from '../utils/money.js';

export function computeLedgerHealth(userId: string): HealthAlert[] {
  const db = getDb();
  const alerts: HealthAlert[] = [];

  const activeTx = db.prepare(`
    SELECT id, type, amount_cents, base_amount_cents, date, note, account_id
    FROM transactions
    WHERE user_id = ? AND deleted_at IS NULL AND type = 'expense' AND is_refund = 0
    ORDER BY date DESC
    LIMIT 300
  `).all(userId) as Array<{
    id: string;
    type: string;
    amount_cents: number;
    base_amount_cents: number;
    date: string;
    note: string;
    account_id: string;
  }>;

  // 1. Potential duplicates (same date + same amount + same account)
  const seen = new Map<string, typeof activeTx>();
  for (const tx of activeTx) {
    const key = `${tx.date}|${tx.amount_cents}|${tx.account_id}`;
    const arr = seen.get(key) || [];
    arr.push(tx);
    seen.set(key, arr);
  }
  const dupGroups = Array.from(seen.values()).filter((g) => g.length >= 2);
  if (dupGroups.length > 0) {
    const sample = dupGroups[0][0];
    alerts.push({
      id: 'health_dup',
      kind: 'duplicate',
      severity: 'amber',
      title: `疑似重复记账 (${dupGroups.length})`,
      detail: `${sample.date.slice(5)} 多笔「${sample.note || '未备注'}」同为 ${formatMoney(sample.base_amount_cents)}`,
      targetView: 'transactions',
    });
  }

  // 2. Large expense in current month (> 25% of monthly expense and >= 500 CNY)
  const monthPrefix = todayIsoDate().slice(0, 7);
  const monthTx = activeTx.filter((t) => t.date.startsWith(monthPrefix));
  const totalMonthExp = monthTx.reduce((s, t) => s + t.base_amount_cents, 0);
  if (totalMonthExp > 0) {
    const large = monthTx.filter((t) => t.base_amount_cents >= 50000 && t.base_amount_cents / totalMonthExp >= 0.25);
    if (large.length > 0) {
      const top = large.sort((a, b) => b.base_amount_cents - a.base_amount_cents)[0];
      const pct = Math.round((top.base_amount_cents / totalMonthExp) * 100);
      alerts.push({
        id: 'health_large',
        kind: 'large_expense',
        severity: 'rose',
        title: `大额支出关注 (${large.length})`,
        detail: `${top.note || '大额消费'} ${formatMoney(top.base_amount_cents)}，占本月总支出约 ${pct}%`,
        targetView: 'transactions',
      });
    }
  }

  // 3. Subscriptions due within 7 days
  const today = new Date();
  const subs = db.prepare(`
    SELECT id, name, next_date, amount_cents
    FROM subscriptions
    WHERE user_id = ? AND active = 1 AND deleted_at IS NULL
    ORDER BY next_date ASC
  `).all(userId) as Array<{ id: string; name: string; next_date: string; amount_cents: number }>;

  const dueSoon = subs.filter((s) => {
    const diffDays = Math.ceil((new Date(s.next_date + 'T00:00:00').getTime() - today.getTime()) / 86400000);
    return diffDays >= -1 && diffDays <= 7;
  });
  if (dueSoon.length > 0) {
    const names = dueSoon.slice(0, 2).map((s) => s.name).join('、');
    alerts.push({
      id: 'health_sub',
      kind: 'sub_due',
      severity: 'indigo',
      title: `订阅即将到期 (${dueSoon.length})`,
      detail: `${names} 近期将自动扣款，请注意账户余额`,
      targetView: 'health',
    });
  }

  return alerts;
}
