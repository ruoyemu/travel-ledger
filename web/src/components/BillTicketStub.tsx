import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { AccountItem, CategoryItem, TransactionItem } from '../../../shared/types';
import { useApp } from '../context/AppContext';
import { fmtCents } from '../utils/format';
import { DynamicIcon } from '../utils/icons';
import {
  HaloWatermark,
  LaserBarcode,
  LaserSawtoothEdge,
  TicketPaperTexture,
} from './LaserTicketDecor';

const BILL_DISCARD_THRESHOLD_PX = 54;
const BILL_DISCARD_MAX_PX = 100;
const TOUCH_HOLD_ARM_MS = 280;

interface BillTicketStubProps {
  tx: TransactionItem;
  category?: CategoryItem;
  account?: AccountItem;
  toAccount?: AccountItem;
  masked: boolean;
  compact?: boolean;
  onClick?: () => void;
  onDiscard?: () => void;
  actions?: ReactNode;
}

export function BillTicketStub({
  tx,
  category,
  account,
  toAccount,
  masked,
  compact = false,
  onClick,
  onDiscard,
  actions,
}: BillTicketStubProps) {
  const { displayCurrency, convertToDisplay } = useApp();
  const [discardDrag, setDiscardDrag] = useState(0);
  const [discarding, setDiscarding] = useState(false);
  const [touchArmed, setTouchArmed] = useState(false);
  const stubElRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{
    active: boolean;
    armed: boolean;
    moved: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    curY: number;
  }>({
    active: false,
    armed: false,
    moved: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    curY: 0,
  });
  const suppressClickRef = useRef(false);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  // On mobile touch, only block page scroll AFTER user intentionally holds the stub for 280ms
  useEffect(() => {
    const el = stubElRef.current;
    if (!el) return;
    const onTouchMove = (ev: TouchEvent) => {
      if (dragRef.current.active && dragRef.current.armed) {
        ev.preventDefault();
      }
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      clearHoldTimer();
      el.removeEventListener('touchmove', onTouchMove);
    };
  }, []);

  const canDiscard = Boolean(onDiscard);
  const discardProgress = Math.min(1, discardDrag / BILL_DISCARD_THRESHOLD_PX);
  const readyToDiscard = discarding && discardDrag >= BILL_DISCARD_THRESHOLD_PX;

  const accentColor =
    tx.type === 'transfer' ? '#6366f1' : category?.color || '#b85c3b';
  const borderCol = `color-mix(in srgb, ${accentColor} 34%, var(--card-border))`;
  const stubBorderCol = readyToDiscard ? '#c53030' : borderCol;

  const title =
    tx.note ||
    (tx.type === 'transfer'
      ? `${account?.name || '账户'} → ${toAccount?.name || '账户'}`
      : category?.name || '账单');

  const subtitle =
    tx.type === 'transfer'
      ? `${account?.name || ''} → ${toAccount?.name || ''}`
      : compact
        ? `${tx.date} · ${account?.name || '账户'}`
        : `${category?.name || '其他'} · ${account?.name || ''}${tx.currency !== 'CNY' ? ` · 汇率 ${tx.fxRateToBase}` : ''}`;

  const amountClass =
    tx.type === 'income' || tx.isRefund
      ? 'text-income'
      : tx.type === 'transfer'
        ? 'text-sub'
        : 'text-expense';

  const amountSign = tx.type === 'income' || tx.isRefund ? '+' : tx.type === 'expense' ? '-' : '';
  const typeTag =
    tx.type === 'income'
      ? 'INCOME'
      : tx.type === 'transfer'
        ? 'TRANSFER'
        : 'EXPENSE';

  const wrapperStyle = {
    '--ticket-accent': accentColor,
  } as CSSProperties;

  const handleStubPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canDiscard) return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    clearHoldTimer();
    const isTouch = e.pointerType === 'touch';
    const stubEl = e.currentTarget;
    if (!isTouch) {
      try {
        stubEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    dragRef.current = {
      active: true,
      armed: !isTouch,
      moved: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      curY: 0,
    };
    setTouchArmed(false);
    setDiscarding(false);
    setDiscardDrag(0);

    if (isTouch) {
      const pid = e.pointerId;
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        const st = dragRef.current;
        if (!st.active || st.pointerId !== pid) return;
        st.armed = true;
        setTouchArmed(true);
        navigator.vibrate?.(12);
        try {
          stubEl.setPointerCapture(pid);
        } catch {
          // ignore
        }
      }, TOUCH_HOLD_ARM_MS);
    }
  };

  const handleStubPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    // If user moves finger before 280ms hold finishes, they are scrolling the page -> abort cleanly!
    if (!state.armed) {
      if (Math.hypot(e.clientX - state.startX, e.clientY - state.startY) > 8) {
        clearHoldTimer();
        state.active = false;
        state.pointerId = -1;
      }
      return;
    }

    const upDist = Math.max(0, Math.min(BILL_DISCARD_MAX_PX, state.startY - e.clientY));
    if (upDist >= 6) {
      state.moved = true;
      setDiscarding(true);
    }
    state.curY = upDist;
    if (state.moved) setDiscardDrag(upDist);
  };

  const handleStubPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    clearHoldTimer();
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const finalDist = state.curY;
    const hadMoved = state.moved;
    const wasArmed = state.armed;
    state.active = false;
    state.armed = false;
    state.moved = false;
    state.pointerId = -1;
    state.curY = 0;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore if already released
    }
    setTouchArmed(false);
    setDiscarding(false);
    setDiscardDrag(0);
    if (hadMoved || (e.pointerType === 'touch' && wasArmed)) {
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    }
    if (wasArmed && finalDist >= BILL_DISCARD_THRESHOLD_PX && onDiscard) {
      onDiscard();
    }
  };

  const stubStyle: CSSProperties = {
    borderColor: stubBorderCol,
    ...(discarding && discardDrag > 0
      ? {
          transform: `translateX(${(discardProgress * 8).toFixed(1)}px) translateY(${(-discardDrag).toFixed(1)}px) rotate(${(1.45 - discardProgress * 11).toFixed(2)}deg) scale(${(1 - discardProgress * 0.08).toFixed(3)})`,
          opacity: Math.max(0.42, 1 - discardProgress * 0.45),
        }
      : {}),
  };

  return (
    <div
      onClick={() => {
        if (suppressClickRef.current) return;
        onClick?.();
      }}
      style={wrapperStyle}
      className={`group relative flex items-stretch ${discarding ? 'z-30' : 'z-0'} ${compact ? 'gap-3' : 'gap-3 sm:gap-5'} py-0.5 ${
        onClick ? 'cursor-pointer' : ''
      }`}
    >
      {/* ==================== LEFT MAIN TICKET BODY (TORN RIGHT EDGE) ==================== */}
      <div
        style={{
          borderColor: borderCol,
          opacity: discarding && discardDrag > 0 ? Math.max(0.68, 1 - discardProgress * 0.28) : undefined,
        }}
        className="laser-ticket-surface relative flex-1 min-w-0 rounded-l-[14px] border border-r-0 flex items-stretch transition-transform duration-200 -rotate-[0.35deg] group-hover:-translate-y-0.5"
      >
        {/* Subtle Halftone Paper Texture */}
        <TicketPaperTexture />

        {/* Anime Halo Geometric Watermark (softened so it stays behind text cleanly) */}
        <HaloWatermark
          color={accentColor}
          className={`absolute right-3 top-1/2 -translate-y-1/2 z-[2] opacity-40 ${
            compact ? 'w-14 h-14' : 'w-16 h-16'
          }`}
        />

        {/* Slanted-Stripe Left Accent Spine (in bill's own category color) */}
        <div
          aria-hidden="true"
          className="relative z-[3] w-1.5 sm:w-2 shrink-0 rounded-l-[13px] overflow-hidden"
          style={{
            background: `linear-gradient(180deg, ${accentColor} 0%, color-mix(in srgb, ${accentColor} 72%, #ffffff) 100%)`,
          }}
        >
          <div className="absolute inset-0 ba-stripe-bar opacity-70" />
        </div>

        {/* Main Content */}
        <div
          className={`relative z-10 flex-1 min-w-0 flex items-center ${
            compact ? 'gap-2 px-2.5 py-2' : 'gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-2.5 sm:py-3'
          }`}
        >
          <span
            className={`${
              compact
                ? 'w-7 h-7 sm:w-8 sm:h-8 rounded-[8px]'
                : 'w-8 h-8 sm:w-10 sm:h-10 rounded-[10px] sm:rounded-[11px]'
            } flex items-center justify-center text-white shrink-0 shadow-xs ring-2 ring-white/75`}
            style={{ background: accentColor }}
          >
            <DynamicIcon
              name={tx.type === 'transfer' ? 'arrow-left-right' : category?.icon || 'tag'}
              className={compact ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5 sm:w-4 sm:h-4'}
            />
          </span>

          <div className="min-w-0 flex-1">
            {/* Anime Technical Micro Header Strip (+ badges moved here so title gets 100% width) */}
            {!compact ? (
              <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                <span
                  className="inline-block -skew-x-12 px-1.5 py-[1px] text-[8px] font-black tracking-[0.14em] text-white leading-tight shadow-2xs shrink-0"
                  style={{ background: accentColor }}
                >
                  <span className="inline-block skew-x-12">{typeTag}</span>
                </span>
                <span
                  className="hidden sm:inline text-[9px] font-mono font-bold tracking-[0.16em] truncate"
                  style={{ color: `color-mix(in srgb, ${accentColor} 78%, var(--text-muted))` }}
                >
                  ARCHIVE // {tx.date.slice(5)}
                </span>
                {tx.isRefund && (
                  <span className="text-[9.5px] px-1.5 py-[1px] rounded-md bg-income-soft text-income font-semibold shrink-0 leading-tight">
                    退款
                  </span>
                )}
                {tx.source === 'mcp' && (
                  <span className="text-[9.5px] px-1.5 py-[1px] rounded-md bg-accent-soft text-accent font-semibold shrink-0 leading-tight">
                    MCP
                  </span>
                )}
                {tx.source === 'ai_vision' && (
                  <span className="text-[9.5px] px-1.5 py-[1px] rounded-md bg-accent-soft text-accent font-semibold shrink-0 leading-tight">
                    AI识图
                  </span>
                )}
              </div>
            ) : (
              (tx.isRefund || tx.source === 'mcp' || tx.source === 'ai_vision') && (
                <div className="flex flex-wrap items-center gap-1 mb-0.5">
                  {tx.isRefund && (
                    <span className="text-[9.5px] px-1.5 py-[1px] rounded-md bg-income-soft text-income font-semibold shrink-0 leading-tight">
                      退款
                    </span>
                  )}
                  {tx.source === 'mcp' && (
                    <span className="text-[9.5px] px-1.5 py-[1px] rounded-md bg-accent-soft text-accent font-semibold shrink-0 leading-tight">
                      MCP
                    </span>
                  )}
                  {tx.source === 'ai_vision' && (
                    <span className="text-[9.5px] px-1.5 py-[1px] rounded-md bg-accent-soft text-accent font-semibold shrink-0 leading-tight">
                      AI识图
                    </span>
                  )}
                </div>
              )
            )}

            <div
              className={`${
                compact ? 'text-xs sm:text-sm' : 'text-[13.5px] sm:text-sm'
              } font-bold text-main leading-snug break-words line-clamp-2`}
            >
              {title}
            </div>
            <div className="text-[11px] text-sub/85 mt-0.5 leading-snug break-words line-clamp-2 tabular-nums">
              {subtitle}
            </div>
          </div>
        </div>

        {/* Jagged Sawtooth Torn Edge on Right */}
        <LaserSawtoothEdge side="right" variant="main" strokeColor={borderCol} />
      </div>

      {/* ==================== RIGHT DETACHED TORN TICKET STUB (HOLD & SWIPE UP TO DISCARD) ==================== */}
      <div
        ref={stubElRef}
        onPointerDown={handleStubPointerDown}
        onPointerMove={handleStubPointerMove}
        onPointerUp={handleStubPointerEnd}
        onPointerCancel={handleStubPointerEnd}
        style={stubStyle}
        title={canDiscard ? '按住此票根尾部往上滑即可丢弃至回收站（手机端请长按片刻后上滑）' : undefined}
        className={`laser-ticket-surface laser-ticket-stub-surface relative shrink-0 rounded-r-[14px] border border-l-0 flex items-center justify-end gap-2 ${
          discarding
            ? 'transition-none shadow-[0_14px_28px_rgba(197,48,48,0.18)]'
            : touchArmed
              ? 'transition-transform duration-150 -translate-y-1 scale-[1.03] shadow-[0_10px_22px_rgba(197,48,48,0.18)] ring-1 ring-[var(--expense)]/40'
              : 'transition-transform duration-200 translate-y-[1.5px] rotate-[1.45deg] group-hover:translate-y-0 group-hover:rotate-[2.2deg]'
        } ${canDiscard ? 'touch-pan-y select-none cursor-grab active:cursor-grabbing' : ''} ${
          compact
            ? 'px-2.5 sm:px-3 py-2 min-w-[82px] sm:min-w-[96px]'
            : 'px-2.5 sm:px-4 py-2.5 sm:py-3 min-w-[90px] sm:min-w-[138px]'
        }`}
      >
        {/* Jagged Sawtooth Torn Edge on Left */}
        <LaserSawtoothEdge side="left" variant="stub" strokeColor={stubBorderCol} />

        {/* Live Swipe-Up Discard Feedback Pill */}
        {(touchArmed || (discarding && discardDrag > 4)) && (
          <div className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold shadow-sm border ${
                readyToDiscard
                  ? 'bg-[#c53030] text-white border-[#c53030]'
                  : 'bg-[rgba(var(--card-rgb),0.96)] text-expense border-line'
              }`}
            >
              {readyToDiscard
                ? '✕ 松手丢弃至回收站'
                : discardDrag > 4
                  ? `↑ 上滑丢弃 ${Math.round(discardProgress * 100)}%`
                  : '↑ 向上滑丢弃'}
            </span>
          </div>
        )}

        {/* Vertical Micro-Barcode (Desktop / Full mode) */}
        {!compact && (
          <LaserBarcode
            vertical
            style={{ color: `color-mix(in srgb, ${accentColor} 42%, var(--text-muted))` }}
            className="hidden sm:block w-2.5 h-10 relative z-10 mr-0.5 opacity-65"
          />
        )}

        <div className="text-right relative z-10">
          <div
            className={`${
              compact ? 'text-xs sm:text-sm' : 'text-[13.5px] sm:text-base'
            } font-extrabold tabular-nums leading-tight whitespace-nowrap ${amountClass}`}
          >
            {amountSign}
            {fmtCents(Math.abs(tx.amountCents), tx.currency, { masked })}
          </div>
          {tx.currency !== displayCurrency ? (
            <div className="text-[11px] tabular-nums text-dim mt-0.5 whitespace-nowrap">
              ≈ {fmtCents(Math.abs(convertToDisplay(tx.amountCents, tx.currency)), displayCurrency, { masked })}
            </div>
          ) : (
            <div
              className="text-[10px] font-mono font-semibold mt-0.5 tracking-[0.1em]"
              style={{ color: `color-mix(in srgb, ${accentColor} 72%, var(--text-muted))` }}
            >
              NO.{tx.date.slice(5).replace('-', '')}
            </div>
          )}
        </div>

        {actions && (
          <div
            className="flex items-center gap-0.5 shrink-0 relative z-10"
            onClick={(e) => e.stopPropagation()}
          >
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
