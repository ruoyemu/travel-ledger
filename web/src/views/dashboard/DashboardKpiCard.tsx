import type { PeriodMode } from '../../context/AppContext';

export function DashboardKpiCard({
  flowFocus,
  periodMode,
  focusTotalCents,
  totalIncomeCents,
  totalExpenseCents,
  netBalanceCents,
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
  flowFocus: 'expense' | 'income';
  periodMode: PeriodMode;
  focusTotalCents: number;
  totalIncomeCents: number;
  totalExpenseCents: number;
  netBalanceCents: number;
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
  return (
    <div className="glass-card rounded-[20px] overflow-hidden spring-enter">
      <div className="grid grid-cols-1 desk:grid-cols-[1.45fr_1fr_1fr_1fr] divide-y desk:divide-y-0 desk:divide-x divide-hairline">
        <div className="bg-accent text-white px-5 py-4 sm:px-6 sm:py-5 flex flex-col justify-between min-h-[112px]">
          <div className="text-xs font-medium text-white/85">
            {flowFocus === 'expense' ? '本期支出' : '本期收入'}
          </div>
          <div className="text-[26px] sm:text-[30px] font-bold tabular-nums leading-tight mt-1">
            {fmtDisp(focusTotalCents)}
          </div>
          <div className="text-xs text-white/85 mt-2 tabular-nums">
            {flowFocus === 'expense'
              ? `收入 ${fmtDisp(totalIncomeCents)} · 结余 ${fmtDisp(netBalanceCents)}`
              : `支出 ${fmtDisp(totalExpenseCents)} · 结余 ${fmtDisp(netBalanceCents)}`}
          </div>
        </div>

        <div className="grid grid-cols-3 desk:contents divide-x divide-hairline">
          <div className="px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between">
            <div className="text-[11px] sm:text-xs font-medium text-sub">日均</div>
            <div className="text-base sm:text-2xl font-bold tabular-nums text-main mt-1.5 truncate">
              {fmtDisp(dailyAvgCents)}
            </div>
            <div className="text-[11px] text-dim mt-1.5 leading-snug">按 {daysDivisor} 个自然日</div>
          </div>

          <div className="px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between">
            <div className="text-[11px] sm:text-xs font-medium text-sub">
              {periodMode === 'week' ? '较上周同期' : periodMode === 'year' ? '较上年同期' : '较上月同期'}
            </div>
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
            <div className="text-[11px] text-dim mt-1.5 leading-snug">本期有效账目</div>
          </div>
        </div>
      </div>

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
          <span className="text-xs text-sub tabular-nums">
            当前月度总预算：{fmtDisp(monthlyBudgetCents)}
          </span>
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
