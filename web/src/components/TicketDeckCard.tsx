import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Repeat, Ticket } from 'lucide-react';
import type { CurrencyCode } from '../../../shared/types';
import { useApp } from '../context/AppContext';
import { daysBetweenIso, fmtCents, todayIso } from '../utils/format';
import { isValidIsoDate } from '../utils/ledgerMath';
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
const CARD_STEP_PX = 88;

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

  // Continuous floating-point card position (unbounded, wraps circularly around items.length)
  const [deckPos, setDeckPos] = useState(0);
  const posRef = useRef(0);
  const animRafRef = useRef<number | null>(null);
  const suppressCardClickRef = useRef(false);

  const swipeRef = useRef<{
    active: boolean;
    locked: 'x' | 'y' | null;
    pointerId: number;
    startX: number;
    startY: number;
    startPos: number;
    samples: Array<{ t: number; x: number }>;
  }>({
    active: false,
    locked: null,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startPos: 0,
    samples: [],
  });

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
        daysLeft: isValidIsoDate(p.targetDate) ? daysBetweenIso(today, p.targetDate) : 0,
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
      daysLeft: isValidIsoDate(s.nextDate) ? daysBetweenIso(today, s.nextDate) : 0,
      amountCents: s.amountCents,
      displayCents: convertToDisplay(s.amountCents, s.currency),
      currency: s.currency,
      color: s.color || '#6366f1',
    }));

    return [...planItems, ...subItems].sort((a, b) => a.daysLeft - b.daysLeft);
  }, [plannedExpenses, subscriptions, convertToDisplay, today]);

  const stopAnimation = useCallback(() => {
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
  }, []);

  useEffect(() => () => stopAnimation(), [stopAnimation]);

  const animateToTarget = useCallback(
    (targetPos: number, durationMs = 240) => {
      stopAnimation();
      const fromPos = posRef.current;
      const delta = targetPos - fromPos;
      if (Math.abs(delta) < 0.001) {
        posRef.current = targetPos;
        setDeckPos(targetPos);
        return;
      }
      const startTime = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        const next = fromPos + delta * eased;
        posRef.current = next;
        setDeckPos(next);
        if (progress < 1) {
          animRafRef.current = requestAnimationFrame(tick);
        } else {
          animRafRef.current = null;
        }
      };
      animRafRef.current = requestAnimationFrame(tick);
    },
    [stopAnimation]
  );

  const startInertiaAndSnap = useCallback(
    (initialVelCardsPerMs: number) => {
      stopAnimation();
      let vel = Math.max(-0.022, Math.min(0.022, initialVelCardsPerMs));
      let lastTime = performance.now();

      if (Math.abs(vel) < 0.0012) {
        animateToTarget(Math.round(posRef.current), 200);
        return;
      }

      const tick = (now: number) => {
        const dt = Math.min(34, Math.max(1, now - lastTime));
        lastTime = now;

        posRef.current += vel * dt;
        setDeckPos(posRef.current);

        // Smooth exponential deceleration so one flick glides continuously through multiple cards
        vel *= Math.pow(0.925, dt / 16.67);

        if (Math.abs(vel) > 0.00065) {
          animRafRef.current = requestAnimationFrame(tick);
        } else {
          animRafRef.current = null;
          const biasedTarget = Math.round(posRef.current + Math.sign(vel) * 0.18);
          animateToTarget(biasedTarget, 220);
        }
      };
      animRafRef.current = requestAnimationFrame(tick);
    },
    [animateToTarget, stopAnimation]
  );

  if (items.length === 0) return null;

  const n = items.length;
  const safeIdx = ((Math.round(deckPos) % n) + n) % n;
  const active = items[safeIdx];
  const validActiveDate = isValidIsoDate(active.date);
  const targetDateObj = validActiveDate ? new Date(`${active.date}T00:00:00`) : null;
  const dateReadable = targetDateObj
    ? `${WEEKDAYS[targetDateObj.getDay()]} · ${targetDateObj.getMonth() + 1}月${targetDateObj.getDate()}日`
    : '日期待定';

  const step = (delta: number) => {
    animateToTarget(Math.round(posRef.current) + delta, 240);
  };

  const handleDeckPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (n <= 1) return;
    stopAnimation();
    const now = performance.now();
    swipeRef.current = {
      active: true,
      locked: null,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPos: posRef.current,
      samples: [{ t: now, x: e.clientX }],
    };
  };

  const handleDeckPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = swipeRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;

    if (!st.locked) {
      if (Math.hypot(dx, dy) < 6) return;
      if (Math.abs(dx) >= Math.abs(dy) * 1.05) {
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
      const nextPos = st.startPos - dx / CARD_STEP_PX;
      posRef.current = nextPos;
      setDeckPos(nextPos);

      const now = performance.now();
      st.samples.push({ t: now, x: e.clientX });
      while (st.samples.length > 2 && now - st.samples[0].t > 95) {
        st.samples.shift();
      }
    }
  };

  const handleDeckPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = swipeRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const lockedX = st.locked === 'x';
    const samples = st.samples;

    st.active = false;
    st.locked = null;
    st.pointerId = -1;
    st.samples = [];

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (lockedX) {
      suppressCardClickRef.current = true;
      window.setTimeout(() => {
        suppressCardClickRef.current = false;
      }, 90);

      let velCardsPerMs = 0;
      if (samples.length >= 2) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dt = Math.max(12, last.t - first.t);
        velCardsPerMs = -(last.x - first.x) / CARD_STEP_PX / dt;
      }
      startInertiaAndSnap(velCardsPerMs);
    }
  };

  const modPos = ((deckPos % n) + n) % n;

  return (
    <div className="glass-card relative rounded-[22px] overflow-hidden p-5 sm:p-6 flex flex-col justify-between min-h-[322px]">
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

      {/* Center: Continuous Circular Fanned Ticket Deck */}
      <div
        onPointerDown={handleDeckPointerDown}
        onPointerMove={handleDeckPointerMove}
        onPointerUp={handleDeckPointerEnd}
        onPointerCancel={handleDeckPointerEnd}
        className="relative h-[196px] my-3 flex items-center justify-center select-none touch-pan-y cursor-grab active:cursor-grabbing"
      >
        {items.map((item, idx) => {
          let offset = idx - modPos;
          if (n > 1) {
            if (offset > n / 2) offset -= n;
            if (offset < -n / 2) offset += n;
          }
          const absOff = Math.abs(offset);
          if (absOff > 2.55) return null;

          const isCenter = absOff < 0.35;
          const translateX = offset * 66;
          const translateY = absOff * 8;
          const rotateDeg = offset * 8.2;
          const scale = Math.max(0.8, 1 - absOff * 0.085);
          const zIndex = Math.round(30 - absOff * 10);
          let opacity = absOff <= 2 ? Math.max(0.56, 1 - absOff * 0.2) : Math.max(0, 0.6 - (absOff - 2) * 1.1);
          if (n > 1 && n <= 4) {
            const halfN = n / 2;
            const seamFade = Math.max(0, Math.min(1, (halfN - absOff) / 0.35));
            opacity *= seamFade;
          }
          const bodyOpacity = Math.max(0, Math.min(1, 1 - absOff * 1.45));
          const borderCol = `color-mix(in srgb, ${item.color} 38%, var(--card-border))`;

          const cardStyle = {
            transform: `translate3d(${translateX.toFixed(1)}px, ${translateY.toFixed(1)}px, 0) rotate(${rotateDeg.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
            transition: 'none',
            willChange: 'transform',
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
                else animateToTarget(posRef.current + offset, 240);
              }}
              style={cardStyle}
              className="ticket-stub laser-ticket-surface absolute w-[224px] sm:w-[248px] rounded-[18px] border overflow-hidden text-center cursor-pointer"
            >
              <TicketPaperTexture />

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

              <div className="relative z-10 px-4 pt-3 pb-3" style={{ opacity: bodyOpacity }}>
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
                  {(isValidIsoDate(item.date) ? item.date.slice(5) : '--')} · {item.subtitle}
                </div>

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
        <div className="flex items-end justify-between gap-1 px-2 h-6 relative overflow-hidden">
          <div
            className="absolute left-1/2 -translate-x-1/2 bottom-0 w-[2px] h-6 rounded-full transition-colors duration-300"
            style={{ background: active.color }}
          />
          {Array.from({ length: 25 }, (_, i) => {
            const shifted = ((i + Math.round(deckPos * 2)) % 4 + 4) % 4 === 0;
            return (
              <span
                key={i}
                className="w-[1px] rounded-full bg-[var(--text-muted)]/40 transition-[height] duration-150"
                style={{ height: shifted ? '12px' : '6px' }}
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
