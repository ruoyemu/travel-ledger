import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, SquarePen } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { todayIso } from '../utils/format';
import {
  HaloWatermark,
  LaserBarcode,
  TicketPaperTexture,
  TicketSawtoothSeam,
} from './LaserTicketDecor';
import { buildTicketDetailModel, splitCents } from './ticketDetailModel';

/** Matte Blue-Archive-inspired vertical collectible ticket with semicircular side cutouts & sawtooth seam */
function CollectibleNotchedTicket({
  top,
  bottom,
  accentColor,
  notchRadius = 10,
  radius = 24,
  fill = 'rgb(var(--card-rgb))',
  stubFill,
  className = '',
  onClick,
}: {
  top: ReactNode;
  bottom: ReactNode;
  accentColor: string;
  notchRadius?: number;
  radius?: number;
  fill?: string;
  stubFill?: string;
  className?: string;
  onClick?: () => void;
}) {
  const r = notchRadius;
  const innerR = r - 0.5;
  const bottomFill = stubFill || `color-mix(in srgb, ${accentColor} 6%, ${fill})`;
  const topBg = `radial-gradient(circle ${r}px at 0 100%, transparent ${innerR}px, ${fill} ${r}px) bottom left / 51% 100% no-repeat, radial-gradient(circle ${r}px at 100% 100%, transparent ${innerR}px, ${fill} ${r}px) bottom right / 51% 100% no-repeat`;
  const bottomBg = `radial-gradient(circle ${r}px at 0 0, transparent ${innerR}px, ${bottomFill} ${r}px) top left / 51% 100% no-repeat, radial-gradient(circle ${r}px at 100% 0, transparent ${innerR}px, ${bottomFill} ${r}px) top right / 51% 100% no-repeat`;
  const seamStroke = `color-mix(in srgb, ${accentColor} 44%, var(--card-border))`;

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      style={{ '--ticket-accent': accentColor } as CSSProperties}
      className={`flex flex-col text-center ${className}`}
    >
      <div
        className="relative w-full overflow-hidden"
        style={{
          borderTopLeftRadius: `${radius}px`,
          borderTopRightRadius: `${radius}px`,
          background: topBg,
        }}
      >
        <TicketPaperTexture />
        <div className="relative z-10">{top}</div>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[1px] h-[2px] z-[2]"
          style={{ left: `${r + 1}px`, right: `${r + 1}px`, background: fill }}
        />
      </div>

      <div className="relative w-full h-0 z-20">
        <div
          className="pointer-events-none absolute -top-[3.5px] h-[7px]"
          style={{ left: `${r + 3}px`, right: `${r + 3}px` }}
        >
          <TicketSawtoothSeam
            orientation="horizontal"
            lineOnly
            strokeColor={seamStroke}
            className="w-full h-full"
          />
        </div>
      </div>

      <div
        className="relative w-full overflow-hidden"
        style={{
          borderBottomLeftRadius: `${radius}px`,
          borderBottomRightRadius: `${radius}px`,
          background: bottomBg,
        }}
      >
        <TicketPaperTexture />
        <div className="relative z-10">{bottom}</div>
      </div>
    </Wrapper>
  );
}

export function TicketDetailModal() {
  const {
    ticketDetail,
    openTicketDetail,
    closeTicketDetail,
    accounts,
    categories,
    transactions,
    plannedExpenses,
    subscriptions,
    loans,
    displayCurrency,
    convertToDisplay,
    privacyMask,
    openEntryModal,
    openPlanModal,
    openSubModal,
    openLoanModal,
    showToast,
  } = useApp();

  useModalBehavior(Boolean(ticketDetail), closeTicketDetail);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const today = todayIso();

  if (!ticketDetail) return null;

  const model = buildTicketDetailModel({
    ticketDetail,
    today,
    catMap,
    accMap,
    transactions,
    plannedExpenses,
    subscriptions,
    loans,
    displayCurrency,
    convertToDisplay,
    privacyMask,
    closeTicketDetail,
    openEntryModal,
    openPlanModal,
    openSubModal,
    openLoanModal,
    showToast,
  });
  if (!model) return null;

  const {
    accentColor,
    passCode,
    serialCode,
    badgeTag,
    heroIcon,
    heroTitle,
    heroDateLine,
    rawDateIso,
    amountCents,
    currency,
    amountPrefix,
    heroSubtitle,
    pillText,
    onEditAction,
    rows,
    relatedHeading,
    relatedCountLabel,
    relatedItems,
  } = model;

  const splitAmt = splitCents(amountCents, currency);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div
        onClick={closeTicketDetail}
        className="absolute inset-0 bg-black/55 backdrop-blur-sm transition-opacity"
      />

      <div
        className="relative w-full sm:max-w-[432px] h-[93dvh] sm:h-auto sm:max-h-[90vh] rounded-t-[30px] sm:rounded-[32px] overflow-hidden shadow-[0_24px_64px_rgba(15,12,8,0.42)] flex flex-col spring-enter"
        style={{
          background: `linear-gradient(180deg, color-mix(in srgb, ${accentColor} 64%, #1f1a17) 0%, color-mix(in srgb, ${accentColor} 50%, var(--bg-base)) 38%, color-mix(in srgb, ${accentColor} 28%, var(--bg-base)) 70%, color-mix(in srgb, ${accentColor} 11%, var(--bg-base)) 85%, var(--bg-base) 96%)`,
        }}
      >
        {/* Top Floating Glass Controls */}
        <div className="shrink-0 px-5 pt-4 pb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={closeTicketDetail}
            aria-label="返回"
            className="pressable w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 border border-white/30 backdrop-blur-md text-white flex items-center justify-center shadow-sm cursor-pointer"
          >
            <ArrowLeft className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={onEditAction}
            aria-label="编辑"
            className="pressable w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 border border-white/30 backdrop-blur-md text-white flex items-center justify-center shadow-sm cursor-pointer"
          >
            <SquarePen className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-5 pb-[calc(1.5rem+var(--safe-bottom))] sm:pb-6 pt-1 space-y-4">
          <div className="flex flex-col items-center">
            <div
              className="w-[272px] sm:w-[288px]"
              style={{ filter: 'drop-shadow(0 18px 32px rgba(24, 16, 10, 0.22))' }}
            >
              <CollectibleNotchedTicket
                accentColor={accentColor}
                notchRadius={10}
                radius={24}
                fill="rgb(var(--card-rgb))"
                top={
                  <div>
                    <div
                      className="relative px-4 py-2 flex items-center justify-between text-[9.5px] font-mono font-extrabold tracking-[0.16em] text-white overflow-hidden"
                      style={{
                        background: `linear-gradient(95deg, ${accentColor} 0%, color-mix(in srgb, ${accentColor} 76%, #ffffff) 100%)`,
                      }}
                    >
                      <div className="absolute inset-0 ba-stripe-bar opacity-45 pointer-events-none" />
                      <span className="relative z-10">✦ {passCode}</span>
                      <span className="relative z-10">{serialCode}</span>
                    </div>

                    <div className="relative px-6 pt-5 pb-5 flex flex-col items-center">
                      <HaloWatermark
                        color={accentColor}
                        className="absolute left-1/2 top-2 -translate-x-1/2 w-28 h-28 opacity-85"
                      />

                      <div className="relative z-10 w-[68px] h-[68px] rounded-[21px] bg-[rgba(var(--card-rgb),0.96)] ring-1 ring-[var(--hairline)] p-[5px] shadow-[0_8px_22px_rgba(0,0,0,0.14)]">
                        <div
                          className="w-full h-full rounded-[16px] flex items-center justify-center"
                          style={{ background: accentColor }}
                        >
                          {heroIcon}
                        </div>
                      </div>

                      <div className="relative z-10 mt-3 flex items-center justify-center gap-1.5 max-w-full min-w-0">
                        <span
                          className="inline-block -skew-x-12 px-2 py-0.5 text-[9.5px] font-extrabold text-white shrink-0 shadow-2xs"
                          style={{ background: accentColor }}
                        >
                          <span className="inline-block skew-x-12 tracking-wider">{badgeTag}</span>
                        </span>
                        <h2 className="text-[19px] font-extrabold text-main leading-snug min-w-0 break-words line-clamp-2">
                          {heroTitle}
                        </h2>
                      </div>

                      <div className="relative z-10 mt-1 text-xs font-medium text-dim tabular-nums">
                        {heroDateLine}
                      </div>
                    </div>
                  </div>
                }
                bottom={
                  <div className="px-5 pt-4 pb-4 flex flex-col items-center">
                    {privacyMask ? (
                      <div className="text-[30px] font-extrabold tracking-widest text-main leading-none">
                        ••••••
                      </div>
                    ) : (
                      <div className="flex items-baseline justify-center text-main tabular-nums max-w-full overflow-hidden">
                        <span
                          className={`${splitAmt.intPart.length > 7 ? 'text-base' : 'text-xl'} font-bold mr-0.5 shrink-0`}
                          style={{ color: accentColor }}
                        >
                          {amountPrefix}
                          {splitAmt.symbol}
                        </span>
                        <span
                          className={`${
                            splitAmt.intPart.length > 7
                              ? 'text-[26px]'
                              : splitAmt.intPart.length > 5
                                ? 'text-[31px]'
                                : 'text-[36px]'
                          } font-extrabold tracking-tight leading-none`}
                        >
                          {splitAmt.intPart}
                        </span>
                        <span
                          className={`${splitAmt.intPart.length > 7 ? 'text-base' : 'text-[22px]'} font-bold leading-none`}
                        >
                          {splitAmt.decPart}
                        </span>
                      </div>
                    )}
                    <div className="mt-1 text-xs font-medium text-dim">{heroSubtitle}</div>

                    <div className="mt-3.5 pt-2.5 w-full border-t border-hairline flex items-end justify-between gap-2">
                      <div className="text-left">
                        <div
                          className="text-[8px] font-mono font-bold tracking-[0.16em] uppercase"
                          style={{ color: `color-mix(in srgb, ${accentColor} 78%, var(--text-muted))` }}
                        >
                          TRAVEL LEDGER ARCHIVE
                        </div>
                        <LaserBarcode
                          style={{ color: `color-mix(in srgb, ${accentColor} 46%, var(--text-muted))` }}
                          className="w-20 h-3 mt-0.5 opacity-70"
                        />
                      </div>
                      <div
                        className="text-[9px] font-mono font-bold tracking-[0.12em] tabular-nums"
                        style={{ color: `color-mix(in srgb, ${accentColor} 76%, var(--text-muted))` }}
                      >
                        ✦ {rawDateIso}
                      </div>
                    </div>
                  </div>
                }
              />
            </div>

            <div className="mt-4 inline-flex items-center px-4 py-1.5 rounded-full bg-[rgba(var(--card-rgb),0.96)] shadow-[0_4px_14px_rgba(0,0,0,0.08)] text-xs font-semibold text-main">
              {pillText}
            </div>
          </div>

          <div className="rounded-[22px] bg-[rgba(var(--card-rgb),0.97)] shadow-[0_6px_20px_rgba(0,0,0,0.06)] px-5 py-1 divide-y divide-hairline">
            {rows.map((row) => (
              <div key={row.label} className="py-3.5 flex items-center justify-between gap-4 text-[13.5px]">
                <span className="text-dim font-medium shrink-0">{row.label}</span>
                <div className="font-semibold text-main text-right min-w-0">{row.value}</div>
              </div>
            ))}
          </div>

          {relatedItems.length > 0 && (
            <div className="pt-1">
              <div className="flex items-baseline justify-between gap-2 px-1">
                <h3 className="text-sm font-bold text-main truncate">{relatedHeading}</h3>
                <span className="text-xs font-medium text-sub tabular-nums shrink-0">
                  {relatedCountLabel}
                </span>
              </div>

              <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
                {relatedItems.map((item) => {
                  const miniFill = item.isCurrent
                    ? `color-mix(in srgb, ${accentColor} 12%, rgb(var(--card-rgb)))`
                    : 'rgb(var(--card-rgb))';
                  const miniStubFill = item.isCurrent
                    ? `color-mix(in srgb, ${accentColor} 18%, rgb(var(--card-rgb)))`
                    : `color-mix(in srgb, ${accentColor} 5%, rgb(var(--card-rgb)))`;
                  return (
                    <div
                      key={`${item.target.kind}_${item.target.id}`}
                      className="w-[122px] shrink-0"
                      style={{
                        filter: item.isCurrent
                          ? 'drop-shadow(0 6px 14px rgba(24, 16, 10, 0.12))'
                          : 'drop-shadow(0 3px 8px rgba(24, 16, 10, 0.06))',
                      }}
                    >
                      <CollectibleNotchedTicket
                        accentColor={accentColor}
                        notchRadius={6}
                        radius={14}
                        fill={miniFill}
                        stubFill={miniStubFill}
                        onClick={() => openTicketDetail(item.target)}
                        className="w-full cursor-pointer transition hover:-translate-y-0.5"
                        top={
                          <div>
                            <div
                              className="relative h-[5px] w-full overflow-hidden"
                              style={{
                                background: `linear-gradient(95deg, ${accentColor} 0%, color-mix(in srgb, ${accentColor} 72%, #ffffff) 100%)`,
                              }}
                            >
                              <div className="absolute inset-0 ba-stripe-bar opacity-50" />
                            </div>
                            <div className="px-2.5 pt-2.5 pb-2.5">
                              <div className="text-[12.5px] font-extrabold text-main tabular-nums truncate">
                                {item.dateLabel}
                              </div>
                              <div
                                className={`text-[10.5px] mt-0.5 truncate ${
                                  item.isCurrent ? 'font-bold text-main' : 'text-dim'
                                }`}
                                style={item.isCurrent ? { color: accentColor } : undefined}
                              >
                                {item.subLabel}
                              </div>
                            </div>
                          </div>
                        }
                        bottom={
                          <div className="px-2.5 pt-2.5 pb-2.5">
                            <div className="text-[13.5px] font-extrabold text-main tabular-nums truncate">
                              {item.amountText}
                            </div>
                            <LaserBarcode
                              style={{ color: `color-mix(in srgb, ${accentColor} 40%, var(--text-muted))` }}
                              className="w-12 h-2 mx-auto mt-1 opacity-55"
                            />
                          </div>
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
