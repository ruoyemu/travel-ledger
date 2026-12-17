import { useMemo, useState } from 'react';
import { Archive, Plus } from 'lucide-react';
import { api } from '../api/client';
import { CurrencySwitcherButton, CurrencySwitcherPanel } from '../components/CurrencySwitcherPanel';
import {
  HEALTH_ENTRY_COLORS,
  TearableHealthTicket,
  type UnifiedHealthEntry,
} from '../components/TearableHealthTicket';
import { useApp } from '../context/AppContext';
import { daysBetweenIso, fmtCents, subscriptionMonthlyCents, todayIso } from '../utils/format';
import { HealthSummaryStrip } from './HealthSummaryStrip';
import { HealthTrashSection } from './HealthTrashSection';

export function HealthView() {
  const {
    isDemoMode,
    accounts,
    setAccounts,
    plannedExpenses,
    setPlannedExpenses,
    trashedPlans,
    setTrashedPlans,
    subscriptions,
    setSubscriptions,
    trashedSubscriptions,
    setTrashedSubscriptions,
    loans,
    setLoans,
    trashedLoans,
    setTrashedLoans,
    displayCurrency,
    convertToDisplay,
    privacyMask,
    openPlanModal,
    openSubModal,
    openLoanModal,
    openTicketDetail,
    refreshAll,
    showToast,
  } = useApp();

  const [kindFilter, setKindFilter] = useState<'all' | 'plan' | 'sub' | 'loan'>('all');
  const [showTrash, setShowTrash] = useState(false);
  const [currencyPanelOpen, setCurrencyPanelOpen] = useState(false);
  const [paidSubIds, setPaidSubIds] = useState<string[]>([]);

  const today = todayIso();
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const paidSubSet = useMemo(() => new Set(paidSubIds), [paidSubIds]);

  const pendingPlans = plannedExpenses.filter((p) => !p.done);
  const plannedTotal = pendingPlans.reduce((s, p) => s + convertToDisplay(p.amountCents, p.currency), 0);

  const subsMonthlyTotal = subscriptions.reduce(
    (s, sub) => s + convertToDisplay(subscriptionMonthlyCents(sub.amountCents, sub.cycle), sub.currency),
    0
  );

  const openLoans = loans.filter((l) => !l.settled);
  const lendTotal = openLoans
    .filter((l) => l.direction === 'lend')
    .reduce((s, l) => s + convertToDisplay(l.amountCents, l.currency), 0);
  const borrowTotal = openLoans
    .filter((l) => l.direction === 'borrow')
    .reduce((s, l) => s + convertToDisplay(l.amountCents, l.currency), 0);

  const allEntries = useMemo<UnifiedHealthEntry[]>(() => {
    const list: UnifiedHealthEntry[] = [
      ...plannedExpenses.map((p): UnifiedHealthEntry => ({
        kind: 'plan',
        id: p.id,
        date: p.targetDate,
        title: p.title,
        color: HEALTH_ENTRY_COLORS.plan,
        badge: '计划',
        data: p,
      })),
      ...subscriptions.map((s): UnifiedHealthEntry => ({
        kind: 'sub',
        id: s.id,
        date: s.nextDate,
        title: s.name,
        color: HEALTH_ENTRY_COLORS.sub,
        badge: '订阅',
        data: s,
      })),
      ...loans.map((l): UnifiedHealthEntry => ({
        kind: 'loan',
        id: l.id,
        date: l.date,
        title: `${l.person} · ${l.direction === 'lend' ? '借出' : '借入'}`,
        color: l.direction === 'lend' ? HEALTH_ENTRY_COLORS.lend : HEALTH_ENTRY_COLORS.borrow,
        badge: l.direction === 'lend' ? '借出' : '借入',
        data: l,
      })),
    ];
    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [plannedExpenses, subscriptions, loans]);

  const visibleEntries = useMemo(
    () => (kindFilter === 'all' ? allEntries : allEntries.filter((e) => e.kind === kindFilter)),
    [allEntries, kindFilter]
  );

  const allTrashed = useMemo<UnifiedHealthEntry[]>(() => {
    return [
      ...trashedPlans.map((p): UnifiedHealthEntry => ({
        kind: 'plan',
        id: p.id,
        date: p.targetDate,
        title: p.title,
        color: HEALTH_ENTRY_COLORS.plan,
        badge: '计划',
        data: p,
      })),
      ...trashedSubscriptions.map((s): UnifiedHealthEntry => ({
        kind: 'sub',
        id: s.id,
        date: s.nextDate,
        title: s.name,
        color: HEALTH_ENTRY_COLORS.sub,
        badge: '订阅',
        data: s,
      })),
      ...trashedLoans.map((l): UnifiedHealthEntry => ({
        kind: 'loan',
        id: l.id,
        date: l.date,
        title: `${l.person} · ${l.direction === 'lend' ? '借出' : '借入'}`,
        color: l.direction === 'lend' ? HEALTH_ENTRY_COLORS.lend : HEALTH_ENTRY_COLORS.borrow,
        badge: l.direction === 'lend' ? '借出' : '借入',
        data: l,
      })),
    ];
  }, [trashedPlans, trashedSubscriptions, trashedLoans]);

  async function handleExecutePlan(id: string) {
    if (isDemoMode) {
      setPlannedExpenses((prev) => prev.map((p) => (p.id === id ? { ...p, done: true } : p)));
      showToast('已盖章「完成」并撕开票根', 'success');
      return;
    }
    try {
      await api.executePlan(id);
      showToast('已盖章「完成」、撕开票根并生成支出流水', 'success');
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败', 'error');
    }
  }

  async function handleUndoPlan(id: string) {
    if (isDemoMode) {
      setPlannedExpenses((prev) => prev.map((p) => (p.id === id ? { ...p, done: false } : p)));
      showToast('已接回票根并撤回计划完成', 'success');
      return;
    }
    try {
      await api.undoPlan(id);
      showToast('已接回票根、撤回计划完成并回滚支出流水', 'success');
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败', 'error');
    }
  }

  async function handleRecordSub(id: string) {
    setPaidSubIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    if (isDemoMode) {
      showToast('本期已盖章「完成」并撕开票根', 'success');
      return;
    }
    try {
      await api.recordSubscription(id);
      showToast('已记录本期订阅扣款并推进至下一周期', 'success');
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败', 'error');
    }
  }

  function handleUndoSub(id: string) {
    setPaidSubIds((prev) => prev.filter((item) => item !== id));
    showToast('已接回票根并撤销本期扣款', 'success');
  }

  async function handleToggleLoan(id: string) {
    if (isDemoMode) {
      const target = loans.find((l) => l.id === id);
      if (!target) return;
      const nextSettled = !target.settled;
      const sign = nextSettled ? 1 : -1;
      const delta = (target.direction === 'lend' ? target.amountCents : -target.amountCents) * sign;
      setLoans((prev) => prev.map((l) => (l.id === id ? { ...l, settled: nextSettled } : l)));
      setAccounts((prev) => prev.map((a) => (a.id === target.accountId ? { ...a, balanceCents: a.balanceCents + delta } : a)));
      showToast(nextSettled ? '已盖章「完成」并撕开票根' : '已撤销结清并恢复票根', 'success');
      return;
    }
    try {
      await api.toggleSettleLoan(id);
      showToast('已更新借贷状态并同步资金账户余额', 'success');
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败', 'error');
    }
  }

  async function handleSoftDelete(entry: UnifiedHealthEntry) {
    if (isDemoMode) {
      if (entry.kind === 'plan') {
        setPlannedExpenses((prev) => prev.filter((item) => item.id !== entry.id));
        setTrashedPlans((prev) => [{ ...entry.data, deletedAt: todayIso() }, ...prev]);
      } else if (entry.kind === 'sub') {
        setSubscriptions((prev) => prev.filter((item) => item.id !== entry.id));
        setTrashedSubscriptions((prev) => [{ ...entry.data, deletedAt: todayIso() }, ...prev]);
      } else {
        const target = entry.data;
        setLoans((prev) => prev.filter((item) => item.id !== entry.id));
        setTrashedLoans((prev) => [{ ...target, deletedAt: todayIso() }, ...prev]);
        if (!target.settled) {
          const revert = target.direction === 'lend' ? target.amountCents : -target.amountCents;
          setAccounts((prev) => prev.map((a) => (a.id === target.accountId ? { ...a, balanceCents: a.balanceCents + revert } : a)));
        }
      }
      showToast('已移入回收站', 'info');
      return;
    }

    if (entry.kind === 'plan') await api.deletePlan(entry.id);
    else if (entry.kind === 'sub') await api.deleteSubscription(entry.id);
    else await api.deleteLoan(entry.id);
    await refreshAll();
    showToast('已移入回收站', 'info');
  }

  async function handleRestore(entry: UnifiedHealthEntry) {
    if (isDemoMode) {
      if (entry.kind === 'plan') {
        setTrashedPlans((prev) => prev.filter((p) => p.id !== entry.id));
        setPlannedExpenses((prev) => [{ ...entry.data, deletedAt: null }, ...prev]);
      } else if (entry.kind === 'sub') {
        setTrashedSubscriptions((prev) => prev.filter((s) => s.id !== entry.id));
        setSubscriptions((prev) => [{ ...entry.data, deletedAt: null }, ...prev]);
      } else {
        const target = entry.data;
        setTrashedLoans((prev) => prev.filter((l) => l.id !== entry.id));
        setLoans((prev) => [{ ...target, deletedAt: null }, ...prev]);
        if (!target.settled) {
          const delta = target.direction === 'lend' ? -target.amountCents : target.amountCents;
          setAccounts((prev) => prev.map((a) => (a.id === target.accountId ? { ...a, balanceCents: a.balanceCents + delta } : a)));
        }
      }
      showToast('已从回收站恢复', 'success');
      return;
    }

    const kindParam = entry.kind === 'plan' ? 'plans' : entry.kind === 'sub' ? 'subscriptions' : 'loans';
    await api.restoreScheduleItem(kindParam, entry.id);
    await refreshAll();
    showToast('已从回收站恢复', 'success');
  }

  async function handlePermanentDelete(entry: UnifiedHealthEntry) {
    if (isDemoMode) {
      if (entry.kind === 'plan') setTrashedPlans((prev) => prev.filter((p) => p.id !== entry.id));
      else if (entry.kind === 'sub') setTrashedSubscriptions((prev) => prev.filter((s) => s.id !== entry.id));
      else setTrashedLoans((prev) => prev.filter((l) => l.id !== entry.id));
      showToast('已彻底删除', 'info');
      return;
    }

    const kindParam = entry.kind === 'plan' ? 'plans' : entry.kind === 'sub' ? 'subscriptions' : 'loans';
    await api.permanentDeleteScheduleItem(kindParam, entry.id);
    await refreshAll();
    showToast('已彻底删除', 'info');
  }

  async function handleRestoreAllTrash() {
    if (isDemoMode) {
      setPlannedExpenses((prev) => [...trashedPlans.map((p) => ({ ...p, deletedAt: null })), ...prev]);
      setSubscriptions((prev) => [...trashedSubscriptions.map((s) => ({ ...s, deletedAt: null })), ...prev]);
      const toRestoreLoans = trashedLoans;
      setLoans((prev) => [...toRestoreLoans.map((l) => ({ ...l, deletedAt: null })), ...prev]);
      setAccounts((prev) =>
        prev.map((a) => {
          const delta = toRestoreLoans
            .filter((l) => !l.settled && l.accountId === a.id)
            .reduce((s, l) => s + (l.direction === 'lend' ? -l.amountCents : l.amountCents), 0);
          return delta !== 0 ? { ...a, balanceCents: a.balanceCents + delta } : a;
        })
      );
      setTrashedPlans([]);
      setTrashedSubscriptions([]);
      setTrashedLoans([]);
      showToast('已全部恢复', 'success');
      return;
    }
    await Promise.all([
      api.restoreAllScheduleTrash('plans'),
      api.restoreAllScheduleTrash('subscriptions'),
      api.restoreAllScheduleTrash('loans'),
    ]);
    await refreshAll();
    showToast('已全部恢复回收站事项', 'success');
  }

  async function handleEmptyTrash() {
    if (isDemoMode) {
      setTrashedPlans([]);
      setTrashedSubscriptions([]);
      setTrashedLoans([]);
      showToast('回收站已清空', 'info');
      return;
    }
    await Promise.all([
      api.emptyScheduleTrash('plans'),
      api.emptyScheduleTrash('subscriptions'),
      api.emptyScheduleTrash('loans'),
    ]);
    await refreshAll();
    showToast('回收站已彻底清空', 'info');
  }

  return (
    <section className="space-y-5 view-enter">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif-display text-[30px] sm:text-[38px] font-semibold text-main leading-tight">
          行程与约定
        </h1>

        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 min-w-0">
          <CurrencySwitcherButton
            open={currencyPanelOpen}
            onToggle={() => setCurrencyPanelOpen((o) => !o)}
            compact
          />

          <button
            type="button"
            onClick={() => setShowTrash((v) => !v)}
            className={`pressable px-3 h-9 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
              showTrash ? 'bg-accent-soft border border-[var(--accent)] text-accent' : 'btn-secondary'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{showTrash ? '返回事项' : '回收站'}</span>
            {allTrashed.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-expense-soft text-expense text-[10px] font-semibold tabular-nums">
                {allTrashed.length}
              </span>
            )}
          </button>

          {!showTrash && (
            <>
              <button
                type="button"
                onClick={() => openPlanModal(today)}
                className="pressable px-3 h-9 rounded-[10px] btn-secondary text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" style={{ color: HEALTH_ENTRY_COLORS.plan }} /> 计划
              </button>
              <button
                type="button"
                onClick={() => openSubModal(today)}
                className="pressable px-3 h-9 rounded-[10px] btn-secondary text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" style={{ color: HEALTH_ENTRY_COLORS.sub }} /> 订阅
              </button>
              <button
                type="button"
                onClick={() => openLoanModal(today)}
                className="pressable px-3.5 h-9 rounded-[10px] btn-accent text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 借款
              </button>
            </>
          )}
        </div>
      </div>

      {currencyPanelOpen && <CurrencySwitcherPanel onClose={() => setCurrencyPanelOpen(false)} />}

      <HealthSummaryStrip
        kindFilter={kindFilter}
        pendingPlansCount={pendingPlans.length}
        plannedTotal={plannedTotal}
        subscriptionsCount={subscriptions.length}
        subsMonthlyTotal={subsMonthlyTotal}
        openLoansCount={openLoans.length}
        lendTotal={lendTotal}
        borrowTotal={borrowTotal}
        displayCurrency={displayCurrency}
        privacyMask={privacyMask}
        onSelectKind={(kind) => {
          setShowTrash(false);
          setKindFilter((k) => (k === kind ? 'all' : kind));
        }}
      />

      {showTrash ? (
        <HealthTrashSection
          allTrashed={allTrashed}
          today={today}
          displayCurrency={displayCurrency}
          convertToDisplay={convertToDisplay}
          privacyMask={privacyMask}
          onRestore={(entry) => void handleRestore(entry)}
          onPermanentDelete={(entry) => void handlePermanentDelete(entry)}
          onRestoreAll={() => void handleRestoreAllTrash()}
          onEmptyTrash={() => void handleEmptyTrash()}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h2 className="font-serif-display text-lg font-semibold text-main truncate">
                {kindFilter === 'plan'
                  ? '待办计划票根'
                  : kindFilter === 'sub'
                    ? '周期订阅票根'
                    : kindFilter === 'loan'
                      ? '借贷往来票根'
                      : '全部财务事项'}
              </h2>
              <span className="text-xs text-dim tabular-nums shrink-0">共 {visibleEntries.length} 条记录</span>
            </div>
            {kindFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setKindFilter('all')}
                className="btn-secondary px-2.5 py-1 rounded-[8px] text-xs font-medium shrink-0"
              >
                查看全部
              </button>
            )}
          </div>

          {visibleEntries.length === 0 ? (
            <div className="glass-card rounded-[20px] py-12 px-4 text-center space-y-2">
              <div className="text-sm font-semibold text-main">暂无相关财务事项</div>
              <p className="text-xs text-dim">点击上方「+ 计划 / + 订阅 / + 借款」即可新增记录。</p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleEntries.map((entry) => {
                const isCompleted =
                  (entry.kind === 'plan' && entry.data.done) ||
                  (entry.kind === 'loan' && entry.data.settled) ||
                  (entry.kind === 'sub' && paidSubSet.has(entry.id));

                let subtitleText = '';
                let noteText = '';
                let onPrimaryAction: (() => void) | null = null;

                if (entry.kind === 'plan') {
                  const p = entry.data;
                  const left = daysBetweenIso(today, p.targetDate);
                  subtitleText = `${p.targetDate} ${p.remindTime} · ${
                    p.done ? '已完成并入账' : left === 0 ? '今天到期' : left > 0 ? `还剩 ${left} 天` : `已过 ${-left} 天`
                  }`;
                  noteText = p.note;
                  onPrimaryAction = !p.done ? () => void handleExecutePlan(p.id) : () => void handleUndoPlan(p.id);
                } else if (entry.kind === 'sub') {
                  const s = entry.data;
                  const isPaid = paidSubSet.has(s.id);
                  subtitleText = `${s.cycle} · 下次 ${s.nextDate} · ${(s.accountId && accMap.get(s.accountId)?.name) || '默认账户'}${isPaid ? ' · 本期已扣款' : ''}`;
                  onPrimaryAction = isPaid ? () => handleUndoSub(s.id) : () => void handleRecordSub(s.id);
                } else {
                  const l = entry.data;
                  subtitleText = `${l.date} · ${accMap.get(l.accountId)?.name || '账户'}${l.settled ? ' · 已结清' : ''}`;
                  noteText = l.note;
                  onPrimaryAction = () => void handleToggleLoan(l.id);
                }

                return (
                  <TearableHealthTicket
                    key={`${entry.kind}_${entry.id}`}
                    entry={entry}
                    displayCurrency={displayCurrency}
                    displayAmountCents={convertToDisplay(entry.data.amountCents, entry.data.currency)}
                    isCompleted={isCompleted}
                    subtitleText={subtitleText}
                    noteText={noteText}
                    onPrimaryAction={onPrimaryAction}
                    onSoftDelete={() => void handleSoftDelete(entry)}
                    onOpenDetail={() => openTicketDetail({ kind: entry.kind, id: entry.id })}
                    privacyMask={privacyMask}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
