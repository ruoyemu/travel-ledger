import type { CurrencyCode } from '../../../shared/types';
import { HEALTH_ENTRY_COLORS } from '../components/TearableHealthTicket';
import { fmtCents } from '../utils/format';

export function HealthSummaryStrip({
  kindFilter,
  pendingPlansCount,
  plannedTotal,
  subscriptionsCount,
  subsMonthlyTotal,
  openLoansCount,
  lendTotal,
  borrowTotal,
  displayCurrency,
  privacyMask,
  onSelectKind,
}: {
  kindFilter: 'all' | 'plan' | 'sub' | 'loan';
  pendingPlansCount: number;
  plannedTotal: number;
  subscriptionsCount: number;
  subsMonthlyTotal: number;
  openLoansCount: number;
  lendTotal: number;
  borrowTotal: number;
  displayCurrency: CurrencyCode;
  privacyMask: boolean;
  onSelectKind: (kind: 'plan' | 'sub' | 'loan') => void;
}) {
  return (
    <div className="glass-card rounded-[20px] overflow-hidden grid grid-cols-3 divide-x divide-hairline">
      <button
        type="button"
        onClick={() => onSelectKind('plan')}
        className={`min-w-0 text-left px-3 py-3.5 sm:px-6 sm:py-5 transition relative cursor-pointer ${
          kindFilter === 'plan' ? 'bg-[#d97706]/10' : 'hover:bg-[var(--hover-bg)]'
        }`}
      >
        {kindFilter === 'plan' && (
          <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: HEALTH_ENTRY_COLORS.plan }} />
        )}
        {kindFilter === 'plan' && (
          <span
            className="absolute top-2 right-2 text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-white leading-none whitespace-nowrap"
            style={{ background: HEALTH_ENTRY_COLORS.plan }}
          >
            已筛
          </span>
        )}
        <div className="text-[11px] sm:text-xs font-medium text-sub flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: HEALTH_ENTRY_COLORS.plan }} />
          <span className="whitespace-nowrap truncate">待办计划</span>
        </div>
        <div className="flex items-baseline gap-1 mt-1.5">
          <span className="text-2xl sm:text-[30px] font-bold tabular-nums text-main leading-none">{pendingPlansCount}</span>
          <span className="text-xs sm:text-sm font-medium text-sub">项</span>
        </div>
        <div className="text-[11px] sm:text-xs font-semibold tabular-nums text-sub mt-1.5 truncate">
          预计 {fmtCents(plannedTotal, displayCurrency, { masked: privacyMask })}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelectKind('sub')}
        className={`min-w-0 text-left px-3 py-3.5 sm:px-6 sm:py-5 transition relative cursor-pointer ${
          kindFilter === 'sub' ? 'bg-[#6366f1]/10' : 'hover:bg-[var(--hover-bg)]'
        }`}
      >
        {kindFilter === 'sub' && (
          <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: HEALTH_ENTRY_COLORS.sub }} />
        )}
        {kindFilter === 'sub' && (
          <span
            className="absolute top-2 right-2 text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-white leading-none whitespace-nowrap"
            style={{ background: HEALTH_ENTRY_COLORS.sub }}
          >
            已筛
          </span>
        )}
        <div className="text-[11px] sm:text-xs font-medium text-sub flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: HEALTH_ENTRY_COLORS.sub }} />
          <span className="whitespace-nowrap truncate">周期订阅</span>
        </div>
        <div className="flex items-baseline gap-1 mt-1.5">
          <span className="text-2xl sm:text-[30px] font-bold tabular-nums text-main leading-none">{subscriptionsCount}</span>
          <span className="text-xs sm:text-sm font-medium text-sub">项</span>
        </div>
        <div className="text-[11px] sm:text-xs font-semibold tabular-nums text-sub mt-1.5 truncate">
          月均 {fmtCents(subsMonthlyTotal, displayCurrency, { masked: privacyMask })}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelectKind('loan')}
        className={`min-w-0 text-left px-3 py-3.5 sm:px-6 sm:py-5 transition relative cursor-pointer ${
          kindFilter === 'loan' ? 'bg-[#059669]/12' : 'bg-expense-soft/65 hover:bg-expense-soft'
        }`}
      >
        {kindFilter === 'loan' && (
          <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: HEALTH_ENTRY_COLORS.lend }} />
        )}
        {kindFilter === 'loan' && (
          <span
            className="absolute top-2 right-2 text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-white leading-none whitespace-nowrap"
            style={{ background: HEALTH_ENTRY_COLORS.lend }}
          >
            已筛
          </span>
        )}
        <div className="text-[11px] sm:text-xs font-medium text-sub flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: HEALTH_ENTRY_COLORS.lend }} />
          <span className="whitespace-nowrap truncate">未结借贷</span>
        </div>
        <div className="flex items-baseline gap-1 mt-1.5">
          <span className="text-2xl sm:text-[30px] font-bold tabular-nums text-main leading-none">{openLoansCount}</span>
          <span className="text-xs sm:text-sm font-medium text-sub">笔</span>
        </div>
        <div className="text-[11px] sm:text-xs font-semibold tabular-nums mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-income">收 {fmtCents(lendTotal, displayCurrency, { masked: privacyMask })}</span>
          <span className="text-expense">还 {fmtCents(borrowTotal, displayCurrency, { masked: privacyMask })}</span>
        </div>
      </button>
    </div>
  );
}
