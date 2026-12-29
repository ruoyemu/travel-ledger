import {
  CalendarDays,
  ChevronRight,
  Clock,
  CopyCheck,
  Flame,
  Handshake,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { CurrencyCode, HealthAlert } from '../../../../shared/types';
import type { HealthCategory, ViewName } from '../../context/AppContext';
import { fmtCents } from '../../utils/format';

export function DashboardOverviewGrid({
  healthExpanded,
  onToggleHealth,
  healthAlerts,
  totalNetWorthDisplayCents,
  accountsCount,
  openLoansCount,
  pendingLendCents,
  subscriptionsCount,
  subsMonthlyCents,
  activePlansCount,
  activePlansSum,
  displayCurrency,
  privacyMask,
  setCurrentView,
  openHealthCategory,
}: {
  healthExpanded: boolean;
  onToggleHealth: () => void;
  healthAlerts: HealthAlert[];
  totalNetWorthDisplayCents: number;
  accountsCount: number;
  openLoansCount: number;
  pendingLendCents: number;
  subscriptionsCount: number;
  subsMonthlyCents: number;
  activePlansCount: number;
  activePlansSum: number;
  displayCurrency: CurrencyCode;
  privacyMask: boolean;
  setCurrentView: (v: ViewName) => void;
  openHealthCategory: (cat: HealthCategory) => void;
}) {
  return (
    <div className="glass-card rounded-[18px] overflow-hidden grid grid-cols-2 border-hairline">
      {/* Full-Width Top Row: 账本体检 */}
      <div className="col-span-2 border-b border-hairline">
        <button
          type="button"
          onClick={onToggleHealth}
          className="w-full min-h-[64px] px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2.5 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
        >
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] text-dim leading-none">账本体检</div>
              <div className="text-xs sm:text-sm font-bold text-main mt-1 truncate">
                {healthAlerts.length === 0 ? '暂无待核对' : `${healthAlerts.length} 项待核对`}
              </div>
              <div className="text-[11px] text-dim mt-0.5 truncate">
                {healthAlerts.length === 0 ? '目前没有异常项目' : healthAlerts[0].title}
              </div>
            </div>
          </div>
          <ChevronRight
            className={`w-4 h-4 text-dim shrink-0 transition-transform ${healthExpanded ? 'rotate-90' : ''}`}
          />
        </button>
        {healthExpanded && (
          <div className="px-3.5 sm:px-4 pb-3.5 pt-2 space-y-2 bg-[var(--surface-subtle)]/50 border-t border-hairline">
            {healthAlerts.length === 0 ? (
              <div className="text-xs text-income">当前账本状态良好，未发现重复或异常风险</div>
            ) : (
              healthAlerts.map((a) => (
                <div
                  key={a.id}
                  onClick={() => setCurrentView(a.targetView)}
                  className="cursor-pointer flex items-start gap-2 text-xs py-1 hover:text-accent"
                >
                  {a.kind === 'duplicate' ? (
                    <CopyCheck className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                  ) : a.kind === 'large_expense' ? (
                    <Flame className="w-3.5 h-3.5 text-expense shrink-0 mt-0.5" />
                  ) : (
                    <CalendarDays className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-medium text-main truncate">{a.title}</div>
                    <div className="text-[11px] text-dim truncate">{a.detail}</div>
                  </div>
                </div>
              ))
            )}
            <button
              type="button"
              onClick={() => setCurrentView('data-center')}
              className="text-xs text-accent font-medium hover:underline"
            >
              前往档案室 →
            </button>
          </div>
        )}
      </div>

      {/* Symmetrical 2x2 Row: 资金追踪 | 借贷往来 */}
      <button
        type="button"
        onClick={() => setCurrentView('accounts')}
        className="w-full min-h-[68px] px-3 sm:px-4 py-3 border-r border-b border-hairline flex items-center justify-between gap-2 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
      >
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </span>
          <div className="min-w-0">
            <div className="text-[11px] text-dim leading-none">资金追踪</div>
            <div className="text-xs sm:text-sm font-bold text-main mt-1 tabular-nums truncate">
              {fmtCents(totalNetWorthDisplayCents, displayCurrency, { masked: privacyMask })}
            </div>
            <div className="text-[11px] text-dim mt-0.5 truncate">{accountsCount} 个正资产账户</div>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-dim shrink-0" />
      </button>

      <button
        type="button"
        onClick={() => openHealthCategory('loan')}
        className="w-full min-h-[68px] px-3 sm:px-4 py-3 border-b border-hairline flex items-center justify-between gap-2 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
      >
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Handshake className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </span>
          <div className="min-w-0">
            <div className="text-[11px] text-dim leading-none">借贷往来</div>
            <div className="text-xs sm:text-sm font-bold text-main mt-1 tabular-nums truncate">
              {openLoansCount === 0 ? '全部已结清' : `${openLoansCount} 笔未结`}
            </div>
            <div className="text-[11px] text-dim mt-0.5 tabular-nums truncate">
              {openLoansCount === 0
                ? '查看借款人明细'
                : `待收 ${fmtCents(pendingLendCents, displayCurrency, { masked: privacyMask })}`}
            </div>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-dim shrink-0" />
      </button>

      {/* Symmetrical 2x2 Row: 订阅续费 | 待办计划 */}
      <button
        type="button"
        onClick={() => openHealthCategory('sub')}
        className="w-full min-h-[68px] px-3 sm:px-4 py-3 border-r border-hairline flex items-center justify-between gap-2 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
      >
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </span>
          <div className="min-w-0">
            <div className="text-[11px] text-dim leading-none">订阅续费</div>
            <div className="text-xs sm:text-sm font-bold text-main mt-1 tabular-nums truncate">
              {subscriptionsCount === 0 ? '暂无订阅' : `${subscriptionsCount} 项订阅`}
            </div>
            <div className="text-[11px] text-dim mt-0.5 truncate">
              {subscriptionsCount === 0
                ? '续费前自动提醒'
                : `月均 ${fmtCents(subsMonthlyCents, displayCurrency, { masked: privacyMask })}`}
            </div>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-dim shrink-0" />
      </button>

      <button
        type="button"
        onClick={() => openHealthCategory('plan')}
        className="w-full min-h-[68px] px-3 sm:px-4 py-3 flex items-center justify-between gap-2 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
      >
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </span>
          <div className="min-w-0">
            <div className="text-[11px] text-dim leading-none">待办计划</div>
            <div className="text-xs sm:text-sm font-bold text-main mt-1 tabular-nums truncate">
              {activePlansCount === 0 ? '暂无计划' : `${activePlansCount} 项待办`}
            </div>
            <div className="text-[11px] text-dim mt-0.5 truncate">
              {activePlansCount === 0
                ? '预售尾款与提醒'
                : `合计 ${fmtCents(activePlansSum, displayCurrency, { masked: privacyMask })}`}
            </div>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-dim shrink-0" />
      </button>
    </div>
  );
}
