import { useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Archive,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  type CurrencyCode,
  type LoanItem,
  type PlannedExpenseItem,
  type SubscriptionItem,
} from '../../../shared/types';
import { api } from '../api/client';
import { CurrencySwitcherButton, CurrencySwitcherPanel } from '../components/CurrencySwitcherPanel';
import {
  HaloWatermark,
  LaserBarcode,
  LaserSawtoothEdge,
  TicketPaperTexture,
  TicketSawtoothSeam,
} from '../components/LaserTicketDecor';
import { useApp } from '../context/AppContext';
import { daysBetweenIso, fmtCents, todayIso } from '../utils/format';

type UnifiedEntry =
  | { kind: 'plan'; id: string; date: string; title: string; color: string; badge: string; data: PlannedExpenseItem }
  | { kind: 'sub'; id: string; date: string; title: string; color: string; badge: string; data: SubscriptionItem }
  | { kind: 'loan'; id: string; date: string; title: string; color: string; badge: string; data: LoanItem };

const COLORS = {
  plan: '#d97706', // 支出计划 - 琥珀橙
  sub: '#6366f1', // 周期订阅 - 靛蓝
  lend: '#059669', // 借出 - 青绿
  borrow: '#e11d48', // 借入 - 玫红
};

/** Classic Vermilion Circular Rubber Stamp ("完成") clipped cleanly onto left or right half of the torn perforation */
function TornStampHalf({ side }: { side: 'left' | 'right' }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute top-1/2 z-20 w-[50px] h-[50px] sm:w-[64px] sm:h-[64px] stamp-slam select-none ${
        side === 'left' ? '-right-[25px] sm:-right-[32px]' : '-left-[25px] sm:-left-[32px]'
      }`}
    >
      <div className="w-full h-full rounded-full border-[2px] sm:border-[2.5px] border-[#c53030] p-[2px] sm:p-[2.5px] shadow-[inset_0_0_0_1px_rgba(197,48,48,0.2)] bg-[#c53030]/[0.07]">
        <div className="w-full h-full rounded-full border border-[#c53030]/85 flex flex-col items-center justify-center">
          <span className="text-[5.5px] sm:text-[7px] font-bold tracking-[0.22em] text-[#c53030]/80 leading-none mb-0.5">
            ★ ★
          </span>
          <span className="font-serif-display text-[13px] sm:text-[17px] font-black tracking-[0.12em] text-[#c53030] leading-none pl-[0.12em]">
            完成
          </span>
          <span className="text-[5px] sm:text-[6px] font-mono font-bold tracking-widest text-[#c53030]/75 leading-none mt-0.5">
            DONE
          </span>
        </div>
      </div>
    </div>
  );
}

const TEAR_COMPLETE_PX = 90;
const REATTACH_THRESHOLD_PX = 34;
const REATTACH_MAX_PX = 56;
const DISCARD_THRESHOLD_PX = 56;
const DISCARD_MAX_PX = 104;

interface TearableHealthTicketProps {
  entry: UnifiedEntry;
  displayCurrency: CurrencyCode;
  displayAmountCents: number;
  isCompleted: boolean;
  subtitleText: string;
  noteText: string;
  onPrimaryAction: (() => void) | null;
  onSoftDelete: () => void;
  onOpenDetail: () => void;
  privacyMask: boolean;
}

function TearableHealthTicket({
  entry,
  displayCurrency,
  displayAmountCents,
  isCompleted,
  subtitleText,
  noteText,
  onPrimaryAction,
  onSoftDelete,
  onOpenDetail,
  privacyMask,
}: TearableHealthTicketProps) {
  const [dragDist, setDragDist] = useState(0);
  const [dragMode, setDragMode] = useState<'tear' | 'reattach' | 'discard' | null>(null);
  const suppressClickRef = useRef(false);
  const dragRef = useRef<{
    active: boolean;
    mode: 'tear' | 'reattach' | 'discard' | null;
    pointerId: number;
    startX: number;
    startY: number;
    isRow: boolean;
    curDist: number;
  }>({
    active: false,
    mode: null,
    pointerId: -1,
    startX: 0,
    startY: 0,
    isRow: true,
    curDist: 0,
  });

  const canTear = !isCompleted && Boolean(onPrimaryAction);
  const canReattach = isCompleted && Boolean(onPrimaryAction);
  const dragging = dragMode !== null;

  const isTearing = dragMode === 'tear';
  const isReattaching = dragMode === 'reattach';
  const isDiscarding = dragMode === 'discard';

  const tearProgress = isTearing ? Math.min(1, dragDist / TEAR_COMPLETE_PX) : 0;
  const readyToTear = isTearing && dragDist >= TEAR_COMPLETE_PX;

  const reattachProgress = isReattaching ? Math.min(1, dragDist / REATTACH_THRESHOLD_PX) : 0;
  const readyToReattach = isReattaching && dragDist >= REATTACH_THRESHOLD_PX;

  const discardProgress = isDiscarding ? Math.min(1, dragDist / DISCARD_THRESHOLD_PX) : 0;
  const readyToDiscard = isDiscarding && dragDist >= DISCARD_THRESHOLD_PX;

  const borderCol = `color-mix(in srgb, ${entry.color} 34%, var(--card-border))`;
  const passCode =
    entry.kind === 'plan'
      ? 'PLAN-PASS'
      : entry.kind === 'sub'
        ? 'SUB-PASS'
        : entry.data.direction === 'lend'
          ? 'LEND-PASS'
          : 'BORROW-PASS';
  const tearVerb = entry.kind === 'loan' ? '结清' : entry.kind === 'sub' ? '扣款' : '完成';
  const undoVerb = entry.kind === 'loan' ? '撤销结清' : entry.kind === 'sub' ? '撤销扣款' : '撤回完成';
  const wrapStyle = { '--ticket-accent': entry.color } as CSSProperties;

  const handleStubPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      mode: null,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      isRow: window.innerWidth >= 640,
      curDist: 0,
    };
    setDragMode(null);
    setDragDist(0);
  };

  const handleStubPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (!state.mode) {
      if (Math.hypot(dx, dy) < 6) return;
      if (!isCompleted) {
        if (dy > 0 && canTear) {
          state.mode = 'tear';
        } else if (dy < 0) {
          state.mode = 'discard';
        } else {
          return;
        }
      } else {
        // Completed ticket: drag LEFT to reattach & undo, drag UP to toss/discard
        if (canReattach && dx < 0 && Math.abs(dx) >= Math.abs(dy)) {
          state.mode = 'reattach';
        } else if (dy < 0) {
          state.mode = 'discard';
        } else {
          return;
        }
      }
      setDragMode(state.mode);
    }

    if (state.mode === 'tear') {
      const dist = Math.max(0, Math.min(TEAR_COMPLETE_PX, dy));
      state.curDist = dist;
      setDragDist(dist);
      // Only when torn 100% all the way through the bottom hinge does the stub snap free and drop!
      if (dist >= TEAR_COMPLETE_PX && onPrimaryAction) {
        state.active = false;
        state.mode = null;
        state.pointerId = -1;
        state.curDist = 0;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        suppressClickRef.current = true;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
        setDragMode(null);
        setDragDist(0);
        onPrimaryAction();
      }
    } else if (state.mode === 'reattach') {
      const dist = Math.max(0, Math.min(REATTACH_MAX_PX, -dx));
      state.curDist = dist;
      setDragDist(dist);
    } else if (state.mode === 'discard') {
      const dist = Math.max(0, Math.min(DISCARD_MAX_PX, -dy));
      state.curDist = dist;
      setDragDist(dist);
    }
  };

  const handleStubPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const mode = state.mode;
    const finalDist = state.curDist;
    state.active = false;
    state.mode = null;
    state.pointerId = -1;
    state.curDist = 0;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    setDragMode(null);
    setDragDist(0);
    if (mode !== null) {
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }
    if (mode === 'tear' && finalDist >= TEAR_COMPLETE_PX && onPrimaryAction) {
      onPrimaryAction();
    } else if (mode === 'reattach' && finalDist >= REATTACH_THRESHOLD_PX && onPrimaryAction) {
      onPrimaryAction();
    } else if (mode === 'discard' && finalDist >= DISCARD_THRESHOLD_PX) {
      onSoftDelete();
    }
  };

  // Real paper hinge physics:
  // While tearing (< 100%), the bottom of the sawtooth stays CONNECTED (0px drop, pinned at bottom-left hinge '-3px 100%'),
  // and ONLY the torn top opens outward in a V-wedge via rotation!
  // Only after tearing 100% through does the stub detach and drop downward!
  const leftTransform = isCompleted
    ? isReattaching && dragDist > 0
      ? `rotate(${(-0.55 * (1 - reattachProgress)).toFixed(2)}deg)`
      : 'rotate(-0.55deg)'
    : isTearing && dragDist > 0
      ? `rotate(${(-tearProgress * 0.85).toFixed(2)}deg)`
      : 'none';

  const rightTransform = isDiscarding && dragDist > 0
    ? `translateX(${(discardProgress * 10).toFixed(1)}px) translateY(${(-dragDist).toFixed(1)}px) rotate(${((isCompleted ? 2.6 : 0) - discardProgress * 11).toFixed(2)}deg) scale(${(1 - discardProgress * 0.08).toFixed(3)})`
    : isCompleted
      ? isReattaching && dragDist > 0
        ? `translateX(${(4 - reattachProgress * 22).toFixed(1)}px) translateY(${(5 - reattachProgress * 5).toFixed(1)}px) rotate(${(2.6 * (1 - reattachProgress)).toFixed(2)}deg)`
        : 'translateX(4px) translateY(5px) rotate(2.6deg)'
      : isTearing && dragDist > 0
        ? `rotate(${(tearProgress * 17).toFixed(2)}deg)`
        : 'none';

  const activeStubBorder =
    readyToTear || readyToDiscard
      ? '#c53030'
      : readyToReattach
        ? '#059669'
        : borderCol;

  const stampOpacity = isReattaching && dragDist > 0 ? Math.max(0.25, 1 - reattachProgress * 0.65) : 1;
  const stubOpacity = isDiscarding && dragDist > 0 ? Math.max(0.45, 1 - discardProgress * 0.45) : undefined;
  const mainOpacity = isDiscarding && dragDist > 0 ? Math.max(0.68, 1 - discardProgress * 0.28) : undefined;

  const liveTearColor = tearProgress >= 0.85 ? '#c53030' : entry.color;

  return (
    <div
      style={wrapStyle}
      onClick={(e) => {
        if (suppressClickRef.current) return;
        if ((e.target as HTMLElement).closest('button, a')) return;
        onOpenDetail();
      }}
      className={`relative flex flex-row items-stretch cursor-pointer ${
        dragging ? 'z-30' : 'z-0'
      } ${isCompleted ? 'gap-4 sm:gap-5' : 'gap-[6px]'} py-0.5 transition-[gap] duration-500`}
    >
      {/* ==================== LEFT MAIN TICKET BODY (CONSISTENT ON MOBILE & DESKTOP) ==================== */}
      <div
        style={{
          borderColor: readyToReattach ? '#059669' : tearProgress >= 0.85 ? '#c53030' : borderCol,
          transform: leftTransform,
          transformOrigin: 'right bottom',
          opacity: mainOpacity,
        }}
        className={`laser-ticket-surface relative flex-1 min-w-0 border border-r-0 rounded-l-[14px] sm:rounded-l-[15px] rounded-r-none flex flex-row items-stretch ${
          dragging ? 'transition-none' : 'transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
        } ${isCompleted ? 'opacity-90' : ''}`}
      >
        {/* Subtle Halftone Paper Texture */}
        <TicketPaperTexture />

        {/* Anime Halo Watermark (softened & tucked right so it never clashes with text) */}
        <HaloWatermark
          color={entry.color}
          className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 w-14 h-14 sm:w-20 sm:h-20 z-[2] opacity-30 sm:opacity-45"
        />

        {/* Colored Diagonal-Stripe Spine (Left Vertical on Both Mobile & Desktop) */}
        <div
          aria-hidden="true"
          className="relative z-[3] w-1.5 sm:w-2 shrink-0 rounded-l-[13px] sm:rounded-l-[14px] overflow-hidden"
          style={{
            background: `linear-gradient(180deg, ${entry.color} 0%, color-mix(in srgb, ${entry.color} 72%, #ffffff) 100%)`,
          }}
        >
          <div className="absolute inset-0 ba-stripe-bar opacity-70" />
        </div>

        <div className="relative z-10 flex-1 min-w-0 px-3 sm:px-4 py-3 sm:py-3.5 pr-5 sm:pr-10 flex flex-col justify-between gap-1 sm:gap-1.5">
          {/* Technical Top Strip */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span
              className="inline-block -skew-x-12 text-[10px] font-extrabold px-1.5 sm:px-2 py-0.5 text-white shrink-0 shadow-2xs"
              style={{ background: entry.color }}
            >
              <span className="inline-block skew-x-12 tracking-wide">{entry.badge}</span>
            </span>
            <span
              className={`text-[13px] sm:text-sm font-extrabold text-main truncate ${
                isCompleted ? 'line-through decoration-[#c53030]/65' : ''
              }`}
            >
              {entry.kind === 'loan' ? entry.data.person : entry.title}
            </span>
          </div>

          <div className="text-xs text-sub/85 font-medium tabular-nums truncate">{subtitleText}</div>
          {noteText && <div className="text-xs text-sub/80 line-clamp-2">{noteText}</div>}
        </div>

        {/* Stamped Left Half of 「完成」 Seal when Completed */}
        {isCompleted && (
          <div
            style={{ opacity: stampOpacity }}
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] transition-opacity duration-150"
          >
            <TornStampHalf side="left" />
          </div>
        )}

        {/* Complementary Interlocking Sawtooth Edge on Left Body's Right Seam (Intact, While Tearing & After Completion) */}
        <LaserSawtoothEdge
          side="right"
          variant="main"
          dashed={!isCompleted}
          strokeColor={readyToReattach ? '#059669' : tearProgress >= 0.85 ? '#c53030' : borderCol}
          tearProgress={isTearing ? tearProgress : 0}
          tearColor={liveTearColor}
        />
      </div>

      {/* ==================== RIGHT PERFORATED TICKET STUB (PIVOTS AROUND BOTTOM HINGE UNTIL 100% TORN) ==================== */}
      <div
        onPointerDown={handleStubPointerDown}
        onPointerMove={handleStubPointerMove}
        onPointerUp={handleStubPointerEnd}
        onPointerCancel={handleStubPointerEnd}
        style={{
          borderColor: activeStubBorder,
          transform: rightTransform,
          transformOrigin: '-6px 100%',
          opacity: stubOpacity,
        }}
        className={`laser-ticket-surface laser-ticket-stub-surface relative w-[132px] sm:w-auto sm:min-w-[244px] shrink-0 border border-l-0 rounded-r-[14px] sm:rounded-r-[15px] rounded-l-none flex items-stretch touch-none select-none cursor-grab active:cursor-grabbing ${
          dragging ? 'transition-none shadow-[0_14px_30px_rgba(38,32,24,0.18)]' : 'transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
        } ${isCompleted ? 'opacity-90' : ''}`}
        title={
          canTear
            ? `按住尾部一直往下撕到底（100%）才会完全撕断并${tearVerb}；往上滑丢弃至回收站`
            : canReattach
              ? `按住尾部往左拖回接上${undoVerb}；往上滑丢弃至回收站`
              : '按住尾部往上滑丢弃至回收站'
        }
      >

        {/* Floating Live Feedback Pill while Tearing, Reattaching, or Discarding */}
        {dragging && dragDist > 4 && (
          <div className="pointer-events-none absolute top-1.5 sm:top-2 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap">
            {isTearing ? (
              <span
                className={`px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold shadow-sm border ${
                  tearProgress >= 0.85
                    ? 'bg-[#c53030] text-white border-[#c53030]'
                    : 'bg-[rgba(var(--card-rgb),0.96)] text-main border-line'
                }`}
              >
                {`↓ 继续往下撕到底 ${Math.round(tearProgress * 100)}%`}
              </span>
            ) : isReattaching ? (
              <span
                className={`px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold shadow-sm border ${
                  readyToReattach
                    ? 'bg-[#059669] text-white border-[#059669]'
                    : 'bg-[rgba(var(--card-rgb),0.96)] text-main border-line'
                }`}
              >
                {readyToReattach ? `✦ 松手${undoVerb}` : `← 接上 ${Math.round(reattachProgress * 100)}%`}
              </span>
            ) : (
              <span
                className={`px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold shadow-sm border ${
                  readyToDiscard
                    ? 'bg-[#c53030] text-white border-[#c53030]'
                    : 'bg-[rgba(var(--card-rgb),0.96)] text-expense border-line'
                }`}
              >
                {readyToDiscard ? '✕ 松手丢弃' : `↑ 丢弃 ${Math.round(discardProgress * 100)}%`}
              </span>
            )}
          </div>
        )}

        {/* Stamped Right Half of 「完成」 Seal when Completed */}
        {isCompleted && (
          <div
            style={{ opacity: stampOpacity }}
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] transition-opacity duration-150"
          >
            <TornStampHalf side="right" />
          </div>
        )}

        {/* Complementary Interlocking Sawtooth Edge on Right Stub's Left Seam (Intact, While Tearing & After Completion) */}
        <LaserSawtoothEdge
          side="left"
          variant="stub"
          dashed={!isCompleted}
          strokeColor={activeStubBorder}
          tearProgress={isTearing ? tearProgress : 0}
          tearColor={liveTearColor}
        />

        <div className="relative z-10 w-full pl-5 pr-3 sm:pl-9 sm:pr-4 py-3 flex items-center justify-end gap-2">
          <LaserBarcode
            vertical
            style={{ color: `color-mix(in srgb, ${entry.color} 45%, var(--text-muted))` }}
            className="w-2 h-8 sm:w-2.5 sm:h-10 opacity-60 shrink-0"
          />
          <div className="text-right min-w-0">
            <div
              className="text-sm sm:text-lg font-extrabold tabular-nums leading-tight whitespace-nowrap"
              style={{ color: entry.color }}
            >
              {fmtCents(displayAmountCents, displayCurrency, { masked: privacyMask })}
            </div>
            {entry.data.currency !== displayCurrency && (
              <div className="text-[10px] font-mono tabular-nums text-dim leading-tight mt-0.5 whitespace-nowrap">
                原 {fmtCents(entry.data.amountCents, entry.data.currency, { masked: privacyMask })}
              </div>
            )}
            <div
              className="text-[10px] font-mono font-semibold mt-1 tracking-[0.08em] tabular-nums"
              style={{ color: `color-mix(in srgb, ${entry.color} 72%, var(--text-muted))` }}
            >
              {entry.date}
            </div>
            <div className="hidden md:block text-[10px] font-mono font-bold tracking-[0.12em] text-dim/75 mt-0.5">
              {passCode}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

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
  // Track subscriptions recorded in current session so they also display the stamped & torn-stub ceremony
  const [paidSubIds, setPaidSubIds] = useState<string[]>([]);

  const today = todayIso();
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const paidSubSet = useMemo(() => new Set(paidSubIds), [paidSubIds]);

  // Summary metrics across ALL 3 types (converted live into displayCurrency)
  const pendingPlans = plannedExpenses.filter((p) => !p.done);
  const plannedTotal = pendingPlans.reduce((s, p) => s + convertToDisplay(p.amountCents, p.currency), 0);

  const subsMonthlyTotal = subscriptions.reduce((s, sub) => {
    const monthlyOrig =
      sub.cycle === '每年'
        ? Math.round(sub.amountCents / 12)
        : sub.cycle === '每季'
          ? Math.round(sub.amountCents / 3)
          : sub.amountCents;
    return s + convertToDisplay(monthlyOrig, sub.currency);
  }, 0);

  const openLoans = loans.filter((l) => !l.settled);
  const lendTotal = openLoans
    .filter((l) => l.direction === 'lend')
    .reduce((s, l) => s + convertToDisplay(l.amountCents, l.currency), 0);
  const borrowTotal = openLoans
    .filter((l) => l.direction === 'borrow')
    .reduce((s, l) => s + convertToDisplay(l.amountCents, l.currency), 0);

  // Unified Active Entries list (Plans + Subscriptions + Loans together)
  const allEntries = useMemo<UnifiedEntry[]>(() => {
    const list: UnifiedEntry[] = [
      ...plannedExpenses.map((p): UnifiedEntry => ({
        kind: 'plan',
        id: p.id,
        date: p.targetDate,
        title: p.title,
        color: COLORS.plan,
        badge: '计划',
        data: p,
      })),
      ...subscriptions.map((s): UnifiedEntry => ({
        kind: 'sub',
        id: s.id,
        date: s.nextDate,
        title: s.name,
        color: COLORS.sub,
        badge: '订阅',
        data: s,
      })),
      ...loans.map((l): UnifiedEntry => ({
        kind: 'loan',
        id: l.id,
        date: l.date,
        title: `${l.person} · ${l.direction === 'lend' ? '借出' : '借入'}`,
        color: l.direction === 'lend' ? COLORS.lend : COLORS.borrow,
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

  // Unified Trashed Entries
  const allTrashed = useMemo<UnifiedEntry[]>(() => {
    return [
      ...trashedPlans.map((p): UnifiedEntry => ({
        kind: 'plan',
        id: p.id,
        date: p.targetDate,
        title: p.title,
        color: COLORS.plan,
        badge: '计划',
        data: p,
      })),
      ...trashedSubscriptions.map((s): UnifiedEntry => ({
        kind: 'sub',
        id: s.id,
        date: s.nextDate,
        title: s.name,
        color: COLORS.sub,
        badge: '订阅',
        data: s,
      })),
      ...trashedLoans.map((l): UnifiedEntry => ({
        kind: 'loan',
        id: l.id,
        date: l.date,
        title: `${l.person} · ${l.direction === 'lend' ? '借出' : '借入'}`,
        color: l.direction === 'lend' ? COLORS.lend : COLORS.borrow,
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
      showToast(
        nextSettled ? '已盖章「完成」并撕开票根' : '已撤销结清并恢复票根',
        'success'
      );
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

  async function handleSoftDelete(entry: UnifiedEntry) {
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

  async function handleRestore(entry: UnifiedEntry) {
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

  async function handlePermanentDelete(entry: UnifiedEntry) {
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

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Multi-Currency Switcher identical to 随行行囊 */}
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
                <Plus className="w-3.5 h-3.5" style={{ color: COLORS.plan }} /> 计划
              </button>
              <button
                type="button"
                onClick={() => openSubModal(today)}
                className="pressable px-3 h-9 rounded-[10px] btn-secondary text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" style={{ color: COLORS.sub }} /> 订阅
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

      {/* Multi-Currency Switcher & Live FX Rate Panel (Identical to 随行行囊) */}
      {currencyPanelOpen && <CurrencySwitcherPanel onClose={() => setCurrencyPanelOpen(false)} />}

      {/* Unified 3-Column Clickable Filter Summary Strip */}
      <div className="glass-card rounded-[20px] overflow-hidden grid grid-cols-3 divide-x divide-hairline">
        <button
          type="button"
          onClick={() => {
            setShowTrash(false);
            setKindFilter((k) => (k === 'plan' ? 'all' : 'plan'));
          }}
          className={`text-left px-3.5 py-4 sm:px-6 sm:py-5 transition relative cursor-pointer ${
            kindFilter === 'plan' ? 'bg-[#d97706]/10' : 'hover:bg-[var(--hover-bg)]'
          }`}
        >
          {kindFilter === 'plan' && (
            <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: COLORS.plan }} />
          )}
          <div className="text-[11px] sm:text-xs font-medium text-sub flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: COLORS.plan }} />
              <span>待办计划</span>
            </span>
            {kindFilter === 'plan' && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-white" style={{ background: COLORS.plan }}>
                已筛
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-1 mt-1.5">
            <span className="text-2xl sm:text-[30px] font-bold tabular-nums text-main leading-none">
              {pendingPlans.length}
            </span>
            <span className="text-xs sm:text-sm font-medium text-sub">项</span>
          </div>
          <div className="text-[11px] sm:text-xs font-semibold tabular-nums text-sub mt-1.5 truncate">
            预计 {fmtCents(plannedTotal, displayCurrency, { masked: privacyMask })}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowTrash(false);
            setKindFilter((k) => (k === 'sub' ? 'all' : 'sub'));
          }}
          className={`text-left px-3.5 py-4 sm:px-6 sm:py-5 transition relative cursor-pointer ${
            kindFilter === 'sub' ? 'bg-[#6366f1]/10' : 'hover:bg-[var(--hover-bg)]'
          }`}
        >
          {kindFilter === 'sub' && (
            <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: COLORS.sub }} />
          )}
          <div className="text-[11px] sm:text-xs font-medium text-sub flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: COLORS.sub }} />
              <span>周期订阅</span>
            </span>
            {kindFilter === 'sub' && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-white" style={{ background: COLORS.sub }}>
                已筛
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-1 mt-1.5">
            <span className="text-2xl sm:text-[30px] font-bold tabular-nums text-main leading-none">
              {subscriptions.length}
            </span>
            <span className="text-xs sm:text-sm font-medium text-sub">项</span>
          </div>
          <div className="text-[11px] sm:text-xs font-semibold tabular-nums text-sub mt-1.5 truncate">
            月均 {fmtCents(subsMonthlyTotal, displayCurrency, { masked: privacyMask })}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowTrash(false);
            setKindFilter((k) => (k === 'loan' ? 'all' : 'loan'));
          }}
          className={`text-left px-3.5 py-4 sm:px-6 sm:py-5 transition relative cursor-pointer ${
            kindFilter === 'loan' ? 'bg-[#059669]/12' : 'bg-expense-soft/65 hover:bg-expense-soft'
          }`}
        >
          {kindFilter === 'loan' && (
            <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: COLORS.lend }} />
          )}
          <div className="text-[11px] sm:text-xs font-medium text-sub flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: COLORS.lend }} />
              <span>未结借贷</span>
            </span>
            {kindFilter === 'loan' && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-white" style={{ background: COLORS.lend }}>
                已筛
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-1 mt-1.5">
            <span className="text-2xl sm:text-[30px] font-bold tabular-nums text-main leading-none">
              {openLoans.length}
            </span>
            <span className="text-xs sm:text-sm font-medium text-sub">笔</span>
          </div>
          <div className="text-[11px] sm:text-xs font-semibold tabular-nums mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-income">收 {fmtCents(lendTotal, displayCurrency, { masked: privacyMask })}</span>
            <span className="text-expense">还 {fmtCents(borrowTotal, displayCurrency, { masked: privacyMask })}</span>
          </div>
        </button>
      </div>

      {/* ==================== UNIFIED RECYCLE BIN VIEW (TICKET STUB STYLE) ==================== */}
      {showTrash ? (
        <div className="space-y-4">
          {allTrashed.length > 0 && (
            <div className="glass-card rounded-[16px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-sub">
                回收站共有 <strong className="text-main tabular-nums">{allTrashed.length}</strong> 条已删除事项；恢复借贷记录会自动同步账户余额。
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={() => void handleRestoreAllTrash()} className="btn-secondary px-3 py-1.5 rounded-[9px] text-xs font-medium">
                  全部恢复
                </button>
                <button type="button" onClick={() => void handleEmptyTrash()} className="px-3 py-1.5 rounded-[9px] bg-expense-soft text-expense text-xs font-semibold">
                  清空回收站
                </button>
              </div>
            </div>
          )}

          {allTrashed.length === 0 ? (
            <div className="glass-card rounded-[20px] py-14 text-center space-y-2">
              <div className="w-11 h-11 rounded-[12px] bg-accent-soft text-accent flex items-center justify-center mx-auto">
                <Archive className="w-5 h-5" />
              </div>
              <div className="text-sm font-semibold text-main">回收站是空的</div>
              <p className="text-xs text-dim">删除的借款、订阅或计划都会暂存于此，随时可恢复。</p>
            </div>
          ) : (
            <div className="space-y-3">
              {allTrashed.map((entry) => {
                const borderCol = `color-mix(in srgb, ${entry.color} 32%, var(--card-border))`;
                const wrapStyle = { '--ticket-accent': entry.color } as CSSProperties;
                return (
                  <div
                    key={`${entry.kind}_${entry.id}`}
                    style={{ ...wrapStyle, borderColor: borderCol }}
                    className="laser-ticket-surface relative rounded-[15px] border flex items-stretch overflow-hidden"
                  >
                    <TicketPaperTexture />
                    <HaloWatermark
                      color={entry.color}
                      className="absolute right-[210px] top-1/2 -translate-y-1/2 w-20 h-20 z-[2] opacity-65"
                    />
                    <div
                      aria-hidden="true"
                      className="relative z-[3] w-2 shrink-0 overflow-hidden"
                      style={{
                        background: `linear-gradient(180deg, ${entry.color} 0%, color-mix(in srgb, ${entry.color} 72%, #ffffff) 100%)`,
                      }}
                    >
                      <div className="absolute inset-0 ba-stripe-bar opacity-70" />
                    </div>

                    <div className="relative z-10 flex-1 min-w-0 px-4 py-3.5 flex flex-col justify-center">
                      <div className="text-sm font-bold text-main flex items-center gap-2">
                        <span
                          className="inline-block -skew-x-12 text-[10px] font-extrabold px-2 py-0.5 text-white shrink-0"
                          style={{ background: entry.color }}
                        >
                          <span className="inline-block skew-x-12">{entry.badge}</span>
                        </span>
                        <span className="truncate">{entry.title}</span>
                      </div>
                      <div className="text-xs text-sub/80 mt-1 tabular-nums">
                        原日期 {entry.date} · 删除于 {(entry.data.deletedAt || today).slice(0, 10)}
                      </div>
                    </div>

                    {/* Sawtooth Perforation Seam with Ticket Notches */}
                    <div className="relative z-10 flex items-center shrink-0">
                      <TicketSawtoothSeam
                        orientation="vertical"
                        strokeColor={borderCol}
                        className="absolute top-0 bottom-0 left-0 h-full w-[8px] z-20"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-[7px] -left-[7px] w-3.5 h-3.5 rounded-full border-b z-30"
                        style={{
                          background: 'var(--bg-base)',
                          borderColor: borderCol,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-[7px] -left-[7px] w-3.5 h-3.5 rounded-full border-t z-30"
                        style={{
                          background: 'var(--bg-base)',
                          borderColor: borderCol,
                        }}
                      />
                      <div
                        className="h-full pl-5 pr-3.5 sm:pr-4 py-3 flex items-center gap-2"
                        style={{
                          background: 'var(--laser-stub-fill)',
                        }}
                      >
                        <span className="font-extrabold tabular-nums text-sub text-sm mr-1">
                          {fmtCents(convertToDisplay(entry.data.amountCents, entry.data.currency), displayCurrency, { masked: privacyMask })}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleRestore(entry)}
                          className="px-2.5 py-1.5 rounded-[9px] bg-income-soft text-income text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> 恢复
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePermanentDelete(entry)}
                          className="p-1.5 rounded-[9px] hover:bg-expense-soft text-dim hover:text-expense cursor-pointer"
                          title="彻底删除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ==================== UNIFIED FINANCIAL MATTERS TICKET STUBS WITH STAMP & TEAR ==================== */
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
                  if (!p.done) {
                    onPrimaryAction = () => void handleExecutePlan(p.id);
                  } else {
                    onPrimaryAction = () => void handleUndoPlan(p.id);
                  }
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
