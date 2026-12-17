import type { CSSProperties } from 'react';
import { Archive, RotateCcw, Trash2 } from 'lucide-react';
import type { CurrencyCode } from '../../../shared/types';
import { HaloWatermark, TicketPaperTexture, TicketSawtoothSeam } from '../components/LaserTicketDecor';
import type { UnifiedHealthEntry } from '../components/TearableHealthTicket';
import { fmtCents } from '../utils/format';

export function HealthTrashSection({
  allTrashed,
  today,
  displayCurrency,
  convertToDisplay,
  privacyMask,
  onRestore,
  onPermanentDelete,
  onRestoreAll,
  onEmptyTrash,
}: {
  allTrashed: UnifiedHealthEntry[];
  today: string;
  displayCurrency: CurrencyCode;
  convertToDisplay: (cents: number, fromCurrency: CurrencyCode) => number;
  privacyMask: boolean;
  onRestore: (entry: UnifiedHealthEntry) => void;
  onPermanentDelete: (entry: UnifiedHealthEntry) => void;
  onRestoreAll: () => void;
  onEmptyTrash: () => void;
}) {
  return (
    <div className="space-y-4">
      {allTrashed.length > 0 && (
        <div className="glass-card rounded-[16px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-sub">
            回收站共有 <strong className="text-main tabular-nums">{allTrashed.length}</strong> 条已删除事项；恢复借贷记录会自动同步账户余额。
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onRestoreAll} className="btn-secondary px-3 py-1.5 rounded-[9px] text-xs font-medium cursor-pointer">
              全部恢复
            </button>
            <button type="button" onClick={onEmptyTrash} className="px-3 py-1.5 rounded-[9px] bg-expense-soft text-expense text-xs font-semibold cursor-pointer">
              清空回收站
            </button>
          </div>
        </div>
      )}

      {allTrashed.length === 0 ? (
        <div className="glass-card rounded-[20px] py-14 text-center space-y-2">
          <div className="w-11 h-11 rounded-[12px] bg-accent-soft text-accent flex items-center justify-center mx-auto">
            <Archive className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-main">回收站是空的</div>
          <p className="text-xs text-dim">删除的借款、订阅或计划都会暂存于此，随时可恢复。</p>
        </div>
      ) : (
        <div className="space-y-3">
          {allTrashed.map((entry) => {
            const borderCol = `color-mix(in srgb, ${entry.color} 32%, var(--card-border))`;
            const wrapStyle = { '--ticket-accent': entry.color } as CSSProperties;
            return (
              <div
                key={`${entry.kind}_${entry.id}`}
                style={{ ...wrapStyle, borderColor: borderCol }}
                className="laser-ticket-surface relative rounded-[15px] border flex items-stretch overflow-hidden"
              >
                <TicketPaperTexture />
                <HaloWatermark
                  color={entry.color}
                  className="absolute right-[210px] top-1/2 -translate-y-1/2 w-20 h-20 z-[2] opacity-65"
                />
                <div
                  aria-hidden="true"
                  className="relative z-[3] w-2 shrink-0 overflow-hidden"
                  style={{
                    background: `linear-gradient(180deg, ${entry.color} 0%, color-mix(in srgb, ${entry.color} 72%, #ffffff) 100%)`,
                  }}
                >
                  <div className="absolute inset-0 ba-stripe-bar opacity-70" />
                </div>

                <div className="relative z-10 flex-1 min-w-0 px-4 py-3.5 flex flex-col justify-center">
                  <div className="text-sm font-bold text-main flex items-center gap-2">
                    <span
                      className="inline-block -skew-x-12 text-[10px] font-extrabold px-2 py-0.5 text-white shrink-0"
                      style={{ background: entry.color }}
                    >
                      <span className="inline-block skew-x-12">{entry.badge}</span>
                    </span>
                    <span className="truncate">{entry.title}</span>
                  </div>
                  <div className="text-xs text-sub/80 mt-1 tabular-nums">
                    原日期 {entry.date} · 删除于 {(entry.data.deletedAt || today).slice(0, 10)}
                  </div>
                </div>

                <div className="relative z-10 flex items-center shrink-0">
                  <TicketSawtoothSeam
                    orientation="vertical"
                    strokeColor={borderCol}
                    className="absolute top-0 bottom-0 left-0 h-full w-[8px] z-20"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-[7px] -left-[7px] w-3.5 h-3.5 rounded-full border-b z-30"
                    style={{ background: 'var(--bg-base)', borderColor: borderCol }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-[7px] -left-[7px] w-3.5 h-3.5 rounded-full border-t z-30"
                    style={{ background: 'var(--bg-base)', borderColor: borderCol }}
                  />
                  <div
                    className="h-full pl-5 pr-3.5 sm:pr-4 py-3 flex items-center gap-2"
                    style={{ background: 'var(--laser-stub-fill)' }}
                  >
                    <span className="font-extrabold tabular-nums text-sub text-sm mr-1">
                      {fmtCents(convertToDisplay(entry.data.amountCents, entry.data.currency), displayCurrency, {
                        masked: privacyMask,
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRestore(entry)}
                      className="px-2.5 py-1.5 rounded-[9px] bg-income-soft text-income text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> 恢复
                    </button>
                    <button
                      type="button"
                      onClick={() => onPermanentDelete(entry)}
                      className="p-1.5 rounded-[9px] hover:bg-expense-soft text-dim hover:text-expense cursor-pointer"
                      title="彻底删除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
