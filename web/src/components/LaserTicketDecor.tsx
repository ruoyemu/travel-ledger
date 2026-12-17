import type { CSSProperties } from 'react';

/** Clean matte halftone paper texture for anime-styled tickets (no holographic rainbow foil) */
export function TicketPaperTexture({ showHalftone = true }: { showHalftone?: boolean }) {
  if (!showHalftone) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-[1]" aria-hidden="true">
      <div className="absolute inset-0 laser-halftone opacity-65" />
    </div>
  );
}

/** Anime Halo geometric watermark using strictly the ticket's own accent color */
export function HaloWatermark({
  color,
  className = '',
}: {
  color: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={`pointer-events-none select-none ${className}`}
      fill="none"
      aria-hidden="true"
    >
      {/* Outer tilted anime halo ring */}
      <ellipse
        cx="60"
        cy="60"
        rx="46"
        ry="24"
        transform="rotate(-22 60 60)"
        stroke={color}
        strokeWidth="2.2"
        strokeOpacity="0.28"
      />
      {/* Inner crisp dashed tech ring */}
      <circle
        cx="60"
        cy="60"
        r="30"
        stroke={color}
        strokeWidth="1.2"
        strokeDasharray="6 4"
        strokeOpacity="0.22"
      />
      {/* Crosshair ticks */}
      <line x1="60" y1="10" x2="60" y2="24" stroke={color} strokeWidth="1.4" strokeOpacity="0.26" />
      <line x1="60" y1="96" x2="60" y2="110" stroke={color} strokeWidth="1.4" strokeOpacity="0.26" />
      <line x1="10" y1="60" x2="24" y2="60" stroke={color} strokeWidth="1.4" strokeOpacity="0.26" />
      <line x1="96" y1="60" x2="110" y2="60" stroke={color} strokeWidth="1.4" strokeOpacity="0.26" />
      {/* Center 4-point star */}
      <path
        d="M60 44 L63 57 L76 60 L63 63 L60 76 L57 63 L44 60 L57 57 Z"
        fill={color}
        fillOpacity="0.16"
      />
    </svg>
  );
}

/** Crisp decorative ticket micro-barcode */
export function LaserBarcode({
  vertical = false,
  className = '',
  style,
}: {
  vertical?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  if (vertical) {
    return (
      <svg
        viewBox="0 0 14 56"
        style={style}
        className={`pointer-events-none select-none shrink-0 ${className}`}
        fill="currentColor"
        aria-hidden="true"
      >
        <rect x="0" y="2" width="14" height="2" rx="0.5" />
        <rect x="0" y="6" width="14" height="1" rx="0.4" />
        <rect x="0" y="9" width="14" height="3" rx="0.5" />
        <rect x="0" y="14" width="14" height="1.2" rx="0.4" />
        <rect x="0" y="17" width="14" height="2" rx="0.5" />
        <rect x="0" y="22" width="14" height="3.2" rx="0.5" />
        <rect x="0" y="27" width="14" height="1" rx="0.4" />
        <rect x="0" y="30" width="14" height="2.2" rx="0.5" />
        <rect x="0" y="34" width="14" height="1" rx="0.4" />
        <rect x="0" y="37" width="14" height="3" rx="0.5" />
        <rect x="0" y="42" width="14" height="1.2" rx="0.4" />
        <rect x="0" y="45" width="14" height="2.5" rx="0.5" />
        <rect x="0" y="50" width="14" height="1.5" rx="0.4" />
        <rect x="0" y="53" width="14" height="2" rx="0.5" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 92 14"
      style={style}
      className={`pointer-events-none select-none ${className}`}
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="1" y="0" width="2" height="14" rx="0.5" />
      <rect x="5" y="0" width="1" height="14" rx="0.4" />
      <rect x="8" y="0" width="3" height="14" rx="0.5" />
      <rect x="13" y="0" width="1.2" height="14" rx="0.4" />
      <rect x="17" y="0" width="2.2" height="14" rx="0.5" />
      <rect x="22" y="0" width="1" height="14" rx="0.4" />
      <rect x="25" y="0" width="3.2" height="14" rx="0.5" />
      <rect x="31" y="0" width="1.2" height="14" rx="0.4" />
      <rect x="34" y="0" width="2" height="14" rx="0.5" />
      <rect x="39" y="0" width="1" height="14" rx="0.4" />
      <rect x="42" y="0" width="3.5" height="14" rx="0.5" />
      <rect x="48" y="0" width="1.2" height="14" rx="0.4" />
      <rect x="51" y="0" width="2.2" height="14" rx="0.5" />
      <rect x="56" y="0" width="1" height="14" rx="0.4" />
      <rect x="59" y="0" width="3" height="14" rx="0.5" />
      <rect x="65" y="0" width="1.5" height="14" rx="0.4" />
      <rect x="69" y="0" width="2" height="14" rx="0.5" />
      <rect x="74" y="0" width="1" height="14" rx="0.4" />
      <rect x="77" y="0" width="3.2" height="14" rx="0.5" />
      <rect x="83" y="0" width="1.2" height="14" rx="0.4" />
      <rect x="87" y="0" width="2.5" height="14" rx="0.5" />
    </svg>
  );
}

/**
 * Shared vertical sawtooth cut wave W(y) in 8x96 viewBox.
 * Both left piece [0..W(y)] and right piece [W(y)..8] slice along this EXACT curve,
 * so the torn edges are 100% mathematically complementary (tooth interlocks into valley).
 */
const VERTICAL_SAWTOOTH_WAVE =
  'M1,0 L7,6 L1,12 L7,18 L1,24 L7,30 L1,36 L7,42 L1,48 L7,54 L1,60 L7,66 L1,72 L7,78 L1,84 L7,90 L1,96';

/** Protruding jagged sawtooth edge that is mathematically complementary between left & right ticket halves */
export function LaserSawtoothEdge({
  side,
  variant = 'main',
  strokeColor,
  dashed = false,
  tearProgress = 0,
  tearColor = '#c53030',
}: {
  side: 'right' | 'left';
  variant?: 'main' | 'stub';
  strokeColor: string;
  dashed?: boolean;
  tearProgress?: number;
  tearColor?: string;
}) {
  // Left piece's right edge fills [0 -> W(y)]; right piece's left edge fills [8 -> W(y)].
  // When placed across a 6px flex gap (with -right-[7px] & -left-[7px]), both SVGs share
  // the exact same 8px world box and interlock 100% flush with zero overlap and zero gap!
  const fillPath =
    side === 'right'
      ? `M0,0 ${VERTICAL_SAWTOOTH_WAVE.replace(/^M/, 'L')} L0,96 Z`
      : `M8,0 ${VERTICAL_SAWTOOTH_WAVE.replace(/^M/, 'L')} L8,96 Z`;

  const fillVar = variant === 'main' ? 'var(--laser-main-fill)' : 'var(--laser-stub-fill)';
  const clampedTear = Math.max(0, Math.min(1, tearProgress));
  const tearLen = +(clampedTear * 100).toFixed(2);

  return (
    <svg
      viewBox="0 0 8 96"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute top-[-1px] bottom-[-1px] h-[calc(100%+2px)] w-[8px] z-20 ${
        side === 'right' ? '-right-[7px]' : '-left-[7px]'
      }`}
      aria-hidden="true"
    >
      <path d={fillPath} fill={fillVar} />
      {/* Continuous top & bottom border bridges across the sawtooth zone */}
      {side === 'left' ? (
        <>
          <line x1="1" y1="0.6" x2="8" y2="0.6" stroke={strokeColor} strokeWidth="1.2" />
          <line x1="1" y1="95.4" x2="8" y2="95.4" stroke={strokeColor} strokeWidth="1.2" />
        </>
      ) : (
        <>
          <line x1="0" y1="0.6" x2="1" y2="0.6" stroke={strokeColor} strokeWidth="1.2" />
          <line x1="0" y1="95.4" x2="1" y2="95.4" stroke={strokeColor} strokeWidth="1.2" />
        </>
      )}
      <path
        d={VERTICAL_SAWTOOTH_WAVE}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.25"
        strokeLinejoin="round"
        strokeDasharray={dashed ? '3.2 2' : undefined}
      />
      {tearLen > 0 && (
        <>
          <path
            d={VERTICAL_SAWTOOTH_WAVE}
            pathLength={100}
            fill="none"
            stroke={tearColor}
            strokeOpacity="0.28"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${tearLen} 100`}
          />
          <path
            d={VERTICAL_SAWTOOTH_WAVE}
            pathLength={100}
            fill="none"
            stroke={tearColor}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${tearLen} 100`}
          />
        </>
      )}
    </svg>
  );
}

/** Interlocking sawtooth perforation seam for intact (un-torn) ticket junctions, with optional zigzag tear progress */
export function TicketSawtoothSeam({
  orientation = 'vertical',
  strokeColor,
  lineOnly = false,
  tearProgress = 0,
  tearColor = '#c53030',
  className = '',
}: {
  orientation?: 'vertical' | 'horizontal';
  strokeColor: string;
  lineOnly?: boolean;
  tearProgress?: number;
  tearColor?: string;
  className?: string;
}) {
  const clampedTear = Math.max(0, Math.min(1, tearProgress));
  const tearLen = +(clampedTear * 100).toFixed(2);

  if (orientation === 'horizontal') {
    const wave =
      'M0,1 L6,7 L12,1 L18,7 L24,1 L30,7 L36,1 L42,7 L48,1 L54,7 L60,1 L66,7 L72,1 L78,7 L84,1 L90,7 L96,1 L102,7 L108,1 L114,7 L120,1 L126,7 L132,1 L138,7 L144,1 L150,7 L156,1 L162,7 L168,1 L174,7 L180,1 L186,7 L192,1';
    return (
      <svg
        viewBox="0 0 192 8"
        preserveAspectRatio="none"
        className={`pointer-events-none ${className}`}
        aria-hidden="true"
      >
        {!lineOnly && (
          <>
            <path d={`${wave} L192,0 L0,0 Z`} fill="var(--laser-main-fill)" />
            <path d={`${wave} L192,8 L0,8 Z`} fill="var(--laser-stub-fill)" />
          </>
        )}
        <path
          d={wave}
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.25"
          strokeLinejoin="round"
          strokeDasharray="3.2 1.8"
        />
        {tearLen > 0 && (
          <>
            <path
              d={wave}
              pathLength={100}
              fill="none"
              stroke={tearColor}
              strokeOpacity="0.28"
              strokeWidth="3.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${tearLen} 100`}
            />
            <path
              d={wave}
              pathLength={100}
              fill="none"
              stroke={tearColor}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${tearLen} 100`}
            />
          </>
        )}
      </svg>
    );
  }

  const wave =
    'M1,0 L7,6 L1,12 L7,18 L1,24 L7,30 L1,36 L7,42 L1,48 L7,54 L1,60 L7,66 L1,72 L7,78 L1,84 L7,90 L1,96';
  return (
    <svg
      viewBox="0 0 8 96"
      preserveAspectRatio="none"
      className={`pointer-events-none ${className}`}
      aria-hidden="true"
    >
      {!lineOnly && (
        <>
          <path d={`M0,0 L1,0 L7,6 L1,12 L7,18 L1,24 L7,30 L1,36 L7,42 L1,48 L7,54 L1,60 L7,66 L1,72 L7,78 L1,84 L7,90 L1,96 L0,96 Z`} fill="var(--laser-main-fill)" />
          <path d={`M8,0 L1,0 L7,6 L1,12 L7,18 L1,24 L7,30 L1,36 L7,42 L1,48 L7,54 L1,60 L7,66 L1,72 L7,78 L1,84 L7,90 L1,96 L8,96 Z`} fill="var(--laser-stub-fill)" />
        </>
      )}
      <path
        d={wave}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.25"
        strokeLinejoin="round"
        strokeDasharray="3.2 1.8"
      />
      {tearLen > 0 && (
        <>
          <path
            d={wave}
            pathLength={100}
            fill="none"
            stroke={tearColor}
            strokeOpacity="0.28"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${tearLen} 100`}
          />
          <path
            d={wave}
            pathLength={100}
            fill="none"
            stroke={tearColor}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${tearLen} 100`}
          />
        </>
      )}
    </svg>
  );
}
