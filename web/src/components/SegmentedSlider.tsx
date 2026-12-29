import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  title?: string;
}

type SliderVariant = 'card' | 'solid' | 'glass-dark';

interface ButtonMetric {
  left: number;
  width: number;
  center: number;
}

export function SegmentedSlider<T extends string>({
  options,
  value,
  onChange,
  variant = 'card',
  className = '',
  buttonClassName = '',
  ariaLabel,
}: {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  variant?: SliderVariant;
  className?: string;
  buttonClassName?: string;
  ariaLabel?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const metricsRef = useRef<ButtonMetric[]>([]);
  const [ready, setReady] = useState(false);
  const [dragging, setDragging] = useState(false);
  const suppressClickRef = useRef(false);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
    lastValue: T;
    grabOffset: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    moved: false,
    lastValue: value,
    grabOffset: 0,
  });

  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const optionsKey = options.map((o) => o.value).join('|');
  const optionsCount = options.length;

  const measureAndSync = useCallback(
    (snap = true) => {
      const container = containerRef.current;
      const pill = pillRef.current;
      if (!container || !pill) return;

      const metrics: ButtonMetric[] = Array.from({ length: optionsCount }, (_, i) => {
        const el = btnRefs.current[i];
        if (!el) return { left: 0, width: 0, center: 0 };
        const left = el.offsetLeft;
        const width = el.offsetWidth;
        return { left, width, center: left + width / 2 };
      });
      metricsRef.current = metrics;

      const cur = metrics[activeIdx];
      if (!cur || cur.width <= 0) return;
      if (snap && !dragRef.current.moved) {
        pill.style.transform = `translate3d(${cur.left}px, 0, 0)`;
        pill.style.width = `${cur.width}px`;
      }
      setReady(true);
    },
    [optionsKey, optionsCount, activeIdx]
  );

  useLayoutEffect(() => {
    measureAndSync(true);
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureAndSync(true));
    ro.observe(container);
    return () => ro.disconnect();
  }, [measureAndSync]);

  const interpolateMetric = (centerX: number): { left: number; width: number; index: number } => {
    const metrics = metricsRef.current;
    if (metrics.length === 0) return { left: 0, width: 0, index: 0 };
    if (metrics.length === 1) return { left: metrics[0].left, width: metrics[0].width, index: 0 };

    const first = metrics[0];
    const last = metrics[metrics.length - 1];
    const clampedCenter = Math.max(first.center, Math.min(last.center, centerX));

    let nearestIdx = 0;
    let nearestDist = Infinity;
    for (let i = 0; i < metrics.length; i += 1) {
      const d = Math.abs(metrics[i].center - clampedCenter);
      if (d < nearestDist) {
        nearestDist = d;
        nearestIdx = i;
      }
    }

    for (let i = 0; i < metrics.length - 1; i += 1) {
      const a = metrics[i];
      const b = metrics[i + 1];
      if (clampedCenter >= a.center && clampedCenter <= b.center) {
        const span = Math.max(1, b.center - a.center);
        const t = (clampedCenter - a.center) / span;
        return {
          left: a.left + (b.left - a.left) * t,
          width: a.width + (b.width - a.width) * t,
          index: nearestIdx,
        };
      }
    }

    const m = metrics[nearestIdx];
    return { left: m.left, width: m.width, index: nearestIdx };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (options.length < 2) return;
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const cur = metricsRef.current[activeIdx];
    const grabOffset =
      cur && localX >= cur.left && localX <= cur.left + cur.width ? localX - cur.center : 0;

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      lastValue: value,
      grabOffset,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;

    if (!st.moved) {
      if (Math.abs(dx) < 5) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        st.active = false;
        st.pointerId = -1;
        return;
      }
      st.moved = true;
      setDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    const localX = e.clientX - container.getBoundingClientRect().left;
    const targetCenter = localX - st.grabOffset;
    const pos = interpolateMetric(targetCenter);
    pill.style.transform = `translate3d(${pos.left}px, 0, 0)`;
    pill.style.width = `${pos.width}px`;

    const nextOpt = options[pos.index];
    if (nextOpt && nextOpt.value !== st.lastValue) {
      st.lastValue = nextOpt.value;
      onChange(nextOpt.value);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(6);
        } catch {
          // ignore
        }
      }
    }
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const hadMoved = st.moved;
    const finalValue = st.lastValue;
    st.active = false;
    st.moved = false;
    st.pointerId = -1;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setDragging(false);
    if (hadMoved) {
      const idx = Math.max(
        0,
        options.findIndex((o) => o.value === finalValue)
      );
      const pill = pillRef.current;
      const m = metricsRef.current[idx];
      if (pill && m) {
        pill.style.transform = `translate3d(${m.left}px, 0, 0)`;
        pill.style.width = `${m.width}px`;
      }
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 90);
    }
  };

  const trackClass =
    variant === 'glass-dark'
      ? 'relative p-1 rounded-full bg-black/20 backdrop-blur-md'
      : 'segmented-track relative';

  const pillClass =
    variant === 'glass-dark'
      ? 'bg-white rounded-full shadow-sm'
      : variant === 'solid'
        ? 'bg-[var(--accent)] rounded-[9px] shadow-[0_4px_12px_var(--accent-glow)]'
        : 'bg-[rgba(var(--card-rgb),1)] rounded-[9px] shadow-[0_2px_8px_rgba(40,38,34,0.08)]';

  const activeTextClass =
    variant === 'glass-dark'
      ? 'text-[#282622] font-semibold'
      : variant === 'solid'
        ? 'text-[var(--on-accent)] font-semibold'
        : 'text-[var(--accent)] font-semibold';

  const inactiveTextClass =
    variant === 'glass-dark'
      ? 'text-white/80 hover:text-white'
      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]';

  const insetY = variant === 'glass-dark' ? 'top-1 bottom-1' : 'top-[3px] bottom-[3px]';

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className={`${trackClass} touch-pan-y select-none ${className}`}
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 ${insetY} ${pillClass} ${
          ready ? 'opacity-100' : 'opacity-0'
        } ${dragging ? 'transition-none' : 'transition-[transform,width,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'}`}
      />
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            title={opt.title}
            onClick={() => {
              if (suppressClickRef.current) return;
              if (opt.value !== value) onChange(opt.value);
            }}
            className={`relative z-10 cursor-pointer transition-colors duration-150 ${
              variant === 'glass-dark' ? 'rounded-full' : 'rounded-[9px]'
            } ${active ? activeTextClass : inactiveTextClass} ${buttonClassName}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
