import type { CSSProperties } from 'react';
import type { CurrencyCode } from '../../../shared/types';
import { fmtCents } from '../utils/format';
import { HaloWatermark, LaserBarcode, LaserSawtoothEdge, TicketPaperTexture } from './LaserTicketDecor';
import {
  DISCARD_THRESHOLD_PX,
  HEALTH_ENTRY_COLORS,
  REATTACH_THRESHOLD_PX,
  TEAR_COMPLETE_PX,
  TornStampHalf,
  useHealthTicketGesture,
  type UnifiedHealthEntry,
} from './useHealthTicketGesture';

export { HEALTH_ENTRY_COLORS, type UnifiedHealthEntry };

export interface TearableHealthTicketProps {
  entry: UnifiedHealthEntry;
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

export function TearableHealthTicket({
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
  const canTear = !isCompleted && Boolean(onPrimaryAction);
  const canReattach = isCompleted && Boolean(onPrimaryAction);

  const {
    stubElRef,
    suppressClickRef,
    dragDist,
    dragMode,
    touchArmed,
    handleStubPointerDown,
    handleStubPointerMove,
    handleStubPointerEnd,
  } = useHealthTicketGesture({
    isCompleted,
    canTear,
    canReattach,
    onPrimaryAction,
    onSoftDelete,
  });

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

  const leftTransform = isCompleted
    ? isReattaching && dragDist > 0
      ? `rotate(${(-0.55 * (1 - reattachProgress)).toFixed(2)}deg)`
      : 'rotate(-0.55deg)'
    : isTearing && dragDist > 0
      ? `rotate(${(-tearProgress * 0.85).toFixed(2)}deg)`
      : 'none';

  const rightTransform =
    isDiscarding && dragDist > 0
      ? `translateX(${(discardProgress * 10).toFixed(1)}px) translateY(${(-dragDist).toFixed(1)}px) rotate(${((isCompleted ? 2.6 : 0) - discardProgress * 11).toFixed(2)}deg) scale(${(1 - discardProgress * 0.08).toFixed(3)})`
      : isCompleted
        ? isReattaching && dragDist > 0
          ? `translateX(${(4 - reattachProgress * 22).toFixed(1)}px) translateY(${(5 - reattachProgress * 5).toFixed(1)}px) rotate(${(2.6 * (1 - reattachProgress)).toFixed(2)}deg)`
          : 'translateX(4px) translateY(5px) rotate(2.6deg)'
        : isTearing && dragDist > 0
          ? `rotate(${(tearProgress * 17).toFixed(2)}deg)`
          : 'none';

  const activeStubBorder =
    readyToTear || readyToDiscard ? '#c53030' : readyToReattach ? '#059669' : borderCol;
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
        <TicketPaperTexture />
        <HaloWatermark
          color={entry.color}
          className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 w-14 h-14 sm:w-20 sm:h-20 z-[2] opacity-30 sm:opacity-45"
        />
        <div
          aria-hidden="true"
          className="relative z-[3] w-1.5 sm:w-2 shrink-0 rounded-l-[13px] sm:rounded-l-[14px] overflow-hidden"
          style={{
            background: `linear-gradient(180deg, ${entry.color} 0%, color-mix(in srgb, ${entry.color} 72%, #ffffff) 100%)`,
          }}
        >
          <div className="absolute inset-0 ba-stripe-bar opacity-70" />
        </div>

        <div className="relative z-10 flex-1 min-w-0 px-2.5 sm:px-4 py-2.5 sm:py-3.5 pr-2.5 sm:pr-10 flex flex-col justify-between gap-1 sm:gap-1.5">
          <div className="flex items-start gap-1.5 sm:gap-2 min-w-0">
            <span
              className="inline-block -skew-x-12 text-[10px] font-extrabold px-1.5 sm:px-2 py-0.5 text-white shrink-0 shadow-2xs mt-0.5"
              style={{ background: entry.color }}
            >
              <span className="inline-block skew-x-12 tracking-wide">{entry.badge}</span>
            </span>
            <span
              className={`text-[13px] sm:text-sm font-extrabold text-main leading-snug break-words line-clamp-2 ${
                isCompleted ? 'line-through decoration-[#c53030]/65' : ''
              }`}
            >
              {entry.kind === 'loan' ? entry.data.person : entry.title}
            </span>
          </div>
          <div className="text-xs text-sub/85 font-medium tabular-nums leading-snug break-words line-clamp-2">{subtitleText}</div>
          {noteText && <div className="text-xs text-sub/80 line-clamp-2">{noteText}</div>}
        </div>

        {isCompleted && (
          <div
            style={{ opacity: stampOpacity }}
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] transition-opacity duration-150"
          >
            <TornStampHalf side="left" />
          </div>
        )}

        <LaserSawtoothEdge
          side="right"
          variant="main"
          dashed={!isCompleted}
          strokeColor={readyToReattach ? '#059669' : tearProgress >= 0.85 ? '#c53030' : borderCol}
          tearProgress={isTearing ? tearProgress : 0}
          tearColor={liveTearColor}
        />
      </div>

      <div
        ref={stubElRef}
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
        className={`laser-ticket-surface laser-ticket-stub-surface relative min-w-[104px] w-auto sm:min-w-[244px] shrink-0 border border-l-0 rounded-r-[14px] sm:rounded-r-[15px] rounded-l-none flex items-stretch touch-pan-y select-none cursor-grab active:cursor-grabbing ${
          dragging
            ? 'transition-none shadow-[0_14px_30px_rgba(38,32,24,0.18)]'
            : touchArmed
              ? 'transition-transform duration-150 scale-[1.03] shadow-[0_12px_26px_rgba(38,32,24,0.18)] ring-1 ring-[var(--accent)]/40'
              : 'transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
        } ${isCompleted ? 'opacity-90' : ''}`}
      >
        {(touchArmed || (dragging && dragDist > 4)) && (
          <div className="pointer-events-none absolute top-1.5 sm:top-2 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap">
            {isTearing && dragDist > 4 ? (
              <span
                className={`px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold shadow-sm border ${
                  tearProgress >= 0.85 ? 'bg-[#c53030] text-white border-[#c53030]' : 'bg-[rgba(var(--card-rgb),0.96)] text-main border-line'
                }`}
              >
                {`↓ 继续往下撕到底 ${Math.round(tearProgress * 100)}%`}
              </span>
            ) : isReattaching && dragDist > 4 ? (
              <span
                className={`px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold shadow-sm border ${
                  readyToReattach ? 'bg-[#059669] text-white border-[#059669]' : 'bg-[rgba(var(--card-rgb),0.96)] text-main border-line'
                }`}
              >
                {readyToReattach ? `✦ 松手${undoVerb}` : `← 接上 ${Math.round(reattachProgress * 100)}%`}
              </span>
            ) : isDiscarding && dragDist > 4 ? (
              <span
                className={`px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold shadow-sm border ${
                  readyToDiscard ? 'bg-[#c53030] text-white border-[#c53030]' : 'bg-[rgba(var(--card-rgb),0.96)] text-expense border-line'
                }`}
              >
                {readyToDiscard ? '✕ 松手丢弃' : `↑ 丢弃 ${Math.round(discardProgress * 100)}%`}
              </span>
            ) : (
              <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold shadow-sm border bg-[rgba(var(--card-rgb),0.96)] text-accent border-line">
                {canTear ? `↓ 下滑${tearVerb} · ↑ 上滑丢弃` : canReattach ? `← 左滑${undoVerb} · ↑ 上滑丢弃` : '↑ 上滑丢弃'}
              </span>
            )}
          </div>
        )}

        {isCompleted && (
          <div
            style={{ opacity: stampOpacity }}
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] transition-opacity duration-150"
          >
            <TornStampHalf side="right" />
          </div>
        )}

        <LaserSawtoothEdge
          side="left"
          variant="stub"
          dashed={!isCompleted}
          strokeColor={activeStubBorder}
          tearProgress={isTearing ? tearProgress : 0}
          tearColor={liveTearColor}
        />

        <div className="relative z-10 w-full pl-3.5 pr-2.5 sm:pl-9 sm:pr-4 py-2.5 sm:py-3 flex items-center justify-end gap-2">
          <LaserBarcode
            vertical
            style={{ color: `color-mix(in srgb, ${entry.color} 45%, var(--text-muted))` }}
            className="w-2 h-8 sm:w-2.5 sm:h-10 opacity-60 shrink-0"
          />
          <div className="text-right min-w-0">
            <div className="text-sm sm:text-lg font-extrabold tabular-nums leading-tight whitespace-nowrap" style={{ color: entry.color }}>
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
