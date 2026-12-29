import type { Dispatch, SetStateAction } from 'react';
import type {
  AccountItem,
  FxRateMap,
  LoanItem,
  PlannedExpenseItem,
  SubscriptionItem,
  TransactionItem,
} from '../../../shared/types';
import { api } from '../api/client';
import type { UnifiedHealthEntry } from '../components/TearableHealthTicket';
import { convertCents, todayIso } from '../utils/format';
import { applyTxBalanceDelta, createLocalId } from '../utils/ledgerMath';

export interface HealthActionDeps {
  isDemoMode: boolean;
  accounts: AccountItem[];
  setAccounts: Dispatch<SetStateAction<AccountItem[]>>;
  transactions: TransactionItem[];
  setTransactions: Dispatch<SetStateAction<TransactionItem[]>>;
  plannedExpenses: PlannedExpenseItem[];
  setPlannedExpenses: Dispatch<SetStateAction<PlannedExpenseItem[]>>;
  trashedPlans: PlannedExpenseItem[];
  setTrashedPlans: Dispatch<SetStateAction<PlannedExpenseItem[]>>;
  subscriptions: SubscriptionItem[];
  setSubscriptions: Dispatch<SetStateAction<SubscriptionItem[]>>;
  trashedSubscriptions: SubscriptionItem[];
  setTrashedSubscriptions: Dispatch<SetStateAction<SubscriptionItem[]>>;
  loans: LoanItem[];
  setLoans: Dispatch<SetStateAction<LoanItem[]>>;
  trashedLoans: LoanItem[];
  setTrashedLoans: Dispatch<SetStateAction<LoanItem[]>>;
  fxRates: FxRateMap;
  refreshAll: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

function buildScheduleExpenseTx(params: {
  amountCents: number;
  currency: PlannedExpenseItem['currency'];
  accountId: string | null;
  categoryId: string;
  note: string;
  accounts: AccountItem[];
  fxRates: FxRateMap;
}): TransactionItem | null {
  const acc = (params.accountId && params.accounts.find((a) => a.id === params.accountId)) || params.accounts[0];
  if (!acc) return null;
  const convertedCents = convertCents(params.amountCents, params.currency, acc.currency, params.fxRates.rates);
  const rate = params.fxRates.rates[acc.currency] || 1;
  return {
    id: createLocalId('tx'),
    type: 'expense',
    categoryId: params.categoryId,
    accountId: acc.id,
    toAccountId: null,
    currency: acc.currency,
    amountCents: convertedCents,
    fxRateToBase: rate,
    baseAmountCents: Math.round(convertedCents * rate),
    toCurrency: null,
    toAmountCents: null,
    isRefund: false,
    date: todayIso(),
    note: params.note,
    source: 'manual',
    flagged: null,
    deletedAt: null,
    createdAt: new Date().toISOString(),
  };
}

export async function executePlanAction(id: string, d: HealthActionDeps): Promise<void> {
  if (d.isDemoMode) {
    const plan = d.plannedExpenses.find((p) => p.id === id);
    if (!plan || plan.done) return;
    const newTx = buildScheduleExpenseTx({
      amountCents: plan.amountCents,
      currency: plan.currency,
      accountId: plan.accountId,
      categoryId: plan.categoryId || 'other',
      note: plan.note ? `${plan.title} · ${plan.note}` : plan.title,
      accounts: d.accounts,
      fxRates: d.fxRates,
    });
    if (newTx) {
      d.setTransactions((prev) => [newTx, ...prev]);
      d.setAccounts((prev) => applyTxBalanceDelta(prev, newTx, 1));
    }
    d.setPlannedExpenses((prev) =>
      prev.map((p) => (p.id === id ? { ...p, done: true, linkedTxId: newTx?.id ?? null } : p))
    );
    d.showToast(newTx ? '已盖章「完成」、生成支出账单并扣减余额' : '已盖章「完成」并撕开票根', 'success');
    return;
  }
  try {
    await api.executePlan(id);
    d.showToast('已盖章「完成」、撕开票根并生成支出流水', 'success');
    await d.refreshAll();
  } catch (err) {
    d.showToast(err instanceof Error ? err.message : '操作失败', 'error');
  }
}

export async function undoPlanAction(id: string, d: HealthActionDeps): Promise<void> {
  if (d.isDemoMode) {
    const plan = d.plannedExpenses.find((p) => p.id === id);
    if (!plan || !plan.done) return;
    const linkedTx = plan.linkedTxId ? d.transactions.find((t) => t.id === plan.linkedTxId) : undefined;
    if (linkedTx) {
      d.setTransactions((prev) => prev.filter((t) => t.id !== linkedTx.id));
      d.setAccounts((prev) => applyTxBalanceDelta(prev, linkedTx, -1));
    }
    d.setPlannedExpenses((prev) =>
      prev.map((p) => (p.id === id ? { ...p, done: false, linkedTxId: null } : p))
    );
    d.showToast(linkedTx ? '已接回票根、撤销支出账单并退回余额' : '已接回票根并撤回计划完成', 'success');
    return;
  }
  try {
    await api.undoPlan(id);
    d.showToast('已接回票根、撤回计划完成并回滚支出流水', 'success');
    await d.refreshAll();
  } catch (err) {
    d.showToast(err instanceof Error ? err.message : '操作失败', 'error');
  }
}

export async function recordSubAction(id: string, d: HealthActionDeps): Promise<void> {
  if (d.isDemoMode) {
    const sub = d.subscriptions.find((s) => s.id === id);
    if (!sub || sub.paidCycleDate === sub.nextDate) return;
    const newTx = buildScheduleExpenseTx({
      amountCents: sub.amountCents,
      currency: sub.currency,
      accountId: sub.accountId,
      categoryId: 'sub',
      note: `${sub.name}（${sub.cycle}订阅扣款）`,
      accounts: d.accounts,
      fxRates: d.fxRates,
    });
    if (newTx) {
      d.setTransactions((prev) => [newTx, ...prev]);
      d.setAccounts((prev) => applyTxBalanceDelta(prev, newTx, 1));
    }
    d.setSubscriptions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, paidCycleDate: s.nextDate, linkedTxId: newTx?.id ?? null } : s))
    );
    d.showToast(newTx ? '本期已盖章「完成」、扣减余额并生成支出账单' : '本期已盖章「完成」并撕开票根', 'success');
    return;
  }
  try {
    await api.recordSubscription(id);
    d.showToast('已记录本期订阅扣款并推进至下一周期', 'success');
    await d.refreshAll();
  } catch (err) {
    d.showToast(err instanceof Error ? err.message : '操作失败', 'error');
  }
}

export async function undoSubAction(id: string, d: HealthActionDeps): Promise<void> {
  if (d.isDemoMode) {
    const sub = d.subscriptions.find((s) => s.id === id);
    if (!sub || sub.paidCycleDate !== sub.nextDate) return;
    const linkedTx = sub.linkedTxId ? d.transactions.find((t) => t.id === sub.linkedTxId) : undefined;
    if (linkedTx) {
      d.setTransactions((prev) => prev.filter((t) => t.id !== linkedTx.id));
      d.setAccounts((prev) => applyTxBalanceDelta(prev, linkedTx, -1));
    }
    d.setSubscriptions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, paidCycleDate: null, linkedTxId: null } : s))
    );
    d.showToast(linkedTx ? '已接回票根、撤销本期扣款并退回余额' : '已接回票根并撤销本期扣款', 'success');
    return;
  }
  const sub = d.subscriptions.find((s) => s.id === id);
  try {
    if (sub?.linkedTxId) {
      await api.softDeleteTransaction(sub.linkedTxId);
      await d.refreshAll();
    }
    d.showToast('已接回票根并撤销本期扣款', 'success');
  } catch (err) {
    d.showToast(err instanceof Error ? err.message : '撤销失败', 'error');
  }
}

export async function toggleLoanAction(id: string, d: HealthActionDeps): Promise<void> {
  if (d.isDemoMode) {
    const target = d.loans.find((l) => l.id === id);
    if (!target) return;
    const nextSettled = !target.settled;
    const sign = nextSettled ? 1 : -1;
    const delta = (target.direction === 'lend' ? target.amountCents : -target.amountCents) * sign;
    d.setLoans((prev) =>
      prev.map((l) =>
        l.id === id ? { ...l, settled: nextSettled, settledAt: nextSettled ? new Date().toISOString() : null } : l
      )
    );
    d.setAccounts((prev) => prev.map((a) => (a.id === target.accountId ? { ...a, balanceCents: a.balanceCents + delta } : a)));
    d.showToast(nextSettled ? '已盖章「完成」并同步结清余额' : '已撤销结清并恢复票根', 'success');
    return;
  }
  try {
    await api.toggleSettleLoan(id);
    d.showToast('已更新借贷状态并同步资金账户余额', 'success');
    await d.refreshAll();
  } catch (err) {
    d.showToast(err instanceof Error ? err.message : '操作失败', 'error');
  }
}

export async function softDeleteHealthEntry(entry: UnifiedHealthEntry, d: HealthActionDeps): Promise<void> {
  if (d.isDemoMode) {
    if (entry.kind === 'plan') {
      d.setPlannedExpenses((prev) => prev.filter((item) => item.id !== entry.id));
      d.setTrashedPlans((prev) => [{ ...entry.data, deletedAt: todayIso() }, ...prev]);
    } else if (entry.kind === 'sub') {
      d.setSubscriptions((prev) => prev.filter((item) => item.id !== entry.id));
      d.setTrashedSubscriptions((prev) => [{ ...entry.data, deletedAt: todayIso() }, ...prev]);
    } else {
      const target = entry.data;
      d.setLoans((prev) => prev.filter((item) => item.id !== entry.id));
      d.setTrashedLoans((prev) => [{ ...target, deletedAt: todayIso() }, ...prev]);
      if (!target.settled) {
        const revert = target.direction === 'lend' ? target.amountCents : -target.amountCents;
        d.setAccounts((prev) => prev.map((a) => (a.id === target.accountId ? { ...a, balanceCents: a.balanceCents + revert } : a)));
      }
    }
    d.showToast('已移入回收站', 'info');
    return;
  }
  if (entry.kind === 'plan') await api.deletePlan(entry.id);
  else if (entry.kind === 'sub') await api.deleteSubscription(entry.id);
  else await api.deleteLoan(entry.id);
  await d.refreshAll();
  d.showToast('已移入回收站', 'info');
}

export async function restoreHealthEntry(entry: UnifiedHealthEntry, d: HealthActionDeps): Promise<void> {
  if (d.isDemoMode) {
    if (entry.kind === 'plan') {
      d.setTrashedPlans((prev) => prev.filter((p) => p.id !== entry.id));
      d.setPlannedExpenses((prev) => [{ ...entry.data, deletedAt: null }, ...prev]);
    } else if (entry.kind === 'sub') {
      d.setTrashedSubscriptions((prev) => prev.filter((s) => s.id !== entry.id));
      d.setSubscriptions((prev) => [{ ...entry.data, deletedAt: null }, ...prev]);
    } else {
      const target = entry.data;
      d.setTrashedLoans((prev) => prev.filter((l) => l.id !== entry.id));
      d.setLoans((prev) => [{ ...target, deletedAt: null }, ...prev]);
      if (!target.settled) {
        const delta = target.direction === 'lend' ? -target.amountCents : target.amountCents;
        d.setAccounts((prev) => prev.map((a) => (a.id === target.accountId ? { ...a, balanceCents: a.balanceCents + delta } : a)));
      }
    }
    d.showToast('已从回收站恢复', 'success');
    return;
  }
  const kindParam = entry.kind === 'plan' ? 'plans' : entry.kind === 'sub' ? 'subscriptions' : 'loans';
  await api.restoreScheduleItem(kindParam, entry.id);
  await d.refreshAll();
  d.showToast('已从回收站恢复', 'success');
}

export async function permanentDeleteHealthEntry(entry: UnifiedHealthEntry, d: HealthActionDeps): Promise<void> {
  if (d.isDemoMode) {
    if (entry.kind === 'plan') d.setTrashedPlans((prev) => prev.filter((p) => p.id !== entry.id));
    else if (entry.kind === 'sub') d.setTrashedSubscriptions((prev) => prev.filter((s) => s.id !== entry.id));
    else d.setTrashedLoans((prev) => prev.filter((l) => l.id !== entry.id));
    d.showToast('已彻底删除', 'info');
    return;
  }
  const kindParam = entry.kind === 'plan' ? 'plans' : entry.kind === 'sub' ? 'subscriptions' : 'loans';
  await api.permanentDeleteScheduleItem(kindParam, entry.id);
  await d.refreshAll();
  d.showToast('已彻底删除', 'info');
}

export async function restoreAllHealthTrash(d: HealthActionDeps): Promise<void> {
  if (d.isDemoMode) {
    d.setPlannedExpenses((prev) => [...d.trashedPlans.map((p) => ({ ...p, deletedAt: null })), ...prev]);
    d.setSubscriptions((prev) => [...d.trashedSubscriptions.map((s) => ({ ...s, deletedAt: null })), ...prev]);
    const toRestoreLoans = d.trashedLoans;
    d.setLoans((prev) => [...toRestoreLoans.map((l) => ({ ...l, deletedAt: null })), ...prev]);
    d.setAccounts((prev) =>
      prev.map((a) => {
        const delta = toRestoreLoans
          .filter((l) => !l.settled && l.accountId === a.id)
          .reduce((s, l) => s + (l.direction === 'lend' ? -l.amountCents : l.amountCents), 0);
        return delta !== 0 ? { ...a, balanceCents: a.balanceCents + delta } : a;
      })
    );
    d.setTrashedPlans([]);
    d.setTrashedSubscriptions([]);
    d.setTrashedLoans([]);
    d.showToast('已全部恢复', 'success');
    return;
  }
  await Promise.all([
    api.restoreAllScheduleTrash('plans'),
    api.restoreAllScheduleTrash('subscriptions'),
    api.restoreAllScheduleTrash('loans'),
  ]);
  await d.refreshAll();
  d.showToast('已全部恢复回收站事项', 'success');
}

export async function emptyHealthTrash(d: HealthActionDeps): Promise<void> {
  if (d.isDemoMode) {
    d.setTrashedPlans([]);
    d.setTrashedSubscriptions([]);
    d.setTrashedLoans([]);
    d.showToast('回收站已清空', 'info');
    return;
  }
  await Promise.all([
    api.emptyScheduleTrash('plans'),
    api.emptyScheduleTrash('subscriptions'),
    api.emptyScheduleTrash('loans'),
  ]);
  await d.refreshAll();
  d.showToast('回收站已彻底清空', 'info');
}
