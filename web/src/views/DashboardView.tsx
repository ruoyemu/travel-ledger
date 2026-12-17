import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ReceiptText } from 'lucide-react';
import { api } from '../api/client';
import { BillTicketStub } from '../components/BillTicketStub';
import { CalendarPopover } from '../components/CalendarPopover';
import { TicketDeckCard } from '../components/TicketDeckCard';
import { useApp, type PeriodMode } from '../context/AppContext';
import { fmtCents, formatDateIso, getWeekRange, subscriptionMonthlyCents } from '../utils/format';
import { DashboardCategorySection } from './dashboard/DashboardCategorySection';
import { DashboardKpiCard } from './dashboard/DashboardKpiCard';
import { DashboardOverviewGrid } from './dashboard/DashboardOverviewGrid';
import { DashboardRhythmSection } from './dashboard/DashboardRhythmSection';

type FlowFocus = 'expense' | 'income';

export function DashboardView() {
  const {
    isDemoMode,
    accounts,
    categories,
    transactions,
    plannedExpenses,
    subscriptions,
    loans,
    healthAlerts,
    settings,
    setSettings,
    displayCurrency,
    convertToDisplay,
    convertCnyToDisplay,
    periodMode,
    year,
    month,
    selectedDay,
    setPeriod,
    stepPeriod,
    privacyMask,
    setCurrentView,
    openHealthCategory,
    openTicketDetail,
    refreshAll,
    showToast,
  } = useApp();

  const [calOpen, setCalOpen] = useState(false);
  const calAnchorRef = useRef<HTMLDivElement>(null);
  const [flowFocus, setFlowFocus] = useState<FlowFocus>('expense');
  const [expandedRow, setExpandedRow] = useState<'budget' | 'health' | null>(null);
  const [budgetEditing, setBudgetEditing] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  const monthlyBudgetCents = settings?.monthlyBudgetCents || 800000;

  const weekRange = useMemo(() => {
    const anchorDay = selectedDay || new Date().getDate();
    return getWeekRange(year, month, anchorDay);
  }, [year, month, selectedDay]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'week') {
      const s = weekRange.start;
      const e = weekRange.end;
      return `${s.getMonth() + 1}月${s.getDate()}日 – ${e.getMonth() + 1}月${e.getDate()}日`;
    }
    if (periodMode === 'year') return `${year}年`;
    return `${year}年${month}月`;
  }, [periodMode, year, month, weekRange]);

  const periodTxs = useMemo(() => {
    return transactions.filter((t) => {
      if (periodMode === 'year') return t.date.startsWith(`${year}-`);
      if (periodMode === 'week') return t.date >= weekRange.startIso && t.date <= weekRange.endIso;
      return t.date.startsWith(`${year}-${String(month).padStart(2, '0')}`);
    });
  }, [transactions, periodMode, year, month, weekRange]);

  const expenseTxs = useMemo(() => periodTxs.filter((t) => t.type === 'expense'), [periodTxs]);
  const incomeTxs = useMemo(() => periodTxs.filter((t) => t.type === 'income'), [periodTxs]);
  const focusTxs = flowFocus === 'expense' ? expenseTxs : incomeTxs;

  const totalExpenseCents = useMemo(() => expenseTxs.reduce((s, t) => s + t.baseAmountCents, 0), [expenseTxs]);
  const totalIncomeCents = useMemo(() => incomeTxs.reduce((s, t) => s + t.baseAmountCents, 0), [incomeTxs]);
  const netBalanceCents = totalIncomeCents - totalExpenseCents;
  const focusTotalCents = flowFocus === 'expense' ? totalExpenseCents : totalIncomeCents;

  const daysDivisor = useMemo(() => {
    const now = new Date();
    const todayStr = formatDateIso(now);
    if (periodMode === 'week') {
      if (todayStr >= weekRange.startIso && todayStr <= weekRange.endIso) return ((now.getDay() + 6) % 7) + 1;
      return 7;
    }
    if (periodMode === 'year') return 365;
    if (now.getFullYear() === year && now.getMonth() + 1 === month) return Math.max(1, now.getDate());
    return new Date(year, month, 0).getDate();
  }, [periodMode, year, month, weekRange]);

  const dailyAvgCents = Math.round(focusTotalCents / daysDivisor);

  const prevComparison = useMemo(() => {
    let prevSum = 0;
    let label = '';

    if (periodMode === 'year') {
      const prevPrefix = `${year - 1}-`;
      label = `${year - 1}年同期`;
      prevSum = transactions
        .filter((t) => t.type === flowFocus && t.date.startsWith(prevPrefix))
        .reduce((s, t) => s + t.baseAmountCents, 0);
    } else if (periodMode === 'week') {
      const prevStart = new Date(weekRange.start.getFullYear(), weekRange.start.getMonth(), weekRange.start.getDate() - 7);
      const prevEnd = new Date(prevStart.getFullYear(), prevStart.getMonth(), prevStart.getDate() + daysDivisor - 1);
      const prevStartIso = formatDateIso(prevStart);
      const prevEndIso = formatDateIso(prevEnd);
      label = `${prevStart.getMonth() + 1}/${prevStart.getDate()}–${prevEnd.getMonth() + 1}/${prevEnd.getDate()}`;
      prevSum = transactions
        .filter((t) => t.type === flowFocus && t.date >= prevStartIso && t.date <= prevEndIso)
        .reduce((s, t) => s + t.baseAmountCents, 0);
    } else {
      const prevM = new Date(year, month - 2, 1);
      const prevPrefix = `${prevM.getFullYear()}-${String(prevM.getMonth() + 1).padStart(2, '0')}-`;
      label = `${prevM.getMonth() + 1}月1日–${prevM.getMonth() + 1}月${daysDivisor}日`;
      prevSum = transactions
        .filter((t) => t.type === flowFocus && t.date.startsWith(prevPrefix) && Number(t.date.slice(8, 10)) <= daysDivisor)
        .reduce((s, t) => s + t.baseAmountCents, 0);
    }

    const delta = focusTotalCents - prevSum;
    let headline = '— 持平';
    if (prevSum === 0 && focusTotalCents > 0) headline = '新增记录';
    else if (prevSum > 0 && delta !== 0) {
      const pct = Math.round((Math.abs(delta) / prevSum) * 100);
      headline = delta > 0 ? `↑ ${pct}%` : `↓ ${pct}%`;
    }
    return { delta, headline, label };
  }, [transactions, periodMode, year, month, weekRange, daysDivisor, flowFocus, focusTotalCents]);

  const fmtDisp = (cnyCents: number) => fmtCents(convertCnyToDisplay(cnyCents), displayCurrency, { masked: privacyMask });

  const totalNetWorthDisplayCents = useMemo(() => {
    const accTotal = accounts.reduce((s, a) => s + convertToDisplay(a.balanceCents, a.currency), 0);
    const loanDelta = loans
      .filter((l) => !l.settled)
      .reduce((s, l) => {
        const base = convertToDisplay(l.amountCents, l.currency);
        return s + (l.direction === 'lend' ? base : -base);
      }, 0);
    return accTotal + loanDelta;
  }, [accounts, loans, convertToDisplay]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const activePlans = plannedExpenses.filter((p) => !p.done);
  const activePlansSum = activePlans.reduce((s, p) => s + convertToDisplay(p.amountCents, p.currency), 0);
  const openLoans = loans.filter((l) => !l.settled);
  const pendingLendCents = openLoans
    .filter((l) => l.direction === 'lend')
    .reduce((s, l) => s + convertToDisplay(l.amountCents, l.currency), 0);
  const subsMonthlyCents = subscriptions.reduce(
    (s, sub) => s + convertToDisplay(subscriptionMonthlyCents(sub.amountCents, sub.cycle), sub.currency),
    0
  );

  const now = new Date();
  const curMonthPrefix =
    periodMode === 'year'
      ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      : `${year}-${String(month).padStart(2, '0')}`;
  const monthExpenseForBudget = transactions
    .filter((t) => t.type === 'expense' && t.date.startsWith(curMonthPrefix))
    .reduce((s, t) => s + t.baseAmountCents, 0);
  const budgetPct = Math.min(100, monthlyBudgetCents > 0 ? Math.round((monthExpenseForBudget / monthlyBudgetCents) * 100) : 0);
  const budgetLeft = monthlyBudgetCents - monthExpenseForBudget;
  const remainingDaysInMonth = Math.max(1, new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1);
  const dailyAllowanceCents = Math.max(0, Math.round(budgetLeft / remainingDaysInMonth));

  const recentTxs = useMemo(
    () => [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8),
    [transactions]
  );

  async function handleSaveBudget() {
    const val = Number.parseFloat(budgetInput);
    if (!Number.isFinite(val) || val < 100) {
      showToast('请输入不小于 100 的月度预算', 'error');
      return;
    }
    if (isDemoMode) {
      setSettings((prev) => (prev ? { ...prev, monthlyBudgetCents: Math.round(val * 100) } : prev));
      setBudgetEditing(false);
      showToast('月度总预算已更新', 'success');
      return;
    }
    try {
      await api.updateSettings({ monthlyBudgetCents: Math.round(val * 100) });
      setBudgetEditing(false);
      await refreshAll();
      showToast('月度总预算已更新', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新失败', 'error');
    }
  }

  return (
    <section className="space-y-5 lg:space-y-6 view-enter">
      <TicketDeckCard />

      {/* Sticky Period & Flow Control Bar */}
      <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] desk:top-3 z-20 glass-card rounded-[18px] p-2.5 sm:px-3.5 sm:py-2.5 flex flex-col desk:flex-row desk:items-center desk:justify-between gap-2.5">
        <div ref={calAnchorRef} className="flex items-center justify-between desk:justify-start gap-2 relative">
          <button
            type="button"
            onClick={() => stepPeriod(-1)}
            className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub shrink-0"
            title="上一周期"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setCalOpen((o) => !o)}
            className="px-3 py-1 rounded-[10px] hover:bg-[var(--hover-bg)] font-serif-display text-[20px] sm:text-[24px] font-semibold text-main tabular-nums transition whitespace-nowrap"
          >
            {periodLabel}
          </button>

          <button
            type="button"
            onClick={() => stepPeriod(1)}
            className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub shrink-0"
            title="下一周期"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <CalendarPopover open={calOpen} onClose={() => setCalOpen(false)} anchorRef={calAnchorRef} />
        </div>

        <div className="grid grid-cols-2 desk:flex items-center gap-2">
          <div className="segmented-track grid grid-cols-3 text-xs font-medium">
            {(['week', 'month', 'year'] as PeriodMode[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() =>
                  setPeriod({
                    periodMode: g,
                    selectedDay: g === 'week' ? selectedDay || new Date().getDate() : null,
                  })
                }
                className={`segmented-pill px-3 py-1.5 ${periodMode === g ? 'active' : ''}`}
              >
                {g === 'week' ? '周' : g === 'month' ? '月' : '年'}
              </button>
            ))}
          </div>

          <div className="segmented-track grid grid-cols-2 text-xs font-medium">
            <button
              type="button"
              onClick={() => setFlowFocus('expense')}
              className={`segmented-pill px-4 py-1.5 ${flowFocus === 'expense' ? 'active-solid' : ''}`}
            >
              支出
            </button>
            <button
              type="button"
              onClick={() => setFlowFocus('income')}
              className={`segmented-pill px-4 py-1.5 ${flowFocus === 'income' ? 'active-solid' : ''}`}
            >
              收入
            </button>
          </div>
        </div>
      </div>

      <DashboardKpiCard
        flowFocus={flowFocus}
        periodMode={periodMode}
        focusTotalCents={focusTotalCents}
        totalIncomeCents={totalIncomeCents}
        totalExpenseCents={totalExpenseCents}
        netBalanceCents={netBalanceCents}
        dailyAvgCents={dailyAvgCents}
        daysDivisor={daysDivisor}
        prevComparison={prevComparison}
        focusCount={focusTxs.length}
        budgetPct={budgetPct}
        budgetLeft={budgetLeft}
        monthExpenseForBudget={monthExpenseForBudget}
        dailyAllowanceCents={dailyAllowanceCents}
        fmtDisp={fmtDisp}
        onToggleBudget={() => setExpandedRow(expandedRow === 'budget' ? null : 'budget')}
      />

      <DashboardOverviewGrid
        expandedRow={expandedRow}
        setExpandedRow={setExpandedRow}
        budgetPct={budgetPct}
        budgetLeft={budgetLeft}
        monthlyBudgetCents={monthlyBudgetCents}
        monthExpenseForBudget={monthExpenseForBudget}
        budgetEditing={budgetEditing}
        setBudgetEditing={setBudgetEditing}
        budgetInput={budgetInput}
        setBudgetInput={setBudgetInput}
        onSaveBudget={() => void handleSaveBudget()}
        healthAlerts={healthAlerts}
        totalNetWorthDisplayCents={totalNetWorthDisplayCents}
        accountsCount={accounts.length}
        openLoansCount={openLoans.length}
        pendingLendCents={pendingLendCents}
        subscriptionsCount={subscriptions.length}
        subsMonthlyCents={subsMonthlyCents}
        activePlansCount={activePlans.length}
        activePlansSum={activePlansSum}
        displayCurrency={displayCurrency}
        privacyMask={privacyMask}
        fmtDisp={fmtDisp}
        setCurrentView={setCurrentView}
        openHealthCategory={openHealthCategory}
      />

      <DashboardRhythmSection
        periodMode={periodMode}
        flowFocus={flowFocus}
        year={year}
        month={month}
        weekRange={weekRange}
        focusTxs={focusTxs}
        catMap={catMap}
        displayCurrency={displayCurrency}
        convertCnyToDisplay={convertCnyToDisplay}
        privacyMask={privacyMask}
        theme={settings?.theme}
        fmtDisp={fmtDisp}
      />

      <div className="space-y-6">
        <DashboardCategorySection
          periodLabel={periodLabel}
          flowFocus={flowFocus}
          focusTxs={focusTxs}
          catMap={catMap}
          accMap={accMap}
          privacyMask={privacyMask}
          theme={settings?.theme}
          fmtDisp={fmtDisp}
          openTicketDetail={openTicketDetail}
        />

        <div className="w-full border-t border-hairline pt-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-display text-xl font-semibold text-main">最近录入</h2>
            <button
              type="button"
              onClick={() => setCurrentView('transactions')}
              className="text-xs text-accent font-medium hover:underline flex items-center gap-1"
            >
              <span>查看全部</span>
              <ReceiptText className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTxs.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-11 h-11 rounded-[12px] bg-accent-soft text-accent font-serif-display text-lg font-semibold flex items-center justify-center mx-auto">
                录
              </div>
              <div className="text-sm font-semibold text-main">还没有最近录入</div>
              <p className="text-xs text-dim">MCP 助手或你自己新记的账会出现在这里。</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentTxs.map((tx) => (
                <BillTicketStub
                  key={tx.id}
                  tx={tx}
                  category={tx.categoryId ? catMap.get(tx.categoryId) : undefined}
                  account={accMap.get(tx.accountId)}
                  toAccount={tx.toAccountId ? accMap.get(tx.toAccountId) : undefined}
                  masked={privacyMask}
                  compact
                  onClick={() => openTicketDetail({ kind: 'tx', id: tx.id })}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
