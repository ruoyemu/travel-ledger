import { useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  Eye,
  Plus,
  RefreshCw,
  Scale,
} from 'lucide-react';
import {
  CURRENCY_SYMBOLS,
  type AccountItem,
  type CurrencyCode,
} from '../../../shared/types';
import { api } from '../api/client';
import { CurrencySwitcherButton, CurrencySwitcherPanel } from '../components/CurrencySwitcherPanel';
import { useApp } from '../context/AppContext';
import { fmtCents, getCrossRate } from '../utils/format';
import { DynamicIcon } from '../utils/icons';

function buildAccountGradient(hex: string): string {
  return `linear-gradient(135deg, ${hex} 0%, color-mix(in srgb, ${hex} 72%, #111827) 100%)`;
}

/** Peeled-corner protective film icon matching the reference card aesthetic */
function PeelCornerIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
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
function FilmPullTab({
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

/* ============================================================================
   360° Free-Angle Rounded-Corner Peel-Off Geometry Engine (任意方向自由撕膜)
   ============================================================================ */

interface Pt {
  x: number;
  y: number;
}

/** Generate a smooth rounded-rectangle polygon so even diagonally peeled corners stay rounded */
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
  const corners: Array<{ cx: number; cy: number; start: number; end: number }> = [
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

/** Sutherland-Hodgman half-plane clip: keeps points where sign * (p·u - c) >= 0 */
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

/** Reflect a point across the crease line p·u = c */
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

interface PeelGeometry {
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
  // Allow progress up to 1.08 during fly-off so the entire film cleanly leaves the card
  const c = pMin + span * progress;

  const basePoly = makeRoundedRectPoly(w, h, radius);
  const stuckPoly = clipPolygonHalfPlane(basePoly, ux, uy, c, 1);
  const peeledPoly = clipPolygonHalfPlane(basePoly, ux, uy, c, -1);
  const reflectedPoly = peeledPoly.map((p) => reflectAcrossCrease(p, ux, uy, c));

  // Find endpoints of the crease segment (vertices where |p·u - c| < 0.6)
  const creasePts = peeledPoly.filter((p) => Math.abs(p.x * ux + p.y * uy - c) < 0.8);
  let creaseStart: Pt | null = null;
  let creaseEnd: Pt | null = null;
  if (creasePts.length >= 2) {
    // Pick the two furthest points along the crease tangent (-uy, ux)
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

  // Furthest depth of reflected flap along +u
  let maxDepth = 24;
  for (const p of reflectedPoly) {
    const d = p.x * ux + p.y * uy - c;
    if (d > maxDepth) maxDepth = d;
  }

  const gradStart = mid;
  const gradEnd = { x: mid.x + ux * maxDepth, y: mid.y + uy * maxDepth };
  const shadowEnd = { x: mid.x - ux * 32, y: mid.y - uy * 32 };

  // Right-edge pull-tab attachment at (w, h/2)
  const tabOrigin: Pt = { x: w, y: h / 2 };
  const tabSigned = tabOrigin.x * ux + tabOrigin.y * uy - c;
  const tabReflected = tabSigned < 0;
  const tabPos = tabReflected ? reflectAcrossCrease(tabOrigin, ux, uy, c) : tabOrigin;
  // Reflect right-edge outward normal (1, 0) across crease line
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
    gradStart,
    gradEnd,
    shadowEnd,
    tabReflected,
    tabPos,
    tabAngleDeg,
  };
}

const PEEL_THRESHOLD_RATIO = 0.4;

/** Full 360° free-angle peel gesture hook with smooth rAF spring-back & fly-off */
function useFreePeelGesture(covered: boolean, radius: number, onPeelComplete: () => void) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const [animatingOut, setAnimatingOut] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [peelState, setPeelState] = useState<{
    ux: number;
    uy: number;
    progress: number;
    w: number;
    h: number;
  }>({ ux: -1, uy: 0, progress: 0, w: 320, h: 218 });

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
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
    pointerId: -1,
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
        // Smooth cubic ease-out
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

  function handlePointerDown(e: PointerEvent<HTMLElement>) {
    if (!covered || animatingOut) return;
    if ((e.target as HTMLElement).closest('button[data-no-peel="true"]')) return;
    cancelRaf();
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = containerRef.current?.getBoundingClientRect();
    const w = Math.max(110, rect?.width || 320);
    const h = Math.max(88, rect?.height || 218);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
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
    setDragging(true);
  }

  function handlePointerMove(e: PointerEvent<HTMLElement>) {
    const st = dragRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) return;

    st.moved = true;
    const ux = dx / dist;
    const uy = dy / dist;
    st.ux = ux;
    st.uy = uy;

    // Effective span of the card along the current drag angle
    const span = Math.abs(st.w * ux) + Math.abs(st.h * uy);
    // Crease travels ~0.62 of pointer travel (natural 1:1.6 peel response)
    const p = Math.max(0, Math.min(1, (dist * 0.68) / Math.max(72, span)));
    st.progress = p;
    setPeelState({ ux, uy, progress: p, w: st.w, h: st.h });
  }

  function handlePointerEnd(e: PointerEvent<HTMLElement>) {
    const st = dragRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    const dist = Math.hypot(dx, dy);
    const elapsed = Math.max(1, performance.now() - st.startTime);
    const velocity = dist / elapsed; // px per ms

    const { ux, uy, progress: finalP, w, h } = st;
    st.active = false;
    st.pointerId = -1;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);

    // Peel off cleanly if pulled past 40% OR brisk flick in ANY direction
    if (finalP >= PEEL_THRESHOLD_RATIO || (finalP >= 0.16 && velocity > 0.5)) {
      setAnimatingOut(true);
      animateProgress(finalP, 1.06, ux, uy, w, h, 240, () => {
        setAnimatingOut(false);
        setPeelState((prev) => ({ ...prev, progress: 0 }));
        onPeelComplete();
      });
    } else if (finalP > 0.005) {
      // Smoothly lay back down flat onto the card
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
    geometry,
    dragging,
    animatingOut,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
  };
}

/** SVG overlay rendering the real 360° folded-back translucent plastic curl + crease cast shadow */
function PeelCurlSvg({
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
        {/* Soft cast shadow on newly revealed card right behind the peeling crease */}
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

        {/* Pearlescent glossy underside of the curled protective film */}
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

        {/* Subtle tint veil matching the account color on the curled film back */}
        <linearGradient
          id={`tn_${uid}`}
          gradientUnits="userSpaceOnUse"
          x1={geometry.gradStart.x}
          y1={geometry.gradStart.y}
          x2={geometry.gradEnd.x}
          y2={geometry.gradEnd.y}
        >
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.18" />
          <stop offset="65%" stopColor={accentColor} stopOpacity="0.09" />
          <stop offset="100%" stopColor={accentColor} stopOpacity="0.04" />
        </linearGradient>

        {/* Floating shadow cast by the curled flap onto the card */}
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

      {/* 1. Shadow on the newly uncovered card surface behind the crease */}
      {geometry.peeledSvgPts && (
        <polygon points={geometry.peeledSvgPts} fill={`url(#sh_${uid})`} />
      )}

      {/* 2. Reflected curled-back translucent plastic film flap */}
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

      {/* 3. Crisp specular highlight right along the fold crease */}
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

/** Compact Whole-Cell Free-Angle Peel-Off Film for the Total Net Worth KPI Cell */
function PeelFilmKpiCell({
  covered,
  accentColor,
  revealedCount,
  totalCount,
  onRevealAll,
  children,
}: {
  covered: boolean;
  accentColor: string;
  revealedCount: number;
  totalCount: number;
  onRevealAll: () => void;
  children: ReactNode;
}) {
  const {
    containerRef,
    geometry,
    animatingOut,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
  } = useFreePeelGesture(covered, 0, onRevealAll);

  const showFilm = covered || animatingOut;
  const filmBg = `linear-gradient(135deg, color-mix(in srgb, ${accentColor} 14%, #fcf9f5) 0%, color-mix(in srgb, ${accentColor} 22%, #f4ede5) 100%)`;
  const pillBg = `color-mix(in srgb, ${accentColor} 16%, rgba(255, 255, 255, 0.78))`;
  const pillBorder = `color-mix(in srgb, ${accentColor} 38%, rgba(180, 160, 145, 0.55))`;
  const inkColor = `color-mix(in srgb, ${accentColor} 68%, #2c241e)`;

  return (
    <div ref={containerRef} className="relative min-w-0 h-full overflow-hidden">
      {/* Underlying Vibrant Revealed KPI Cell */}
      {children}

      {/* Free-Angle Protective Peel-Off Film Layer */}
      {showFilm && (
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          aria-label="任意方向滑动撕膜查看总资产"
          title="按住向任意方向滑动即可撕开保护膜查看总资产"
          className="absolute inset-0 z-20 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          {/* Opaque Frosted Film Sheet (Zero Bleed-Through) */}
          <div
            style={{
              background: filmBg,
              clipPath: geometry.active ? geometry.stuckClipCss : undefined,
            }}
            className="absolute inset-0 px-3 py-3.5 sm:px-5 sm:py-4 md:px-6 md:py-5 flex flex-col justify-between overflow-hidden"
          >
            <div
              aria-hidden="true"
              style={{ backgroundPosition: `${(geometry.progress * 60).toFixed(1)}% 0%` }}
              className="peel-film-sheen pointer-events-none absolute inset-0"
            />

            <div className="relative z-10 flex items-center justify-between gap-1 text-[11px] sm:text-xs font-semibold" style={{ color: inkColor }}>
              <span className="truncate inline-flex items-center gap-1">
                <span>总资产折合</span>
                <PeelCornerIcon className="w-3 h-3 opacity-75 shrink-0" />
              </span>
              <span className="hidden sm:inline text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 tabular-nums shrink-0">
                {revealedCount}/{totalCount}
              </span>
            </div>

            <div className="relative z-10 my-1.5 pr-3">
              <div
                style={{
                  background: pillBg,
                  borderColor: pillBorder,
                  color: inkColor,
                }}
                className="inline-flex items-center gap-1 px-2 sm:px-3 py-1 sm:py-1.5 rounded-[10px] border text-[10.5px] sm:text-xs font-semibold whitespace-nowrap max-w-full"
              >
                <PeelCornerIcon className="w-3 h-3 shrink-0" />
                <span className="truncate">滑动撕膜</span>
              </div>
            </div>

            <div className="relative z-10 hidden sm:block text-[11px] opacity-70 truncate" style={{ color: inkColor }}>
              任意方向皆可撕开
            </div>
          </div>

          {/* Real 360° Folded-Back Plastic Curl + Crease Shadow */}
          <PeelCurlSvg geometry={geometry} accentColor={accentColor} />

          {/* Compact Right-Edge Pull Tab (|||) that flips along with the peeled flap */}
          {geometry.progress < 0.96 && (
            <div
              style={{
                left: `${(geometry.active ? geometry.tabPos.x : geometry.width) - 12}px`,
                top: `${geometry.active ? geometry.tabPos.y : geometry.height / 2}px`,
                transform: `translate(0, -50%) rotate(${geometry.tabAngleDeg.toFixed(1)}deg)`,
                transformOrigin: '0% 50%',
                opacity: geometry.progress > 0.85 ? Math.max(0, 1 - (geometry.progress - 0.85) / 0.12) : 1,
              }}
              className="pointer-events-none absolute z-30"
            >
              <FilmPullTab accentColor={accentColor} compact />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Whole-Card 360° Free-Angle Peel-Off Protective Film Card (怎么撕都可以!) */
function PeelFilmAccountCard({
  acc,
  displayCurrency,
  displayEqCents,
  isRevealed,
  onReveal,
  onCover,
  onTransfer,
  onCalibrate,
}: {
  acc: AccountItem;
  displayCurrency: CurrencyCode;
  displayEqCents: number;
  isRevealed: boolean;
  onReveal: () => void;
  onCover: () => void;
  onTransfer: () => void;
  onCalibrate: () => void;
}) {
  const {
    containerRef,
    geometry,
    dragging,
    animatingOut,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
  } = useFreePeelGesture(!isRevealed, 24, onReveal);

  const showFilm = !isRevealed || animatingOut;

  // 100% opaque pastel frosted film -> zero ghost bleed-through of underlying digits!
  const filmBg = `linear-gradient(135deg, color-mix(in srgb, ${acc.color} 11%, #fafcff) 0%, color-mix(in srgb, ${acc.color} 19%, #eef4fc) 100%)`;
  const filmBorder = `color-mix(in srgb, ${acc.color} 38%, #a6b4cc)`;
  const pillBg = `color-mix(in srgb, ${acc.color} 16%, #ffffff)`;
  const pillBorder = `color-mix(in srgb, ${acc.color} 42%, #9aaac8)`;
  const titleInk = `color-mix(in srgb, ${acc.color} 26%, #1e293b)`;
  const subInk = `color-mix(in srgb, ${acc.color} 44%, #475569)`;
  const actionInk = `color-mix(in srgb, ${acc.color} 72%, #1e293b)`;

  return (
    <div
      ref={containerRef}
      className={`relative ${dragging || animatingOut ? 'z-30' : 'z-0'}`}
    >
      {/* ==================== UNDERLYING VIBRANT REVEALED ACCOUNT CARD ==================== */}
      <div
        className="wallet-card rounded-[24px] p-5 sm:p-6 text-white min-h-[218px] flex flex-col justify-between relative"
        style={{ background: buildAccountGradient(acc.color) }}
      >
        {/* Top Row: Icon + Account Name + Currency Pill */}
        <div className="flex items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-[12px] bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
              <DynamicIcon name={acc.icon} className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="text-base font-bold truncate">{acc.name}</div>
              <div className="text-[11px] text-white/75">{acc.type}</div>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/18 backdrop-blur-md shrink-0">
            {acc.currency}
          </span>
        </div>

        {/* Middle Row: Crisp Real Balance + Re-Apply Protective Film Button */}
        <div className="relative z-10 my-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs text-white/75 inline-flex items-center gap-1.5">
              <span>余额</span>
            </div>
            <div className="mt-1.5 min-h-[44px] flex items-center">
              <div className="text-3xl sm:text-[34px] font-bold tabular-nums tracking-tight leading-none whitespace-nowrap">
                {fmtCents(acc.balanceCents, acc.currency, { masked: false })}
              </div>
            </div>
          </div>

          {isRevealed && (
            <button
              type="button"
              onClick={onCover}
              className="pressable shrink-0 px-3 py-1.5 rounded-[11px] bg-black/22 hover:bg-black/34 border border-white/25 backdrop-blur-md text-xs font-semibold text-white inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              title="重新贴上防偷窥保护膜"
            >
              <PeelCornerIcon className="w-3.5 h-3.5 text-white/90" />
              <span>贴膜</span>
            </button>
          )}
        </div>

        {/* Bottom Row: Converted Equivalent (when currency differs from global displayCurrency) + Per-Account Actions */}
        <div className="relative z-10 pt-3 border-t border-white/16 flex items-center justify-between gap-2.5">
          <div className="text-xs text-white/80 tabular-nums truncate">
            {acc.currency !== displayCurrency
              ? `≈ ${fmtCents(displayEqCents, displayCurrency, { masked: false })}`
              : ''}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onTransfer}
              className="pressable px-3.5 py-1.5 rounded-[10px] bg-white/18 hover:bg-white/28 backdrop-blur-md text-xs font-semibold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>转账</span>
            </button>
            <button
              type="button"
              onClick={onCalibrate}
              className="pressable px-3.5 py-1.5 rounded-[10px] bg-white/18 hover:bg-white/28 backdrop-blur-md text-xs font-semibold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>调余额</span>
            </button>
          </div>
        </div>
      </div>

      {/* ==================== WHOLE-CARD 360° FREE-ANGLE PEEL-OFF PROTECTIVE FILM ==================== */}
      {showFilm && (
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          role="slider"
          aria-label={`${acc.name} 防偷窥保护膜：按住向任意方向滑动撕膜查看余额`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(geometry.progress * 100)}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onReveal();
            }
          }}
          title="按住膜面或右侧小提手，向任意方向滑动即可自由撕膜"
          className="absolute inset-0 z-20 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          {/* Stuck Unpeeled Protective Film Sheet (Clipped Along Live Drag Angle!) */}
          <div
            style={{
              background: filmBg,
              borderColor: filmBorder,
              clipPath: geometry.active ? geometry.stuckClipCss : undefined,
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 8px 22px -6px rgba(30, 41, 59, 0.12)',
            }}
            className="absolute inset-0 rounded-[24px] border-[1.25px] p-5 sm:p-6 flex flex-col justify-between overflow-hidden"
          >
            {/* Diagonal Glossy Plastic Sheen Streaks */}
            <div
              aria-hidden="true"
              style={{ backgroundPosition: `${(geometry.progress * 70).toFixed(1)}% 0%` }}
              className="peel-film-sheen pointer-events-none absolute inset-0"
            />

            {/* Top Row on Film: Icon + Name (left) & Type (right) */}
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm ring-2 ring-white/80"
                  style={{ background: acc.color }}
                >
                  <DynamicIcon name={acc.icon} className="w-5 h-5" />
                </span>
                <div className="text-[19px] font-bold tracking-tight truncate" style={{ color: titleInk }}>
                  {acc.name}
                </div>
              </div>
              <span className="text-sm font-medium shrink-0" style={{ color: subInk }}>
                {acc.type}
              </span>
            </div>

            {/* Middle Row: 余额 + Peel-Corner Icon & 「滑动撕膜查看余额」 Pill */}
            <div className="relative z-10 my-3 space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: subInk }}>
                <span>余额</span>
                <PeelCornerIcon className="w-4 h-4 opacity-75" />
              </div>

              <div>
                <div
                  style={{
                    background: pillBg,
                    borderColor: pillBorder,
                    color: actionInk,
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-[14px] border text-sm font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]"
                >
                  <PeelCornerIcon className="w-4 h-4 shrink-0" />
                  <span>
                    {geometry.progress >= PEEL_THRESHOLD_RATIO ? '松手撕开保护膜' : '任意方向滑动撕膜'}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Row: Currency Pill & Live Peel Progress */}
            <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-medium" style={{ color: subInk }}>
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full"
                style={{ background: `color-mix(in srgb, ${acc.color} 11%, rgba(255,255,255,0.75))` }}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: acc.color }} />
                <span>{acc.currency} 账户</span>
              </span>

              <span className="opacity-75 tabular-nums">
                {geometry.progress > 0.03 ? `已撕开 ${Math.min(100, Math.round(geometry.progress * 100))}%` : '防偷窥已覆盖'}
              </span>
            </div>
          </div>

          {/* Real 360° Folded-Back Translucent Plastic Curl + Crease Shadow */}
          <PeelCurlSvg geometry={geometry} accentColor={acc.color} />

          {/* Protruding Curved Right-Edge Pull-Tab (|||) — Stays on Edge or Flips With the Curled Film! */}
          {geometry.progress < 0.96 && (
            <div
              onPointerDown={handlePointerDown}
              style={
                geometry.active
                  ? {
                      left: `${geometry.tabPos.x - 2}px`,
                      top: `${geometry.tabPos.y}px`,
                      transform: `translate(0, -50%) rotate(${geometry.tabAngleDeg.toFixed(1)}deg)`,
                      transformOrigin: '0% 50%',
                      opacity: geometry.progress > 0.85 ? Math.max(0, 1 - (geometry.progress - 0.85) / 0.12) : 1,
                    }
                  : {
                      right: '-15px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                    }
              }
              className="absolute z-30 touch-none cursor-grab active:cursor-grabbing drop-shadow-[2px_2px_5px_rgba(30,41,59,0.12)]"
              title="按住向任意方向撕开保护膜"
            >
              <FilmPullTab accentColor={acc.color} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AccountsView() {
  const {
    isDemoMode,
    accounts,
    fxRates,
    displayCurrency,
    convertToDisplay,
    setAddAccountOpen,
    setCalibrateAccountTarget,
    openEntryModal,
    refreshAll,
    showToast,
  } = useApp();

  const [refreshingRates, setRefreshingRates] = useState(false);
  const [currencyPanelOpen, setCurrencyPanelOpen] = useState(false);
  // Accounts whose protective privacy film has been peeled off
  const [revealedIds, setRevealedIds] = useState<string[]>([]);

  const revealedSet = useMemo(() => new Set(revealedIds), [revealedIds]);

  const revealedCount = useMemo(
    () => accounts.filter((a) => revealedSet.has(a.id)).length,
    [accounts, revealedSet]
  );

  const allRevealed = accounts.length > 0 && revealedCount === accounts.length;
  const anyRevealed = revealedCount > 0;

  const totalNetWorthDisplayCents = useMemo(
    () => accounts.reduce((s, a) => s + convertToDisplay(a.balanceCents, a.currency), 0),
    [accounts, convertToDisplay]
  );

  const nativeCount = accounts.filter((a) => a.currency === displayCurrency).length;
  const foreignCount = accounts.length - nativeCount;

  const fxPreviewText = useMemo(() => {
    const samplePair: CurrencyCode[] =
      displayCurrency === 'CNY'
        ? ['USD', 'EUR']
        : displayCurrency === 'USD'
          ? ['CNY', 'EUR']
          : ['CNY', 'USD'];
    return samplePair
      .map((code) => {
        const rate = getCrossRate(code, displayCurrency, fxRates.rates);
        const formatted = rate >= 10 ? rate.toFixed(1) : rate >= 1 ? rate.toFixed(2) : rate.toFixed(4);
        return `1 ${code} ≈ ${CURRENCY_SYMBOLS[displayCurrency]}${formatted}`;
      })
      .join(' · ');
  }, [displayCurrency, fxRates.rates]);

  function handleRevealAccount(accountId: string) {
    setRevealedIds((prev) => (prev.includes(accountId) ? prev : [...prev, accountId]));
  }

  function handleCoverAccount(accountId: string) {
    setRevealedIds((prev) => prev.filter((id) => id !== accountId));
  }

  function handleRevealAll() {
    setRevealedIds(accounts.map((a) => a.id));
  }

  function handleCoverAll() {
    setRevealedIds([]);
  }

  async function handleRefreshRates() {
    if (isDemoMode) {
      showToast('当前使用内置参考汇率，可在货币面板中自定义汇率', 'info');
      return;
    }
    setRefreshingRates(true);
    try {
      await api.refreshFxRates();
      await refreshAll();
      showToast('已更新最新公开汇率缓存', 'success');
    } catch {
      showToast('汇率接口暂不可达，继续使用本地缓存汇率', 'warning');
    } finally {
      setRefreshingRates(false);
    }
  }

  return (
    <section className="space-y-5 view-enter">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif-display text-[30px] sm:text-[38px] font-semibold text-main leading-tight">
          随行行囊
        </h1>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Global Display Currency Switcher Trigger */}
          <CurrencySwitcherButton
            open={currencyPanelOpen}
            onToggle={() => setCurrencyPanelOpen((o) => !o)}
          />

          <button
            type="button"
            onClick={() => void handleRefreshRates()}
            disabled={refreshingRates}
            className="btn-secondary pressable px-3 h-10 rounded-[11px] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingRates ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">刷新汇率</span>
          </button>
          {!allRevealed && accounts.length > 0 && (
            <button
              type="button"
              onClick={handleRevealAll}
              className="btn-secondary pressable px-3 h-10 rounded-[11px] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5 text-income" />
              <span>全部撕膜</span>
            </button>
          )}
          {anyRevealed && (
            <button
              type="button"
              onClick={handleCoverAll}
              className="btn-secondary pressable px-3 h-10 rounded-[11px] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <PeelCornerIcon className="w-3.5 h-3.5 text-accent" />
              <span>全部贴膜</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setAddAccountOpen(true)}
            className="btn-accent pressable px-4 h-10 rounded-[11px] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>新增账户</span>
          </button>
        </div>
      </div>

      {/* ==================== MULTI-CURRENCY SWITCHER & LIVE FX RATE PANEL ==================== */}
      {currencyPanelOpen && <CurrencySwitcherPanel onClose={() => setCurrencyPanelOpen(false)} />}

      {/* Unified Single-Row 3-Column KPI Strip (Always Side-by-Side) */}
      <div className="glass-card rounded-[20px] overflow-hidden grid grid-cols-3 divide-x divide-hairline">
        <PeelFilmKpiCell
          covered={!allRevealed}
          accentColor="#b85c3b"
          revealedCount={revealedCount}
          totalCount={accounts.length}
          onRevealAll={handleRevealAll}
        >
          <div className="bg-accent text-white px-3 py-3.5 sm:px-5 sm:py-4 md:px-6 md:py-5 h-full flex flex-col justify-between min-w-0">
            <div className="text-[11px] sm:text-xs font-medium text-white/85 flex items-center justify-between gap-1.5">
              <span className="truncate">总资产 ({displayCurrency})</span>
              <button
                type="button"
                data-no-peel="true"
                onClick={handleCoverAll}
                className="pressable shrink-0 px-2 py-0.5 rounded-full bg-black/22 hover:bg-black/34 border border-white/25 text-[10.5px] sm:text-[11px] font-semibold text-white inline-flex items-center gap-1 transition cursor-pointer"
                title="一键重新贴膜隐藏全部余额"
              >
                <PeelCornerIcon className="w-3 h-3" />
                <span>贴膜</span>
              </button>
            </div>

            <div className="mt-2 min-w-0">
              <div className="text-base sm:text-2xl lg:text-[28px] font-bold tabular-nums leading-tight whitespace-nowrap truncate">
                {fmtCents(totalNetWorthDisplayCents, displayCurrency, { masked: false })}
              </div>
            </div>

            <div className="hidden sm:block text-[11px] text-white/80 mt-2 tabular-nums truncate">
              {fxPreviewText}
            </div>
          </div>
        </PeelFilmKpiCell>

        <div className="px-3 py-3.5 sm:px-5 sm:py-4 md:px-6 md:py-5 flex flex-col justify-between min-w-0">
          <div className="text-[11px] sm:text-xs font-medium text-sub truncate">账户数量</div>
          <div className="text-lg sm:text-2xl font-bold tabular-nums text-main mt-1.5 whitespace-nowrap">
            {accounts.length} <span className="text-xs sm:text-sm font-normal text-sub">个</span>
          </div>
          <div className="text-[11px] sm:text-xs text-dim mt-2 truncate">
            {displayCurrency} {nativeCount} · 其他 {foreignCount}
          </div>
        </div>

        <button
          type="button"
          onClick={() => openEntryModal('manual', 'transfer')}
          className="text-left px-3 py-3.5 sm:px-5 sm:py-4 md:px-6 md:py-5 hover:bg-[var(--hover-bg)] transition flex flex-col justify-between cursor-pointer min-w-0"
        >
          <div className="text-[11px] sm:text-xs font-medium text-sub flex items-center justify-between gap-1">
            <span className="truncate">内部转账</span>
            <ArrowLeftRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-accent shrink-0" />
          </div>
          <div className="font-serif-display text-sm sm:text-xl font-semibold text-main mt-1.5 truncate">
            账户间划转
          </div>
          <div className="text-[11px] sm:text-xs text-dim mt-2 truncate">跨币种折算</div>
        </button>
      </div>

      {/* ==================== SEPARATED ACCOUNT CARDS GRID (360° FREE-ANGLE PEEL-OFF FILM PRIVACY) ==================== */}
      {accounts.length === 0 ? (
        <div className="glass-card rounded-[20px] py-14 text-center space-y-2">
          <div className="text-sm font-semibold text-main">还没有资金账户</div>
          <p className="text-xs text-dim">点击右上角「新增账户」添加你的银行卡或电子钱包。</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pr-4 pt-1">
          {accounts.map((acc) => {
            const isRevealed = revealedSet.has(acc.id);
            const displayEqCents = convertToDisplay(acc.balanceCents, acc.currency);

            return (
              <PeelFilmAccountCard
                key={acc.id}
                acc={acc}
                displayCurrency={displayCurrency}
                displayEqCents={displayEqCents}
                isRevealed={isRevealed}
                onReveal={() => handleRevealAccount(acc.id)}
                onCover={() => handleCoverAccount(acc.id)}
                onTransfer={() => openEntryModal('manual', 'transfer')}
                onCalibrate={() => setCalibrateAccountTarget(acc)}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
