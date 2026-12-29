import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ReceiptText } from 'lucide-react';
import { CURRENCY_SYMBOLS } from '../../../shared/types';
import { BillTicketStub } from '../components/BillTicketStub';
import { TicketDeckCard } from '../components/TicketDeckCard';
import { useApp } from '../context/AppContext';
import { convertCents, fmtCents, getWeekRange, subscriptionMonthlyCents } from '../utils/format';
import { DashboardKpiCard } from './dashboard/DashboardKpiCard';
import { DashboardOverviewGrid } from './dashboard/DashboardOverviewGrid';

const loadRhythmSection = () =>
  import('./dashboard/DashboardRhythmSection').then((m) => ({ default: m.DashboardRhythmSection }));
const loadCategorySection = () =>
  import('./dashboard/DashboardCategorySection').then((m) => ({ default: m.DashboardCategorySection }));

const DashboardRhythmSection = lazy(loadRhythmSection);
const DashboardCategorySection = lazy(loadCategorySection);

function DashboardSectionSkeleton({ heightClass }: { heightClass: string }) {
  return (
    <div className={`glass-card rounded-[20px] p-5 sm:p-6 ${heightClass} flex flex-col justify-between`}>
      <div className="h-4 w-32 rounded-full bg-subtle" />
      <div className="flex-1 my-4 rounded-[14px] bg-subtle/70" />
      <div className="h-3 w-48 rounded-full bg-subtle" />
    </div>
  );
}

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
    fxRates,
    displayCurrency,
    convertToDisplay,
    convertCnyToDisplay,
    privacyMask,
    setCurrentView,
    openHealthCategory,
    openTicketDetail,
    refreshAll,
    showToast,
  } = useApp();

  const [kpiFlow, setKpiFlow] = useState<FlowFocus>('expense');
  const [budgetExpanded, setBudgetExpanded] = useState(false);
  const [healthExpanded, setHealthExpanded] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  // Defer loading below-the-fold Chart.js sections until after initial paint settles
  useEffect(() => {
    let timer = 0;
    const raf = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        void loadRhythmSection();
        void loadCategorySection();
      }, 280);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const curDay = now.getDate();
  const curMonthPrefix = `${curYear}-${String(curMonth).padStart(2, '0')}`;
  const curMonthLabel = `${curYear}年${curMonth}月`;
  const shortMonthLabel = `${curMonth}月`;
  const monthlyBudgetCents = settings?.monthlyBudgetCents || 800000;

  const curWeekRange = useMemo(() => getWeekRange(curYear, curMonth, curDay), [curYear, curMonth, curDay]);

  const monthTxs = useMemo(
    () => transactions.filter((t) => t.date.startsWith(curMonthPrefix)),
    [transactions, curMonthPrefix]
  );

  const weekTxs = useMemo(
    () => transactions.filter((t) => t.date >= curWeekRange.startIso && t.date <= curWeekRange.endIso),
    [transactions, curWeekRange]
  );

  const monthExpenseTxs = useMemo(() => monthTxs.filter((t) => t.type === 'expense'), [monthTxs]);
  const monthIncomeTxs = useMemo(() => monthTxs.filter((t) => t.type === 'income'), [monthTxs]);
  const focusMonthTxs = kpiFlow === 'expense' ? monthExpenseTxs : monthIncomeTxs;

  const totalExpenseCents = useMemo(() => monthExpenseTxs.reduce((s, t) => s + t.baseAmountCents, 0), [monthExpenseTxs]);
  const totalIncomeCents = useMemo(() => monthIncomeTxs.reduce((s, t) => s + t.baseAmountCents, 0), [monthIncomeTxs]);
  const netBalanceCents = totalIncomeCents - totalExpenseCents;
  const focusTotalCents = kpiFlow === 'expense' ? totalExpenseCents : totalIncomeCents;

  const daysDivisor = Math.max(1, curDay);
  const dailyAvgCents = Math.round(focusTotalCents / daysDivisor);

  const prevComparison = useMemo(() => {
    const prevM = new Date(curYear, curMonth - 2, 1);
    const daysInPrevMonth = new Date(curYear, curMonth - 1, 0).getDate();
    const prevDayEnd = Math.min(daysDivisor, daysInPrevMonth);
    const prevPrefix = `${prevM.getFullYear()}-${String(prevM.getMonth() + 1).padStart(2, '0')}-`;
    const label = `${prevM.getMonth() + 1}月1日–${prevM.getMonth() + 1}月${prevDayEnd}日`;
    const prevSum = transactions
      .filter((t) => t.type === kpiFlow && t.date.startsWith(prevPrefix) && Number(t.date.slice(8, 10)) <= prevDayEnd)
      .reduce((s, t) => s + t.baseAmountCents, 0);

    const delta = focusTotalCents - prevSum;
    let headline = '— 持平';
    if (prevSum === 0 && focusTotalCents > 0) headline = '新增记录';
    else if (prevSum > 0 && delta !== 0) {
      const pct = Math.round((Math.abs(delta) / prevSum) * 100);
      headline = delta > 0 ? `↑ ${pct}%` : `↓ ${pct}%`;
    }
    return { delta, headline, label };
  }, [transactions, curYear, curMonth, daysDivisor, kpiFlow, focusTotalCents]);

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

  const budgetPct = Math.min(100, monthlyBudgetCents > 0 ? Math.round((totalExpenseCents / monthlyBudgetCents) * 100) : 0);
  const budgetLeft = monthlyBudgetCents - totalExpenseCents;
  const remainingDaysInMonth = Math.max(1, new Date(curYear, curMonth, 0).getDate() - curDay + 1);
  const dailyAllowanceCents = Math.max(0, Math.round(budgetLeft / remainingDaysInMonth));

  const recentTxs = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 8),
    [transactions]
  );

  async function handleSaveBudget() {
    const val = Number.parseFloat(budgetInput);
    const inputCents = Math.round(val * 100);
    const nextCnyCents = convertCents(inputCents, displayCurrency, 'CNY', fxRates.rates);
    if (!Number.isFinite(val) || val <= 0 || nextCnyCents < 10000) {
      showToast('请输入折合不小于 ¥100 的月度预算', 'error');
      return;
    }
    if (isDemoMode) {
      setSettings((prev) => (prev ? { ...prev, monthlyBudgetCents: nextCnyCents } : prev));
      setBudgetExpanded(false);
      showToast('月度总预算已更新', 'success');
      return;
    }
    try {
      const { api } = await import('../api/client');
      await api.updateSettings({ monthlyBudgetCents: nextCnyCents });
      setBudgetExpanded(false);
      await refreshAll();
      showToast('月度总预算已更新', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新失败', 'error');
    }
  }

  return (
    <section className="space-y-5 lg:space-y-6 view-enter">
      <TicketDeckCard />

      <DashboardKpiCard
        monthLabel={shortMonthLabel}
        kpiFlow={kpiFlow}
        onSelectKpiFlow={setKpiFlow}
        totalExpenseCents={totalExpenseCents}
        totalIncomeCents={totalIncomeCents}
        netBalanceCents={netBalanceCents}
        expenseCount={monthExpenseTxs.length}
        incomeCount={monthIncomeTxs.length}
        dailyAvgCents={dailyAvgCents}
        daysDivisor={daysDivisor}
        prevComparison={prevComparison}
        focusCount={focusMonthTxs.length}
        budgetPct={budgetPct}
        budgetLeft={budgetLeft}
        monthExpenseForBudget={totalExpenseCents}
        monthlyBudgetCents={monthlyBudgetCents}
        dailyAllowanceCents={dailyAllowanceCents}
        budgetExpanded={budgetExpanded}
        budgetInput={budgetInput}
        setBudgetInput={setBudgetInput}
        onSaveBudget={() => void handleSaveBudget()}
        displayCurrency={displayCurrency}
        currencySymbol={CURRENCY_SYMBOLS[displayCurrency]}
        fmtDisp={fmtDisp}
        onToggleBudget={() => {
          const dispCents = convertCnyToDisplay(monthlyBudgetCents);
          const zeroDec = displayCurrency === 'JPY' || displayCurrency === 'KRW';
          setBudgetInput(zeroDec ? String(Math.round(dispCents / 100)) : (dispCents / 100).toFixed(2).replace(/\.00$/, ''));
          setBudgetExpanded((v) => !v);
        }}
      />

      <DashboardOverviewGrid
        healthExpanded={healthExpanded}
        onToggleHealth={() => setHealthExpanded((v) => !v)}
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
        setCurrentView={setCurrentView}
        openHealthCategory={openHealthCategory}
      />

      <Suspense fallback={<DashboardSectionSkeleton heightClass="min-h-[248px]" />}>
        <DashboardRhythmSection
          weekRange={curWeekRange}
          weekTxs={weekTxs}
          catMap={catMap}
          displayCurrency={displayCurrency}
          convertCnyToDisplay={convertCnyToDisplay}
          privacyMask={privacyMask}
          theme={settings?.theme}
          fmtDisp={fmtDisp}
        />
      </Suspense>

      <div className="space-y-6">
        <Suspense fallback={<DashboardSectionSkeleton heightClass="min-h-[320px]" />}>
          <DashboardCategorySection
            periodLabel={curMonthLabel}
            monthTxs={monthTxs}
            catMap={catMap}
            accMap={accMap}
            privacyMask={privacyMask}
            theme={settings?.theme}
            fmtDisp={fmtDisp}
            openTicketDetail={openTicketDetail}
          />
        </Suspense>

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
