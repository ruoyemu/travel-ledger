import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { CurrencyCode } from '../../../../shared/types';

export function DashboardKpiCard({
  monthLabel,
  kpiFlow,
  onSelectKpiFlow,
  totalExpenseCents,
  totalIncomeCents,
  netBalanceCents,
  expenseCount,
  incomeCount,
  dailyAvgCents,
  daysDivisor,
  prevComparison,
  focusCount,
  budgetPct,
  budgetLeft,
  monthExpenseForBudget,
  monthlyBudgetCents,
  dailyAllowanceCents,
  budgetExpanded,
  budgetInput,
  setBudgetInput,
  onSaveBudget,
  displayCurrency,
  currencySymbol,
  fmtDisp,
  onToggleBudget,
}: {
  monthLabel: string;
  kpiFlow: 'expense' | 'income';
  onSelectKpiFlow: (next: 'expense' | 'income') => void;
  totalExpenseCents: number;
  totalIncomeCents: number;
  netBalanceCents: number;
  expenseCount: number;
  incomeCount: number;
  dailyAvgCents: number;
  daysDivisor: number;
  prevComparison: { headline: string; label: string };
  focusCount: number;
  budgetPct: number;
  budgetLeft: number;
  monthExpenseForBudget: number;
  monthlyBudgetCents: number;
  dailyAllowanceCents: number;
  budgetExpanded: boolean;
  budgetInput: string;
  setBudgetInput: (v: string) => void;
  onSaveBudget: () => void;
  displayCurrency: CurrencyCode;
  currencySymbol: string;
  fmtDisp: (cnyCents: number) => string;
  onToggleBudget: () => void;
}) {
  const expenseActive = kpiFlow === 'expense';
  const incomeActive = kpiFlow === 'income';
  const suppressClickRef = useRef(false);
  const swipeRef = useRef<{ active: boolean; pointerId: number; startX: number; startY: number; switched: boolean }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    switched: false,
  });

  const handleKpiSwipeDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    swipeRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      switched: false,
    };
  };

  const handleKpiSwipeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = swipeRef.current;
    if (!st.active || st.pointerId !== e.pointerId || st.switched) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.abs(dy) > Math.abs(dx) * 1.15) {
      st.active = false;
      return;
    }
    if (Math.abs(dx) >= 24) {
      st.switched = true;
      suppressClickRef.current = true;
      onSelectKpiFlow(dx > 0 ? 'income' : 'expense');
    }
  };

  const handleKpiSwipeEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeRef.current.pointerId === e.pointerId) {
      const hadSwitched = swipeRef.current.switched;
      swipeRef.current.active = false;
      swipeRef.current.pointerId = -1;
      swipeRef.current.switched = false;
      if (hadSwitched) {
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 120);
      }
    }
  };

  return (
    <div className="glass-card rounded-[20px] overflow-hidden spring-enter">
      {/* Top Row: 本月支出 & 本月收入 split 50/50 at the exact same size scale as 日均 below (supports left/right swipe) */}
      <div
        onPointerDown={handleKpiSwipeDown}
        onPointerMove={handleKpiSwipeMove}
        onPointerUp={handleKpiSwipeEnd}
        onPointerCancel={handleKpiSwipeEnd}
        className="grid grid-cols-2 divide-x divide-hairline touch-pan-y select-none"
      >
        <button
          type="button"
          onClick={() => {
            if (suppressClickRef.current) return;
            onSelectKpiFlow('expense');
          }}
          className={`relative text-left px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between transition cursor-pointer ${
            expenseActive ? 'bg-accent text-[var(--on-accent)]' : 'hover:bg-[var(--hover-bg)] text-main'
          }`}
        >
          <div
            className={`text-[11px] sm:text-xs font-medium flex items-center justify-between gap-1 ${
              expenseActive ? 'opacity-85' : 'text-sub'
            }`}
          >
            <span className="truncate">本月支出</span>
            <span className="tabular-nums opacity-80 shrink-0">{monthLabel}</span>
          </div>
          <div
            className={`text-base sm:text-2xl font-bold tabular-nums mt-1.5 truncate ${
              expenseActive ? 'text-[var(--on-accent)]' : 'text-expense'
            }`}
          >
            {fmtDisp(totalExpenseCents)}
          </div>
          <div
            className={`text-[11px] mt-1.5 leading-snug truncate tabular-nums ${
              expenseActive ? 'opacity-80' : 'text-dim'
            }`}
          >
            结余 {fmtDisp(netBalanceCents)} · {expenseCount} 笔
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            if (suppressClickRef.current) return;
            onSelectKpiFlow('income');
          }}
          className={`relative text-left px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between transition cursor-pointer ${
            incomeActive ? 'bg-[var(--income)] text-[var(--on-income)]' : 'hover:bg-[var(--hover-bg)] text-main'
          }`}
        >
          <div
            className={`text-[11px] sm:text-xs font-medium flex items-center justify-between gap-1 ${
              incomeActive ? 'opacity-85' : 'text-sub'
            }`}
          >
            <span className="truncate">本月收入</span>
            <span className="tabular-nums opacity-80 shrink-0">{monthLabel}</span>
          </div>
          <div
            className={`text-base sm:text-2xl font-bold tabular-nums mt-1.5 truncate ${
              incomeActive ? 'text-[var(--on-income)]' : 'text-income'
            }`}
          >
            {fmtDisp(totalIncomeCents)}
          </div>
          <div
            className={`text-[11px] mt-1.5 leading-snug truncate tabular-nums ${
              incomeActive ? 'opacity-80' : 'text-dim'
            }`}
          >
            本月入账 · {incomeCount} 笔
          </div>
        </button>
      </div>

      {/* Second Row: 日均 | 较上月同期 | 记录笔数 */}
      <div className="grid grid-cols-3 divide-x divide-hairline border-t border-hairline">
        <div className="px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between">
          <div className="text-[11px] sm:text-xs font-medium text-sub">
            {expenseActive ? '日均支出' : '日均收入'}
          </div>
          <div className="text-base sm:text-2xl font-bold tabular-nums text-main mt-1.5 truncate">
            {fmtDisp(dailyAvgCents)}
          </div>
          <div className="text-[11px] text-dim mt-1.5 leading-snug">按 {daysDivisor} 个自然日</div>
        </div>

        <div className="px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between">
          <div className="text-[11px] sm:text-xs font-medium text-sub">较上月同期</div>
          <div className="font-serif-display text-base sm:text-2xl font-semibold text-main mt-1.5 truncate">
            {prevComparison.headline}
          </div>
          <div className="text-[11px] text-dim mt-1.5 leading-snug truncate">{prevComparison.label}</div>
        </div>

        <div className="px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between">
          <div className="text-[11px] sm:text-xs font-medium text-sub">记录笔数</div>
          <div className="font-serif-display text-base sm:text-2xl font-semibold tabular-nums text-main mt-1.5">
            {focusCount}
          </div>
          <div className="text-[11px] text-dim mt-1.5 leading-snug">
            {expenseActive ? '本月支出账目' : '本月收入账目'}
          </div>
        </div>
      </div>

      {/* Monthly Budget Bar (Separated summary + clean hatched bar, zero overlap across all % and currencies) */}
      <button
        type="button"
        onClick={onToggleBudget}
        className="w-full text-left cursor-pointer border-t border-hairline px-4 py-3.5 sm:px-5 sm:py-4 bg-[rgba(var(--card-rgb),0.55)] hover:bg-[var(--hover-bg)] transition"
        title="点击调整本月预算"
      >
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-sub">
              本月已花{' '}
              <span className={`font-bold tabular-nums ${budgetPct >= 88 ? 'text-expense' : 'text-accent'}`}>
                {budgetPct}%
              </span>
            </div>
            <div className="text-sm sm:text-[15px] font-bold tabular-nums text-main mt-0.5 truncate">
              {fmtDisp(monthExpenseForBudget)}
            </div>
          </div>
          <div className="min-w-0 text-right">
            <div className={`text-[11px] font-medium truncate ${budgetLeft >= 0 ? 'text-sub' : 'text-expense'}`}>
              {budgetLeft >= 0 ? `预算还剩 · 日均可花 ${fmtDisp(dailyAllowanceCents)}` : '本月预算已超支'}
            </div>
            <div
              className={`text-sm sm:text-[15px] font-bold tabular-nums mt-0.5 truncate ${
                budgetLeft >= 0 ? 'text-main' : 'text-expense'
              }`}
            >
              {fmtDisp(Math.abs(budgetLeft))}
            </div>
          </div>
        </div>
        <div className="mt-2.5 h-2.5 rounded-full overflow-hidden border border-hairline budget-hatched-track">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
            style={{
              width: `${budgetPct > 0 ? Math.max(budgetPct, 3) : 0}%`,
              background:
                budgetPct >= 88
                  ? 'linear-gradient(90deg, var(--expense), #b83b3b)'
                  : 'linear-gradient(90deg, color-mix(in srgb, var(--accent) 82%, #fff), var(--accent))',
            }}
          />
        </div>
      </button>

      {budgetExpanded && (
        <div className="border-t border-hairline px-4 py-3 sm:px-5 bg-[var(--surface-subtle)]/55 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs text-sub tabular-nums">
            当前月度总预算（{displayCurrency}）：{fmtDisp(monthlyBudgetCents)}
          </span>
          <div className="flex items-center gap-2">
            <div className="relative flex items-center">
              <span className="absolute left-2.5 text-xs text-dim font-mono pointer-events-none">{currencySymbol}</span>
              <input
                type="number"
                step="100"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className="input-surface w-36 pl-7 pr-2.5 py-1.5 rounded-[9px] text-xs tabular-nums"
                placeholder="输入预算金额"
              />
            </div>
            <button
              type="button"
              onClick={onSaveBudget}
              className="px-3 py-1.5 rounded-[9px] btn-accent text-xs font-medium shrink-0 cursor-pointer"
            >
              保存预算
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
