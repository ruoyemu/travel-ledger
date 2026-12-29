import { useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';

export const PEEL_THRESHOLD_RATIO = 0.46;

export function buildAccountGradient(hex: string): string {
  return `linear-gradient(135deg, ${hex} 0%, color-mix(in srgb, ${hex} 72%, #111827) 100%)`;
}

/** Peeled-corner protective film icon */
export function PeelCornerIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 4.2A1.8 1.8 0 0 1 4.8 2.4h6.4A1.8 1.8 0 0 1 13 4.2v5.3L9.5 13H4.8A1.8 1.8 0 0 1 3 11.2V4.2Z" />
      <path d="M9.5 13V10.4A.9.9 0 0 1 10.4 9.5H13" />
    </svg>
  );
}

/** Curved die-cut right-edge protective film pull-tab with 3 tactile grip bars (|||) */
export function FilmPullTab({
  accentColor,
  compact = false,
}: {
  accentColor: string;
  compact?: boolean;
}) {
  const fillCol = `color-mix(in srgb, ${accentColor} 20%, #f3f7ff)`;
  const strokeCol = `color-mix(in srgb, ${accentColor} 44%, #a8b7ce)`;
  const gripCol = `color-mix(in srgb, ${accentColor} 58%, #475569)`;

  return (
    <svg
      viewBox="0 0 20 56"
      className={compact ? 'w-[14px] h-[40px] block' : 'w-[18px] h-[52px] block'}
      aria-hidden="true"
    >
      <path
        d="M0 1 C1 11 16 12 16 20 L16 36 C16 44 1 45 0 55 Z"
        fill={fillCol}
        stroke={strokeCol}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <line x1="0.5" y1="3" x2="0.5" y2="53" stroke={fillCol} strokeWidth="2.2" />
      <line x1="5.2" y1="21.5" x2="5.2" y2="34.5" stroke={gripCol} strokeWidth="1.45" strokeLinecap="round" />
      <line x1="8.7" y1="21.5" x2="8.7" y2="34.5" stroke={gripCol} strokeWidth="1.45" strokeLinecap="round" />
      <line x1="12.2" y1="21.5" x2="12.2" y2="34.5" stroke={gripCol} strokeWidth="1.45" strokeLinecap="round" />
    </svg>
  );
}

interface Pt {
  x: number;
  y: number;
}

export interface PeelGeometry {
  active: boolean;
  progress: number;
  width: number;
  height: number;
  ux: number;
  uy: number;
  stuckClipCss: string;
  peeledSvgPts: string;
  reflectedSvgPts: string;
  creaseStart: Pt | null;
  creaseEnd: Pt | null;
  gradStart: Pt;
  gradEnd: Pt;
  shadowEnd: Pt;
  tabReflected: boolean;
  tabPos: Pt;
  tabAngleDeg: number;
}

function makeRoundedRectPoly(w: number, h: number, r: number): Pt[] {
  const rad = Math.min(r, w / 2, h / 2);
  if (rad <= 0.5) {
    return [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ];
  }
  const segs = 4;
  const pts: Pt[] = [];
  const corners = [
    { cx: w - rad, cy: rad, start: -Math.PI / 2, end: 0 },
    { cx: w - rad, cy: h - rad, start: 0, end: Math.PI / 2 },
    { cx: rad, cy: h - rad, start: Math.PI / 2, end: Math.PI },
    { cx: rad, cy: rad, start: Math.PI, end: (3 * Math.PI) / 2 },
  ];
  for (const c of corners) {
    for (let i = 0; i <= segs; i++) {
      const a = c.start + ((c.end - c.start) * i) / segs;
      pts.push({ x: c.cx + Math.cos(a) * rad, y: c.cy + Math.sin(a) * rad });
    }
  }
  return pts;
}

function clipPolygonHalfPlane(poly: Pt[], ux: number, uy: number, c: number, sign: 1 | -1): Pt[] {
  const out: Pt[] = [];
  const n = poly.length;
  if (n === 0) return out;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const da = sign * (a.x * ux + a.y * uy - c);
    const db = sign * (b.x * ux + b.y * uy - c);
    const aIn = da >= -1e-6;
    const bIn = db >= -1e-6;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const denom = da - db;
      if (Math.abs(denom) > 1e-8) {
        const t = da / denom;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
  }
  return out;
}

function reflectAcrossCrease(p: Pt, ux: number, uy: number, c: number): Pt {
  const d = p.x * ux + p.y * uy - c;
  return { x: p.x - 2 * d * ux, y: p.y - 2 * d * uy };
}

function polyToCssClip(pts: Pt[]): string {
  if (pts.length < 3) return 'polygon(0px 0px, 0px 0px, 0px 0px)';
  return `polygon(${pts.map((p) => `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`).join(', ')})`;
}

function polyToSvgPoints(pts: Pt[]): string {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

function computePeelGeometry(
  w: number,
  h: number,
  radius: number,
  ux: number,
  uy: number,
  progress: number
): PeelGeometry {
  if (progress <= 0.002 || w <= 0 || h <= 0) {
    return {
      active: false,
      progress: 0,
      width: w,
      height: h,
      ux: -1,
      uy: 0,
      stuckClipCss: 'none',
      peeledSvgPts: '',
      reflectedSvgPts: '',
      creaseStart: null,
      creaseEnd: null,
      gradStart: { x: 0, y: 0 },
      gradEnd: { x: 1, y: 0 },
      shadowEnd: { x: -1, y: 0 },
      tabReflected: false,
      tabPos: { x: w, y: h / 2 },
      tabAngleDeg: 0,
    };
  }

  const pMin = Math.min(0, w * ux) + Math.min(0, h * uy);
  const pMax = Math.max(0, w * ux) + Math.max(0, h * uy);
  const span = Math.max(1, pMax - pMin);
  const c = pMin + span * progress;

  const basePoly = makeRoundedRectPoly(w, h, radius);
  const stuckPoly = clipPolygonHalfPlane(basePoly, ux, uy, c, 1);
  const peeledPoly = clipPolygonHalfPlane(basePoly, ux, uy, c, -1);
  const reflectedPoly = peeledPoly.map((p) => reflectAcrossCrease(p, ux, uy, c));

  const creasePts = peeledPoly.filter((p) => Math.abs(p.x * ux + p.y * uy - c) < 0.8);
  let creaseStart: Pt | null = null;
  let creaseEnd: Pt | null = null;
  if (creasePts.length >= 2) {
    let minT = Infinity;
    let maxT = -Infinity;
    for (const p of creasePts) {
      const t = -p.x * uy + p.y * ux;
      if (t < minT) {
        minT = t;
        creaseStart = p;
      }
      if (t > maxT) {
        maxT = t;
        creaseEnd = p;
      }
    }
  }

  const mid: Pt =
    creaseStart && creaseEnd
      ? { x: (creaseStart.x + creaseEnd.x) / 2, y: (creaseStart.y + creaseEnd.y) / 2 }
      : { x: w / 2, y: h / 2 };

  let maxDepth = 24;
  for (const p of reflectedPoly) {
    const d = p.x * ux + p.y * uy - c;
    if (d > maxDepth) maxDepth = d;
  }

  const tabOrigin: Pt = { x: w, y: h / 2 };
  const tabSigned = tabOrigin.x * ux + tabOrigin.y * uy - c;
  const tabReflected = tabSigned < 0;
  const tabPos = tabReflected ? reflectAcrossCrease(tabOrigin, ux, uy, c) : tabOrigin;
  const nx = 1 - 2 * ux * ux;
  const ny = -2 * ux * uy;
  const tabAngleDeg = tabReflected ? (Math.atan2(ny, nx) * 180) / Math.PI : 0;

  return {
    active: true,
    progress,
    width: w,
    height: h,
    ux,
    uy,
    stuckClipCss: polyToCssClip(stuckPoly),
    peeledSvgPts: polyToSvgPoints(peeledPoly),
    reflectedSvgPts: polyToSvgPoints(reflectedPoly),
    creaseStart,
    creaseEnd,
    gradStart: mid,
    gradEnd: { x: mid.x + ux * maxDepth, y: mid.y + uy * maxDepth },
    shadowEnd: { x: mid.x - ux * 32, y: mid.y - uy * 32 },
    tabReflected,
    tabPos,
    tabAngleDeg,
  };
}

/** 360° free-angle peel gesture hook with mobile touch-scroll coexistence */
export function useFreePeelGesture(
  covered: boolean,
  radius: number,
  onPeelComplete: () => void,
  opts?: { compact?: boolean }
) {
  const compact = Boolean(opts?.compact);
  const peelThreshold = compact ? 0.28 : PEEL_THRESHOLD_RATIO;
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const [animatingOut, setAnimatingOut] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [peelState, setPeelState] = useState({ ux: -1, uy: 0, progress: 0, w: 320, h: 218 });

  const dragRef = useRef<{
    active: boolean;
    engaged: boolean;
    pointerId: number;
    captureEl: HTMLElement | null;
    startX: number;
    startY: number;
    startTime: number;
    w: number;
    h: number;
    ux: number;
    uy: number;
    progress: number;
    moved: boolean;
  }>({
    active: false,
    engaged: false,
    pointerId: -1,
    captureEl: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    w: 320,
    h: 218,
    ux: -1,
    uy: 0,
    progress: 0,
    moved: false,
  });

  const cancelRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!covered) {
      cancelRaf();
      setAnimatingOut(false);
      setDragging(false);
      setPeelState((prev) => ({ ...prev, progress: 0 }));
    }
    return () => cancelRaf();
  }, [covered, cancelRaf]);

  const animateProgress = useCallback(
    (
      fromP: number,
      toP: number,
      ux: number,
      uy: number,
      w: number,
      h: number,
      durationMs: number,
      onDone?: () => void
    ) => {
      cancelRaf();
      const t0 = performance.now();
      const tick = (now: number) => {
        const rawT = Math.min(1, (now - t0) / durationMs);
        const eased = 1 - Math.pow(1 - rawT, 3);
        const curP = fromP + (toP - fromP) * eased;
        setPeelState({ ux, uy, progress: curP, w, h });
        if (rawT < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          onDone?.();
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [cancelRaf]
  );

  function handlePointerDown(e: PointerEvent<HTMLElement>, immediate = false) {
    if (!covered || animatingOut) return;
    if ((e.target as HTMLElement).closest('button[data-no-peel="true"]')) return;
    cancelRaf();
    const isTouch = e.pointerType === 'touch';
    const engageNow = !isTouch || immediate;
    // Always bind pointer capture to the always-mounted overlay (never the pull-tab which unmounts at >= 96%)
    const capTarget = overlayRef.current || e.currentTarget;
    if (engageNow) {
      e.preventDefault();
      e.stopPropagation();
      try {
        capTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    const rect = containerRef.current?.getBoundingClientRect();
    const w = Math.max(96, rect?.width || 320);
    const h = Math.max(80, rect?.height || 218);
    dragRef.current = {
      active: true,
      engaged: engageNow,
      pointerId: e.pointerId,
      captureEl: engageNow ? capTarget : null,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      w,
      h,
      ux: -1,
      uy: 0,
      progress: 0,
      moved: false,
    };
    if (engageNow) setDragging(true);
  }

  function handlePointerMove(e: PointerEvent<HTMLElement>) {
    const st = dragRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    const dist = Math.hypot(dx, dy);

    if (!st.engaged) {
      if (dist < 10) return;
      if (Math.abs(dx) >= Math.abs(dy) * 1.25) {
        const capTarget = overlayRef.current || e.currentTarget;
        st.engaged = true;
        st.captureEl = capTarget;
        setDragging(true);
        try {
          capTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else {
        st.active = false;
        st.pointerId = -1;
        return;
      }
    }

    if (dist < 4) return;
    st.moved = true;
    const ux = dx / dist;
    const uy = dy / dist;
    st.ux = ux;
    st.uy = uy;

    const rawSpan = Math.abs(st.w * ux) + Math.abs(st.h * uy);
    const span = compact ? Math.min(rawSpan, 140) : rawSpan;
    const responseGain = compact ? 0.78 : 0.62;
    const p = Math.max(0, Math.min(1, (dist * responseGain) / Math.max(80, span)));
    st.progress = p;
    setPeelState({ ux, uy, progress: p, w: st.w, h: st.h });
  }

  function handlePointerEnd(e: PointerEvent<HTMLElement>) {
    const st = dragRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const wasEngaged = st.engaged;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    const dist = Math.hypot(dx, dy);
    const elapsed = Math.max(1, performance.now() - st.startTime);
    const velocity = dist / elapsed;

    const { ux, uy, progress: finalP, w, h, captureEl } = st;
    st.active = false;
    st.engaged = false;
    st.pointerId = -1;
    st.captureEl = null;

    try {
      const capTarget = captureEl || e.currentTarget;
      if (capTarget.hasPointerCapture(e.pointerId)) {
        capTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setDragging(false);

    if (!wasEngaged) {
      setPeelState((prev) => ({ ...prev, progress: 0 }));
      return;
    }

    if (finalP >= peelThreshold || (finalP >= (compact ? 0.16 : 0.24) && velocity > (compact ? 0.45 : 0.68))) {
      setAnimatingOut(true);
      animateProgress(finalP, 1.06, ux, uy, w, h, 240, () => {
        setAnimatingOut(false);
        setPeelState((prev) => ({ ...prev, progress: 0 }));
        onPeelComplete();
      });
    } else if (finalP > 0.005) {
      animateProgress(finalP, 0, ux, uy, w, h, 210);
    } else {
      setPeelState((prev) => ({ ...prev, progress: 0 }));
    }
  }

  const geometry = useMemo(
    () =>
      computePeelGeometry(
        peelState.w,
        peelState.h,
        radius,
        peelState.ux,
        peelState.uy,
        peelState.progress
      ),
    [peelState, radius]
  );

  return {
    containerRef,
    overlayRef,
    geometry,
    dragging,
    animatingOut,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
  };
}

/** SVG overlay rendering the folded-back translucent plastic curl + crease cast shadow */
export function PeelCurlSvg({
  geometry,
  accentColor,
}: {
  geometry: PeelGeometry;
  accentColor: string;
}) {
  const uid = useId().replace(/:/g, '');
  if (!geometry.active || !geometry.reflectedSvgPts) return null;

  const fadeOut = geometry.progress > 0.92 ? Math.max(0, 1 - (geometry.progress - 0.92) / 0.14) : 1;

  return (
    <svg
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      className="pointer-events-none absolute inset-0 w-full h-full z-30 overflow-visible"
      style={{ opacity: fadeOut }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`sh_${uid}`}
          gradientUnits="userSpaceOnUse"
          x1={geometry.gradStart.x}
          y1={geometry.gradStart.y}
          x2={geometry.shadowEnd.x}
          y2={geometry.shadowEnd.y}
        >
          <stop offset="0%" stopColor="#0f172a" stopOpacity="0.28" />
          <stop offset="45%" stopColor="#0f172a" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </linearGradient>

        <linearGradient
          id={`fl_${uid}`}
          gradientUnits="userSpaceOnUse"
          x1={geometry.gradStart.x}
          y1={geometry.gradStart.y}
          x2={geometry.gradEnd.x}
          y2={geometry.gradEnd.y}
        >
          <stop offset="0%" stopColor="#cbd5e1" stopOpacity="0.96" />
          <stop offset="10%" stopColor="#ffffff" stopOpacity="0.96" />
          <stop offset="48%" stopColor="#f1f5fb" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.72" />
        </linearGradient>

        <linearGradient
          id={`tn_${uid}`}
          gradientUnits="userSpaceOnUse"
          x1={geometry.gradStart.x}
          y1={geometry.gradStart.y}
          x2={geometry.gradEnd.x}
          y2={geometry.gradEnd.y}
        >
          <stop offset="0%" style={{ stopColor: accentColor, stopOpacity: 0.18 }} />
          <stop offset="65%" style={{ stopColor: accentColor, stopOpacity: 0.09 }} />
          <stop offset="100%" style={{ stopColor: accentColor, stopOpacity: 0.04 }} />
        </linearGradient>

        <filter id={`ds_${uid}`} x="-35%" y="-35%" width="170%" height="170%">
          <feDropShadow
            dx={(geometry.ux * 6).toFixed(1)}
            dy={(geometry.uy * 6).toFixed(1)}
            stdDeviation="6"
            floodColor="#0f172a"
            floodOpacity="0.22"
          />
        </filter>
      </defs>

      {geometry.peeledSvgPts && <polygon points={geometry.peeledSvgPts} fill={`url(#sh_${uid})`} />}

      <g filter={`url(#ds_${uid})`}>
        <polygon points={geometry.reflectedSvgPts} fill={`url(#fl_${uid})`} />
        <polygon
          points={geometry.reflectedSvgPts}
          fill={`url(#tn_${uid})`}
          stroke="rgba(255,255,255,0.86)"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      </g>

      {geometry.creaseStart && geometry.creaseEnd && (
        <line
          x1={geometry.creaseStart.x}
          y1={geometry.creaseStart.y}
          x2={geometry.creaseEnd.x}
          y2={geometry.creaseEnd.y}
          stroke="rgba(255,255,255,0.92)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
