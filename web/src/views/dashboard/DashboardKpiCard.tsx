import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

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
  fmtDisp: (cnyCents: number) => string;
  onToggleBudget: () => void;
}) {
  const expenseActive = kpiFlow === 'expense';
  const incomeActive = kpiFlow === 'income';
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
      onSelectKpiFlow(dx > 0 ? 'income' : 'expense');
    }
  };

  const handleKpiSwipeEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeRef.current.pointerId === e.pointerId) {
      swipeRef.current.active = false;
      swipeRef.current.pointerId = -1;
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
          onClick={() => onSelectKpiFlow('expense')}
          className={`relative text-left px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between transition cursor-pointer ${
            expenseActive ? 'bg-accent text-white' : 'hover:bg-[var(--hover-bg)] text-main'
          }`}
        >
          <div
            className={`text-[11px] sm:text-xs font-medium flex items-center justify-between gap-1 ${
              expenseActive ? 'text-white/85' : 'text-sub'
            }`}
          >
            <span className="truncate">本月支出</span>
            <span className="tabular-nums opacity-80 shrink-0">{monthLabel}</span>
          </div>
          <div
            className={`text-base sm:text-2xl font-bold tabular-nums mt-1.5 truncate ${
              expenseActive ? 'text-white' : 'text-expense'
            }`}
          >
            {fmtDisp(totalExpenseCents)}
          </div>
          <div
            className={`text-[11px] mt-1.5 leading-snug truncate tabular-nums ${
              expenseActive ? 'text-white/80' : 'text-dim'
            }`}
          >
            结余 {fmtDisp(netBalanceCents)} · {expenseCount} 笔
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectKpiFlow('income')}
          className={`relative text-left px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between transition cursor-pointer ${
            incomeActive ? 'bg-[var(--income)] text-white' : 'hover:bg-[var(--hover-bg)] text-main'
          }`}
        >
          <div
            className={`text-[11px] sm:text-xs font-medium flex items-center justify-between gap-1 ${
              incomeActive ? 'text-white/85' : 'text-sub'
            }`}
          >
            <span className="truncate">本月收入</span>
            <span className="tabular-nums opacity-80 shrink-0">{monthLabel}</span>
          </div>
          <div
            className={`text-base sm:text-2xl font-bold tabular-nums mt-1.5 truncate ${
              incomeActive ? 'text-white' : 'text-income'
            }`}
          >
            {fmtDisp(totalIncomeCents)}
          </div>
          <div
            className={`text-[11px] mt-1.5 leading-snug truncate tabular-nums ${
              incomeActive ? 'text-white/80' : 'text-dim'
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

      {/* Monthly Budget Bar */}
      <div
        onClick={onToggleBudget}
        className="cursor-pointer border-t border-hairline px-4 py-3 sm:px-5 sm:py-3.5 bg-[rgba(var(--card-rgb),0.55)] hover:bg-[var(--hover-bg)] transition"
        title="点击调整本月预算"
      >
        <div className="relative h-12 rounded-[13px] overflow-hidden border border-hairline budget-hatched-track flex items-center">
          <div
            className="h-full transition-all duration-500 ease-out"
            style={{
              width: `${Math.max(budgetPct, 6)}%`,
              background:
                budgetPct >= 88
                  ? 'linear-gradient(90deg, #d45b47, #b83b3b)'
                  : 'linear-gradient(90deg, color-mix(in srgb, var(--accent) 88%, #fff), var(--accent))',
            }}
          />
          <div className="absolute inset-0 px-3.5 flex items-center justify-between gap-2 text-xs pointer-events-none">
            <div className="flex flex-col justify-center">
              <span className={`text-[10px] font-medium ${budgetPct >= 28 ? 'text-white/85' : 'text-sub'}`}>
                本月已花 {budgetPct}%
              </span>
              <span className={`font-bold tabular-nums leading-tight ${budgetPct >= 28 ? 'text-white' : 'text-main'}`}>
                {fmtDisp(monthExpenseForBudget)}
              </span>
            </div>
            <div className="text-right flex flex-col justify-center">
              <span className={`text-[10px] font-medium ${budgetPct >= 82 ? 'text-white/85' : 'text-sub'}`}>
                {budgetLeft >= 0 ? `预算还剩 · 每天可花 ${fmtDisp(dailyAllowanceCents)}` : '本月预算已超支'}
              </span>
              <span className={`font-bold tabular-nums leading-tight ${budgetPct >= 82 ? 'text-white' : 'text-main'}`}>
                {fmtDisp(Math.abs(budgetLeft))}
              </span>
            </div>
          </div>
        </div>
      </div>

      {budgetExpanded && (
        <div className="border-t border-hairline px-4 py-3 sm:px-5 bg-[var(--surface-subtle)]/55 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs text-sub tabular-nums">当前月度总预算：{fmtDisp(monthlyBudgetCents)}</span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="100"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              className="input-surface w-32 px-2.5 py-1.5 rounded-[9px] text-xs tabular-nums"
              placeholder="输入预算金额"
            />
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
