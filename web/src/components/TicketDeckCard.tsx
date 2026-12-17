import { useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Repeat, Ticket } from 'lucide-react';
import type { CurrencyCode } from '../../../shared/types';
import { useApp } from '../context/AppContext';
import { daysBetweenIso, fmtCents, todayIso } from '../utils/format';
import {
  HaloWatermark,
  LaserBarcode,
  TicketPaperTexture,
  TicketSawtoothSeam,
} from './LaserTicketDecor';

interface DeckItem {
  id: string;
  kind: 'plan' | 'sub';
  title: string;
  subtitle: string;
  date: string;
  daysLeft: number;
  amountCents: number;
  displayCents: number;
  currency: CurrencyCode;
  color: string;
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function TicketDeckCard() {
  const {
    plannedExpenses,
    subscriptions,
    displayCurrency,
    convertToDisplay,
    privacyMask,
    openHealthCategory,
    openTicketDetail,
  } = useApp();
  const [activeIdx, setActiveIdx] = useState(0);
  const [swipeDragX, setSwipeDragX] = useState(0);
  const swipeRef = useRef<{
    active: boolean;
    locked: 'x' | 'y' | null;
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    lastDx: number;
  }>({
    active: false,
    locked: null,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastDx: 0,
  });
  const suppressCardClickRef = useRef(false);

  const today = todayIso();

  const items = useMemo<DeckItem[]>(() => {
    const planItems: DeckItem[] = plannedExpenses
      .filter((p) => !p.done)
      .map((p, idx) => ({
        id: p.id,
        kind: 'plan',
        title: p.title,
        subtitle: `${p.remindTime} 计划支出`,
        date: p.targetDate,
        daysLeft: daysBetweenIso(today, p.targetDate),
        amountCents: p.amountCents,
        displayCents: convertToDisplay(p.amountCents, p.currency),
        currency: p.currency,
        color: idx % 2 === 0 ? '#b85c3b' : '#c8733b',
      }));

    const subItems: DeckItem[] = subscriptions.map((s) => ({
      id: s.id,
      kind: 'sub',
      title: s.name,
      subtitle: `${s.cycle} · 待扣`,
      date: s.nextDate,
      daysLeft: daysBetweenIso(today, s.nextDate),
      amountCents: s.amountCents,
      displayCents: convertToDisplay(s.amountCents, s.currency),
      currency: s.currency,
      color: s.color || '#6366f1',
    }));

    return [...planItems, ...subItems].sort((a, b) => a.daysLeft - b.daysLeft);
  }, [plannedExpenses, subscriptions, convertToDisplay, today]);

  if (items.length === 0) return null;

  const safeIdx = Math.min(activeIdx, items.length - 1);
  const active = items[safeIdx];
  const targetDateObj = new Date(`${active.date}T00:00:00`);
  const dateReadable = `${WEEKDAYS[targetDateObj.getDay()]} · ${targetDateObj.getMonth() + 1}月${targetDateObj.getDate()}日`;

  const step = (delta: number) => {
    setActiveIdx((i) => (i + delta + items.length) % items.length);
  };

  const handleDeckPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (items.length <= 1) return;
    swipeRef.current = {
      active: true,
      locked: null,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      lastDx: 0,
    };
    setSwipeDragX(0);
  };

  const handleDeckPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = swipeRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;

    if (!st.locked) {
      if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dx) >= Math.abs(dy) * 1.1) {
        st.locked = 'x';
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else {
        st.locked = 'y';
        st.active = false;
        return;
      }
    }

    if (st.locked === 'x') {
      const clamped = Math.max(-135, Math.min(135, dx));
      st.lastDx = clamped;
      setSwipeDragX(clamped);
    }
  };

  const handleDeckPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = swipeRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const lockedX = st.locked === 'x';
    const finalDx = st.lastDx;
    const elapsed = Math.max(1, performance.now() - st.startTime);
    const velocity = Math.abs(finalDx) / elapsed;

    st.active = false;
    st.locked = null;
    st.pointerId = -1;
    st.lastDx = 0;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    setSwipeDragX(0);

    if (lockedX) {
      suppressCardClickRef.current = true;
      window.setTimeout(() => {
        suppressCardClickRef.current = false;
      }, 90);

      if (finalDx <= -40 || (finalDx <= -18 && velocity > 0.32)) {
        step(1);
      } else if (finalDx >= 40 || (finalDx >= 18 && velocity > 0.32)) {
        step(-1);
      }
    }
  };

  return (
    <div
      className="glass-card relative rounded-[22px] overflow-hidden p-5 sm:p-6 flex flex-col justify-between min-h-[322px]"
    >
      {/* Top Row: Countdown + Nav Buttons */}
      <div className="flex items-start justify-between gap-3 relative z-10">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="font-serif-display text-2xl sm:text-[28px] font-bold text-main leading-none tabular-nums">
              {active.daysLeft === 0
                ? '今天到期'
                : active.daysLeft > 0
                  ? `${active.daysLeft} 天后`
                  : `已过 ${-active.daysLeft} 天`}
            </span>
            <span
              className="inline-block -skew-x-12 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs"
              style={{ background: active.color }}
            >
              <span className="inline-block skew-x-12 tracking-wider">
                {active.kind === 'sub' ? 'SUB // 订阅' : 'PLAN // 计划'}
              </span>
            </span>
          </div>
          <div className="text-xs text-sub mt-1.5 font-medium">{dateReadable}</div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => step(-1)}
            className="pressable w-8 h-8 rounded-full bg-[rgba(var(--card-rgb),0.78)] backdrop-blur-md border border-hairline flex items-center justify-center text-sub hover:text-main cursor-pointer"
            title="上一张票根"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            className="pressable w-8 h-8 rounded-full bg-[rgba(var(--card-rgb),0.78)] backdrop-blur-md border border-hairline flex items-center justify-center text-sub hover:text-main cursor-pointer"
            title="下一张票根"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center: Fanned 3D Matte Ticket Deck (Supports Touch & Mouse Horizontal Swipe) */}
      <div
        onPointerDown={handleDeckPointerDown}
        onPointerMove={handleDeckPointerMove}
        onPointerUp={handleDeckPointerEnd}
        onPointerCancel={handleDeckPointerEnd}
        className="relative h-[196px] my-3 flex items-center justify-center select-none touch-pan-y cursor-grab active:cursor-grabbing"
      >
        {items.map((item, idx) => {
          let offset = idx - safeIdx;
          if (items.length > 2) {
            if (offset > items.length / 2) offset -= items.length;
            if (offset < -items.length / 2) offset += items.length;
          }
          if (Math.abs(offset) > 2) return null;

          const isCenter = offset === 0;
          const liveShiftX = isCenter ? swipeDragX : swipeDragX * 0.32;
          const liveRotate = isCenter ? swipeDragX * 0.055 : swipeDragX * 0.015;
          const rotateDeg = offset * 8.5 + liveRotate;
          const translateX = offset * 60 + liveShiftX;
          const translateY = Math.abs(offset) * 8;
          const scale = isCenter ? 1 : Math.max(0.84, 1 - Math.abs(offset) * 0.08);
          const zIndex = 20 - Math.abs(offset) * 4;
          const opacity = isCenter ? 1 : Math.max(0.62, 0.9 - Math.abs(offset) * 0.18);
          const borderCol = `color-mix(in srgb, ${item.color} 38%, var(--card-border))`;

          const cardStyle = {
            transform: `translateX(${translateX.toFixed(1)}px) translateY(${translateY}px) rotate(${rotateDeg.toFixed(2)}deg) scale(${scale})`,
            transition: swipeDragX !== 0 ? 'none' : undefined,
            zIndex,
            opacity,
            borderColor: borderCol,
            '--ticket-accent': item.color,
          } as CSSProperties;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (suppressCardClickRef.current) return;
                if (isCenter) openTicketDetail({ kind: item.kind, id: item.id });
                else setActiveIdx(idx);
              }}
              style={cardStyle}
              className="ticket-stub laser-ticket-surface absolute w-[224px] sm:w-[248px] rounded-[18px] border overflow-hidden text-center cursor-pointer"
            >
              {/* Subtle Halftone Paper Texture */}
              <TicketPaperTexture />

              {/* Slanted-Stripe Top Tech Header Bar (in item's own color) */}
              <div
                className="relative z-10 px-3.5 py-1.5 flex items-center justify-between text-[9px] font-mono font-extrabold tracking-[0.15em] text-white"
                style={{
                  background: `linear-gradient(95deg, ${item.color} 0%, color-mix(in srgb, ${item.color} 76%, #ffffff) 100%)`,
                }}
              >
                <div className="absolute inset-0 ba-stripe-bar opacity-45 pointer-events-none" />
                <span className="relative z-10">✦ ARCHIVE PASS</span>
                <span className="relative z-10">NO.{String(idx + 1).padStart(2, '0')}</span>
              </div>

              {/* Semicircular Ticket Notches */}
              <span
                className="ticket-notch-l border-r z-20"
                style={{
                  background: 'rgb(var(--card-rgb))',
                  borderColor: borderCol,
                }}
              />
              <span
                className="ticket-notch-r border-l z-20"
                style={{
                  background: 'rgb(var(--card-rgb))',
                  borderColor: borderCol,
                }}
              />

              {/* Body (hidden on side background cards so fanned cards never overlap cropped text fragments) */}
              <div className={`relative z-10 px-4 pt-3 pb-3 transition-opacity duration-200 ${isCenter ? 'opacity-100' : 'opacity-0'}`}>
                {/* Halo Watermark behind Icon (in item's own color) */}
                <HaloWatermark
                  color={item.color}
                  className="absolute left-1/2 top-2 -translate-x-1/2 w-20 h-20 opacity-55"
                />

                <div
                  className="relative w-9 h-9 rounded-[11px] flex items-center justify-center text-white mx-auto shadow-sm ring-2 ring-white/80"
                  style={{ background: item.color }}
                >
                  {item.kind === 'sub' ? <Repeat className="w-4 h-4" /> : <Ticket className="w-4 h-4" />}
                </div>

                <div className="text-sm font-extrabold text-main truncate mt-2">{item.title}</div>
                <div className="text-[11px] text-sub/85 mt-0.5 truncate font-medium">
                  {item.date.slice(5)} · {item.subtitle}
                </div>

                {/* Sawtooth Perforated Tear Line */}
                <TicketSawtoothSeam
                  orientation="horizontal"
                  lineOnly
                  strokeColor={`color-mix(in srgb, ${item.color} 45%, var(--card-border))`}
                  className="my-2 w-full h-[7px]"
                />

                <div className="flex items-end justify-between gap-2">
                  <div className="text-left">
                    <div
                      className="text-[8px] font-mono font-bold tracking-[0.16em] uppercase"
                      style={{ color: `color-mix(in srgb, ${item.color} 78%, var(--text-muted))` }}
                    >
                      TRAVEL LEDGER
                    </div>
                    <LaserBarcode
                      style={{ color: `color-mix(in srgb, ${item.color} 45%, var(--text-muted))` }}
                      className="w-16 h-2.5 mt-0.5 opacity-70"
                    />
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold tabular-nums text-main leading-none">
                      {fmtCents(item.displayCents, displayCurrency, { masked: privacyMask })}
                    </div>
                    {item.currency !== displayCurrency && (
                      <div className="text-[9.5px] tabular-nums text-dim mt-0.5">
                        原 {fmtCents(item.amountCents, item.currency, { masked: privacyMask })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom: Interactive Timeline Tick Ruler */}
      <div className="relative pt-2 z-10">
        <div className="flex items-end justify-between gap-1 px-2 h-6 relative">
          {/* Center Active Indicator Needle */}
          <div
            className="absolute left-1/2 -translate-x-1/2 bottom-0 w-[2px] h-6 rounded-full transition-colors duration-300"
            style={{ background: active.color }}
          />
          {Array.from({ length: 25 }, (_, i) => {
            const isMajor = i % 4 === 0;
            return (
              <span
                key={i}
                className="w-[1px] rounded-full bg-[var(--text-muted)]/40"
                style={{ height: isMajor ? '12px' : '6px' }}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[11px] text-dim mt-1.5 px-1">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="w-3 h-3 text-accent" />
            待办与订阅票根 ({safeIdx + 1}/{items.length})
          </span>
          <button
            type="button"
            onClick={() => openHealthCategory(active.kind)}
            className="text-accent font-medium hover:underline cursor-pointer inline-flex items-center gap-0.5"
          >
            <span>管理全部</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
