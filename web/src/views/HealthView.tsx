import { useEffect, useMemo, useState } from 'react';
import { Archive, Plus } from 'lucide-react';
import { CurrencySwitcherButton, CurrencySwitcherPanel } from '../components/CurrencySwitcherPanel';
import {
  HEALTH_ENTRY_COLORS,
  TearableHealthTicket,
  type UnifiedHealthEntry,
} from '../components/TearableHealthTicket';
import { useApp } from '../context/AppContext';
import { subscriptionMonthlyCents, todayIso } from '../utils/format';
import { buildHealthEntryMeta, HealthCalendarCard, toUnifiedHealthEntries } from './HealthCalendarCard';
import { HealthSummaryStrip } from './HealthSummaryStrip';
import { HealthTrashSection } from './HealthTrashSection';
import {
  emptyHealthTrash,
  executePlanAction,
  permanentDeleteHealthEntry,
  recordSubAction,
  restoreAllHealthTrash,
  restoreHealthEntry,
  softDeleteHealthEntry,
  toggleLoanAction,
  undoPlanAction,
  undoSubAction,
} from './healthActions';

export function HealthView() {
  const {
    isDemoMode,
    accounts,
    setAccounts,
    transactions,
    setTransactions,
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
    fxRates,
    healthNavNonce,
    consumePendingHealthCategory,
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

  const now = new Date();
  const [kindFilter, setKindFilter] = useState<'all' | 'plan' | 'sub' | 'loan'>('all');
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [currencyPanelOpen, setCurrencyPanelOpen] = useState(false);

  // Consume one-shot deep-link filter when arriving from Dashboard overview cards or TicketDeckCard
  useEffect(() => {
    const pending = consumePendingHealthCategory();
    if (pending) {
      setShowTrash(false);
      setKindFilter(pending);
      setSelectedDate(null);
    }
  }, [healthNavNonce, consumePendingHealthCategory]);

  const today = todayIso();
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const actionDeps = {
    isDemoMode,
    accounts,
    setAccounts,
    transactions,
    setTransactions,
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
    fxRates,
    refreshAll,
    showToast,
  };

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

  const allEntries = useMemo<UnifiedHealthEntry[]>(
    () => toUnifiedHealthEntries(plannedExpenses, subscriptions, loans).sort((a, b) => a.date.localeCompare(b.date)),
    [plannedExpenses, subscriptions, loans]
  );

  const kindEntries = useMemo(
    () => (kindFilter === 'all' ? allEntries : allEntries.filter((e) => e.kind === kindFilter)),
    [allEntries, kindFilter]
  );

  const visibleEntries = useMemo(
    () => (selectedDate ? kindEntries.filter((e) => e.date === selectedDate) : kindEntries),
    [kindEntries, selectedDate]
  );

  const allTrashed = useMemo<UnifiedHealthEntry[]>(
    () => toUnifiedHealthEntries(trashedPlans, trashedSubscriptions, trashedLoans),
    [trashedPlans, trashedSubscriptions, trashedLoans]
  );

  const handleStepCalMonth = (delta: number) => {
    const d = new Date(calYear, calMonth - 1 + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth() + 1);
    setSelectedDate(null);
  };

  const handleResetCalToday = () => {
    const t = new Date();
    setCalYear(t.getFullYear());
    setCalMonth(t.getMonth() + 1);
    setSelectedDate(null);
  };

  return (
    <section className="space-y-5 view-enter">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif-display text-[30px] sm:text-[38px] font-semibold text-main leading-tight">
          行程与约定
        </h1>

        <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <CurrencySwitcherButton
              open={currencyPanelOpen}
              onToggle={() => setCurrencyPanelOpen((o) => !o)}
              compact
              className="w-full sm:w-auto"
            />
            <button
              type="button"
              onClick={() => setShowTrash((v) => !v)}
              className={`pressable px-3 h-9 rounded-[10px] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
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
          </div>

          {!showTrash && (
            <div className="grid grid-cols-3 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => openPlanModal(selectedDate || today)}
                className="pressable px-3 h-9 rounded-[10px] btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" style={{ color: HEALTH_ENTRY_COLORS.plan }} /> 计划
              </button>
              <button
                type="button"
                onClick={() => openSubModal(selectedDate || today)}
                className="pressable px-3 h-9 rounded-[10px] btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" style={{ color: HEALTH_ENTRY_COLORS.sub }} /> 订阅
              </button>
              <button
                type="button"
                onClick={() => openLoanModal(selectedDate || today)}
                className="pressable px-3.5 h-9 rounded-[10px] btn-accent text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 借款
              </button>
            </div>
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
          onRestore={(entry) => void restoreHealthEntry(entry, actionDeps)}
          onPermanentDelete={(entry) => void permanentDeleteHealthEntry(entry, actionDeps)}
          onRestoreAll={() => void restoreAllHealthTrash(actionDeps)}
          onEmptyTrash={() => void emptyHealthTrash(actionDeps)}
        />
      ) : (
        <div className="space-y-4">
          <HealthCalendarCard
            entries={kindEntries}
            calYear={calYear}
            calMonth={calMonth}
            today={today}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onStepMonth={handleStepCalMonth}
            onResetToday={handleResetCalToday}
          />

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h2 className="font-serif-display text-lg font-semibold text-main truncate">
                  {selectedDate
                    ? `${selectedDate} 事项`
                    : kindFilter === 'plan'
                      ? '待办计划票根'
                      : kindFilter === 'sub'
                        ? '周期订阅票根'
                        : kindFilter === 'loan'
                          ? '借贷往来票根'
                          : '全部财务事项'}
                </h2>
                <span className="text-xs text-dim tabular-nums shrink-0">共 {visibleEntries.length} 条记录</span>
              </div>
              {(kindFilter !== 'all' || selectedDate !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setKindFilter('all');
                    setSelectedDate(null);
                  }}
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
                  const { subtitleText, noteText, isCompleted } = buildHealthEntryMeta(entry, today, accMap);
                  const onPrimaryAction =
                    entry.kind === 'plan'
                      ? !entry.data.done
                        ? () => void executePlanAction(entry.id, actionDeps)
                        : () => void undoPlanAction(entry.id, actionDeps)
                      : entry.kind === 'sub'
                        ? entry.data.paidCycleDate === entry.data.nextDate
                          ? () => void undoSubAction(entry.id, actionDeps)
                          : () => void recordSubAction(entry.id, actionDeps)
                        : () => void toggleLoanAction(entry.id, actionDeps);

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
                      onSoftDelete={() => void softDeleteHealthEntry(entry, actionDeps)}
                      onOpenDetail={() => openTicketDetail({ kind: entry.kind, id: entry.id })}
                      privacyMask={privacyMask}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
