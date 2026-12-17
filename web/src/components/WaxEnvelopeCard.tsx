import { useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { ChevronsUp, Lock } from 'lucide-react';
import { DynamicIcon } from '../utils/icons';

interface WaxEnvelopeCardProps {
  sealed: boolean;
  label: string;
  sublabel?: string;
  color: string;
  icon: string;
  onUnseal: () => void;
  children: ReactNode;
}

type PullPhase = 'idle' | 'extracting' | 'discarding';

const PULL_THRESHOLD_PX = 56;
const MAX_PULL_PX = 104;

export function WaxEnvelopeCard({
  sealed,
  label,
  sublabel,
  color,
  icon,
  onUnseal,
  children,
}: WaxEnvelopeCardProps) {
  const uid = useId().replace(/:/g, '');
  const [pullY, setPullY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [phase, setPhase] = useState<PullPhase>('idle');

  const startYRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);

  const progress = Math.min(1, Math.max(0, pullY / PULL_THRESHOLD_PX));
  const readyToExtract = pullY >= PULL_THRESHOLD_PX;

  function triggerExtractFromWallet() {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    setIsDragging(false);
    // Stage 1: Card glides cleanly upward out of the leather wallet pocket
    setPhase('extracting');
    onUnseal();

    // Stage 2: Leather wallet pocket slides away downward & disappears while card settles into view
    window.setTimeout(() => {
      setPhase('discarding');
    }, 300);

    // Stage 3: Wallet pocket completely unmounts -> ONLY revealed card remains
    window.setTimeout(() => {
      setPhase('idle');
      setPullY(0);
      triggeredRef.current = false;
    }, 760);
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    if (phase !== 'idle') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
    triggeredRef.current = false;
    setIsDragging(true);
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!isDragging || startYRef.current === null || phase !== 'idle') return;
    const upward = Math.max(0, Math.min(MAX_PULL_PX, startYRef.current - e.clientY));
    setPullY(upward);
    if (upward >= MAX_PULL_PX - 4) {
      triggerExtractFromWallet();
    }
  }

  function handlePointerEnd(e: PointerEvent<HTMLDivElement>) {
    if (!isDragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    startYRef.current = null;
    if (pullY >= PULL_THRESHOLD_PX) {
      triggerExtractFromWallet();
    } else {
      setIsDragging(false);
      setPullY(0);
    }
  }

  // Once pulled out and leather pocket fades away -> ONLY the account card remains
  if (!sealed && phase === 'idle') {
    return <div className="spring-enter">{children}</div>;
  }

  const isPocketDropping = phase === 'discarding';

  // Rich bespoke leather palette softly tinted with account color
  const leatherDark = `color-mix(in srgb, ${color} 22%, #241d17)`;
  const leatherMid = `color-mix(in srgb, ${color} 28%, #342920)`;
  const leatherRim = `color-mix(in srgb, ${color} 34%, #4a3a2d)`;
  const stitchColor = `color-mix(in srgb, ${color} 22%, rgba(255, 240, 218, 0.52))`;

  // Physical card movement inside the wallet slot:
  // Rests tucked down inside the leather sleeve with top rim peeking -> pulls smoothly UPWARD -> settles cleanly
  let cardTranslateY = 26 - pullY;
  let cardScale = 0.955 + progress * 0.045;
  if (phase === 'extracting') {
    cardTranslateY = -44;
    cardScale = 1.01;
  } else if (phase === 'discarding') {
    cardTranslateY = 0;
    cardScale = 1;
  }

  const pocketMotionStyle: CSSProperties = {
    transform: isPocketDropping
      ? 'translateY(115px) scale(0.95)'
      : `translateY(${Math.round(progress * 8)}px) scale(1)`,
    opacity: isPocketDropping ? 0 : 1,
    transition: isDragging
      ? 'none'
      : isPocketDropping
        ? 'transform 0.44s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.36s ease'
        : 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)',
    pointerEvents: phase !== 'idle' ? 'none' : 'auto',
  };

  return (
    <div className="relative select-none pt-1">
      {/* ==================== LAYER 1: BACK LEATHER WALLET SLEEVE ==================== */}
      <div
        className="absolute inset-x-0 bottom-0 top-[26px] rounded-[24px] overflow-hidden"
        style={{
          ...pocketMotionStyle,
          zIndex: 5,
          background: `linear-gradient(180deg, #17120e 0%, ${leatherDark} 45%, ${leatherMid} 100%)`,
          border: `1px solid ${leatherRim}`,
          boxShadow: '0 20px 42px rgba(24, 18, 12, 0.28), inset 0 6px 14px rgba(0, 0, 0, 0.48)',
        }}
      />

      {/* ==================== LAYER 2: PULLABLE ACCOUNT CARD TUCKED INSIDE WALLET ==================== */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={{
          zIndex: phase === 'discarding' ? 35 : 14,
          transform: `translateY(${cardTranslateY}px) scale(${cardScale})`,
          transition: isDragging
            ? 'none'
            : 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
          filter:
            phase === 'idle'
              ? `drop-shadow(0 ${8 + Math.round(progress * 10)}px ${16 + Math.round(progress * 10)}px rgba(0, 0, 0, 0.28))`
              : 'none',
        }}
        className={`relative ${phase === 'idle' ? 'touch-none cursor-grab active:cursor-grabbing' : ''}`}
      >
        {/* Subtle embossed top drag-handle pill on the peeking card rim while inside wallet */}
        {phase === 'idle' && (
          <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5">
            <span className="w-10 h-1 rounded-full bg-white/55 shadow-2xs" />
          </div>
        )}

        {/* Underlying Account Card (Masked while sealed; full balance revealed upon pull-out) */}
        <div style={{ pointerEvents: phase === 'discarding' ? 'auto' : 'none' }}>
          {children}
        </div>
      </div>

      {/* ==================== LAYER 3: FRONT STITCHED LEATHER POCKET WITH U-SHAPED THUMB CUTOUT ==================== */}
      <div
        className="absolute inset-x-0 bottom-0 h-[156px] pointer-events-none"
        style={{
          ...pocketMotionStyle,
          zIndex: 24,
        }}
      >
        {/* Responsive Stitched Leather Pocket SVG (Exact viewBox scaling, ZERO clipping distortion) */}
        <svg
          viewBox="0 0 400 160"
          preserveAspectRatio="none"
          className="w-full h-full overflow-visible"
          style={{
            filter: 'drop-shadow(0 -6px 14px rgba(0, 0, 0, 0.34))',
          }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`leatherFront_${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={leatherRim} />
              <stop offset="22%" stopColor={leatherMid} />
              <stop offset="100%" stopColor={leatherDark} />
            </linearGradient>
            <filter id={`leatherGrain_${uid}`}>
              <feTurbulence type="fractalNoise" baseFrequency="1.15" numOctaves="3" stitchTiles="stitch" />
              <feColorMatrix type="saturate" values="0" />
            </filter>
            <clipPath id={`pocketClip_${uid}`}>
              <path d="M 0,18 Q 0,4 16,4 L 146,4 Q 160,4 167,17 C 177,38 223,38 233,17 Q 240,4 254,4 L 384,4 Q 400,4 400,18 L 400,136 Q 400,160 376,160 L 24,160 Q 0,160 0,136 Z" />
            </clipPath>
          </defs>

          {/* Main Leather Pocket Body with U-Shaped Thumb Notch */}
          <path
            d="M 0,18 Q 0,4 16,4 L 146,4 Q 160,4 167,17 C 177,38 223,38 233,17 Q 240,4 254,4 L 384,4 Q 400,4 400,18 L 400,136 Q 400,160 376,160 L 24,160 Q 0,160 0,136 Z"
            fill={`url(#leatherFront_${uid})`}
            stroke="rgba(255, 255, 255, 0.14)"
            strokeWidth="1.2"
          />

          {/* Subtle Tactile Pebble Leather Grain */}
          <rect
            width="400"
            height="160"
            clipPath={`url(#pocketClip_${uid})`}
            filter={`url(#leatherGrain_${uid})`}
            opacity="0.09"
          />

          {/* Authentic Saddle-Stitching Dashed Seam Around Pocket Rim & Thumb Cutout */}
          <path
            d="M 9,20 Q 9,12 18,12 L 144,12 Q 155,12 161,22 C 173,46 227,46 239,22 Q 245,12 256,12 L 382,12 Q 391,12 391,20 L 391,134 Q 391,151 374,151 L 26,151 Q 9,151 9,134 Z"
            fill="none"
            stroke={stitchColor}
            strokeWidth="1.4"
            strokeDasharray="5.5 4.5"
            strokeLinecap="round"
          />
        </svg>

        {/* Interactive Drag Handle Overlay Positioned Over Pocket Thumb Notch */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="pointer-events-auto touch-none cursor-grab active:cursor-grabbing absolute inset-0 flex flex-col justify-between px-6 pt-11 pb-4 text-white"
        >
          {/* Center Pull-Up Guidance Chip */}
          <div className="flex flex-col items-center justify-center">
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold shadow-sm transition-colors duration-200"
              style={{
                background: readyToExtract ? color : 'rgba(255, 255, 255, 0.14)',
                border: '1px solid rgba(255, 255, 255, 0.22)',
              }}
            >
              <ChevronsUp className={`w-3.5 h-3.5 ${!isDragging ? 'animate-bounce' : ''}`} />
              <span>{readyToExtract ? '松手立即拉出卡片' : '按住向上拉出卡片'}</span>
            </div>

            {/* Pull Progress Micro-Bar */}
            <div className="mt-2.5 w-24 h-1 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${Math.round(progress * 100)}%`,
                  background: readyToExtract ? '#4ade80' : color,
                }}
              />
            </div>
          </div>

          {/* Debossed Leather Wallet Stamp Row */}
          <div className="flex items-center justify-between gap-2 text-white/75">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs"
                style={{ background: color }}
              >
                <DynamicIcon name={icon} className="w-3.5 h-3.5" />
              </span>
              <span className="font-serif-display text-xs sm:text-sm font-medium tracking-wide truncate">
                {label}
              </span>
              {sublabel && (
                <span className="text-[10px] text-white/45 hidden sm:inline truncate">{sublabel}</span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-white/55 shrink-0">
              <Lock className="w-3 h-3" />
              <span>••••••</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
