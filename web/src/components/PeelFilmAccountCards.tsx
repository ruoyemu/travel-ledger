import type { ReactNode } from 'react';
import { ArrowLeftRight, Scale } from 'lucide-react';
import type { AccountItem, CurrencyCode } from '../../../shared/types';
import { fmtCents } from '../utils/format';
import { DynamicIcon } from '../utils/icons';
import {
  buildAccountGradient,
  FilmPullTab,
  PEEL_THRESHOLD_RATIO,
  PeelCornerIcon,
  PeelCurlSvg,
  useFreePeelGesture,
} from './peelFilmEngine';

/** Compact Whole-Cell Free-Angle Peel-Off Film for the Total Net Worth KPI Cell */
export function PeelFilmKpiCell({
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
    overlayRef,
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
      {children}

      {showFilm && (
        <div
          ref={overlayRef}
          onPointerDown={(e) => handlePointerDown(e, false)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          aria-label="左右滑动或拖动右侧提手撕膜查看总资产"
          title="左右滑动或拖动右侧提手即可撕开保护膜查看总资产"
          className="absolute inset-0 z-20 touch-pan-y select-none cursor-grab active:cursor-grabbing"
        >
          <div
            style={{
              background: filmBg,
              clipPath: geometry.active ? geometry.stuckClipCss : undefined,
            }}
            className="absolute inset-0 px-4 py-4 sm:px-6 sm:py-5 flex flex-col justify-between overflow-hidden"
          >
            <div
              aria-hidden="true"
              style={{ backgroundPosition: `${(geometry.progress * 60).toFixed(1)}% 0%` }}
              className="peel-film-sheen pointer-events-none absolute inset-0"
            />

            <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-semibold pr-6" style={{ color: inkColor }}>
              <span className="truncate inline-flex items-center gap-1.5">
                <span>总资产折合</span>
                <PeelCornerIcon className="w-3.5 h-3.5 opacity-75 shrink-0" />
              </span>
              <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-white/75 tabular-nums shrink-0">
                已撕开 {revealedCount}/{totalCount}
              </span>
            </div>

            <div className="relative z-10 mt-2 flex items-center justify-between gap-3 pr-8">
              <div
                style={{ background: pillBg, borderColor: pillBorder, color: inkColor }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[12px] border text-xs font-semibold whitespace-nowrap"
              >
                <PeelCornerIcon className="w-3.5 h-3.5 shrink-0" />
                <span>左右滑动或拉提手撕膜</span>
              </div>
              <span className="hidden sm:inline text-[11px] opacity-70 truncate" style={{ color: inkColor }}>
                任意方向皆可撕开
              </span>
            </div>
          </div>

          <PeelCurlSvg geometry={geometry} accentColor={accentColor} />

          {geometry.progress < 0.96 && (
            <div
              onPointerDown={(e) => handlePointerDown(e, true)}
              style={
                geometry.active
                  ? {
                      left: `${geometry.tabPos.x - 12}px`,
                      top: `${geometry.tabPos.y}px`,
                      transform: `translate(0, -50%) rotate(${geometry.tabAngleDeg.toFixed(1)}deg)`,
                      transformOrigin: '0% 50%',
                      opacity: geometry.progress > 0.85 ? Math.max(0, 1 - (geometry.progress - 0.85) / 0.12) : 1,
                    }
                  : { right: '0px', top: '50%', transform: 'translateY(-50%)' }
              }
              className="absolute z-30 py-3 pl-3 touch-none cursor-grab active:cursor-grabbing"
            >
              <FilmPullTab accentColor={accentColor} compact />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Whole-Card 360° Free-Angle Peel-Off Protective Film Card */
export function PeelFilmAccountCard({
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
    overlayRef,
    geometry,
    dragging,
    animatingOut,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
  } = useFreePeelGesture(!isRevealed, 24, onReveal);

  const showFilm = !isRevealed || animatingOut;

  const filmBg = `linear-gradient(135deg, color-mix(in srgb, ${acc.color} 11%, #fafcff) 0%, color-mix(in srgb, ${acc.color} 19%, #eef4fc) 100%)`;
  const filmBorder = `color-mix(in srgb, ${acc.color} 38%, #a6b4cc)`;
  const pillBg = `color-mix(in srgb, ${acc.color} 16%, #ffffff)`;
  const pillBorder = `color-mix(in srgb, ${acc.color} 42%, #9aaac8)`;
  const titleInk = `color-mix(in srgb, ${acc.color} 26%, #1e293b)`;
  const subInk = `color-mix(in srgb, ${acc.color} 44%, #475569)`;
  const actionInk = `color-mix(in srgb, ${acc.color} 72%, #1e293b)`;

  return (
    <div ref={containerRef} className={`relative ${dragging || animatingOut ? 'z-30' : 'z-0'}`}>
      <div
        className="wallet-card rounded-[24px] p-5 sm:p-6 text-white min-h-[218px] flex flex-col justify-between relative"
        style={{ background: buildAccountGradient(acc.color) }}
      >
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

        <div className="relative z-10 my-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs text-white/75 inline-flex items-center gap-1.5">
              <span>余额</span>
            </div>
            <div className="mt-1.5 min-h-[44px] flex items-center">
              <div className="text-2xl sm:text-[28px] lg:text-[32px] font-bold tabular-nums tracking-tight leading-none truncate">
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

        <div className="relative z-10 pt-3 border-t border-white/16 flex items-center justify-between gap-2.5">
          <div className="text-xs text-white/80 tabular-nums truncate">
            {acc.currency !== displayCurrency ? `≈ ${fmtCents(displayEqCents, displayCurrency, { masked: false })}` : ''}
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

      {showFilm && (
        <div
          ref={overlayRef}
          onPointerDown={(e) => handlePointerDown(e, false)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          role="slider"
          aria-label={`${acc.name} 防偷窥保护膜：左右滑动或按住右侧提手撕膜查看余额`}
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
          title="左右滑动或按住右侧提手向任意方向撕膜（上下滑动正常翻页）"
          className="absolute inset-0 z-20 touch-pan-y select-none cursor-grab active:cursor-grabbing"
        >
          <div
            style={{
              background: filmBg,
              borderColor: filmBorder,
              clipPath: geometry.active ? geometry.stuckClipCss : undefined,
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 8px 22px -6px rgba(30, 41, 59, 0.12)',
            }}
            className="absolute inset-0 rounded-[24px] border-[1.25px] p-5 sm:p-6 flex flex-col justify-between overflow-hidden"
          >
            <div
              aria-hidden="true"
              style={{ backgroundPosition: `${(geometry.progress * 70).toFixed(1)}% 0%` }}
              className="peel-film-sheen pointer-events-none absolute inset-0"
            />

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

            <div className="relative z-10 my-3 space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: subInk }}>
                <span>余额</span>
                <PeelCornerIcon className="w-4 h-4 opacity-75" />
              </div>

              <div>
                <div
                  style={{ background: pillBg, borderColor: pillBorder, color: actionInk }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-[14px] border text-sm font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]"
                >
                  <PeelCornerIcon className="w-4 h-4 shrink-0" />
                  <span>{geometry.progress >= PEEL_THRESHOLD_RATIO ? '松手撕开保护膜' : '任意方向滑动撕膜'}</span>
                </div>
              </div>
            </div>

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

          <PeelCurlSvg geometry={geometry} accentColor={acc.color} />

          {geometry.progress < 0.96 && (
            <div
              onPointerDown={(e) => handlePointerDown(e, true)}
              style={
                geometry.active
                  ? {
                      left: `${geometry.tabPos.x - 2}px`,
                      top: `${geometry.tabPos.y}px`,
                      transform: `translate(0, -50%) rotate(${geometry.tabAngleDeg.toFixed(1)}deg)`,
                      transformOrigin: '0% 50%',
                      opacity: geometry.progress > 0.85 ? Math.max(0, 1 - (geometry.progress - 0.85) / 0.12) : 1,
                    }
                  : { right: '-15px', top: '50%', transform: 'translateY(-50%)' }
              }
              className="absolute z-30 py-3 pl-4 pr-1 -my-3 touch-none cursor-grab active:cursor-grabbing drop-shadow-[2px_2px_5px_rgba(30,41,59,0.12)]"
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
