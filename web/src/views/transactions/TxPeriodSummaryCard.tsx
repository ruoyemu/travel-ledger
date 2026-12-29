import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import type { CurrencyCode, TransactionItem, TransactionType } from '../../../../shared/types';
import { CalendarPopover } from '../../components/CalendarPopover';
import { SegmentedSlider } from '../../components/SegmentedSlider';
import type { PeriodMode } from '../../context/AppContext';
import { fmtCents, todayIso } from '../../utils/format';

function fmtCompactCell(cents: number, masked: boolean): string {
  if (masked) return '••';
  const abs = Math.abs(cents) / 100;
  if (abs >= 10000) return `${(abs / 10000).toFixed(1)}w`;
  if (abs >= 1000) return `${(abs / 1000).toFixed(1)}k`;
  if (abs >= 100 || Number.isInteger(abs)) return String(Math.round(abs));
  return abs.toFixed(1);
}

export function TxPeriodSummaryCard({
  periodMode,
  year,
  month,
  weekDays,
  periodLabel,
  fileSlug,
  periodTxs,
  selectedDate,
  onSelectDate,
  onJumpToMonth,
  onSelectMode,
  onStepPeriod,
  scopeStats,
  typeFilter,
  onChangeTypeFilter,
  filteredTxs,
  displayCurrency,
  convertCnyToDisplay,
  privacyMask,
  onExportDone,
}: {
  periodMode: PeriodMode;
  year: number;
  month: number;
  weekDays: Array<{ iso: string; weekdayLabel: string }>;
  periodLabel: string;
  fileSlug: string;
  periodTxs: TransactionItem[];
  selectedDate: string | null;
  onSelectDate: (iso: string | null) => void;
  onJumpToMonth: (targetMonth: number) => void;
  onSelectMode: (mode: PeriodMode) => void;
  onStepPeriod: (delta: number) => void;
  scopeStats: {
    incSum: number;
    expSum: number;
    trfSum: number;
    net: number;
  };
  typeFilter: 'all' | TransactionType;
  onChangeTypeFilter: (next: 'all' | TransactionType) => void;
  filteredTxs: TransactionItem[];
  displayCurrency: CurrencyCode;
  convertCnyToDisplay: (cnyCents: number) => number;
  privacyMask: boolean;
  onExportDone: () => void;
}) {
  const [calOpen, setCalOpen] = useState(false);
  const calAnchorRef = useRef<HTMLDivElement>(null);
  const today = todayIso();

  const dailyTotals = useMemo(() => {
    const map = new Map<string, { inc: number; exp: number; trf: number }>();
    for (const tx of periodTxs) {
      const cur = map.get(tx.date) || { inc: 0, exp: 0, trf: 0 };
      if (tx.type === 'income') cur.inc += tx.baseAmountCents;
      else if (tx.type === 'expense') cur.exp += tx.baseAmountCents;
      else cur.trf += tx.baseAmountCents;
      map.set(tx.date, cur);
    }
    return map;
  }, [periodTxs]);

  const monthlyTotals = useMemo(() => {
    const map = new Map<number, { inc: number; exp: number; count: number }>();
    for (const tx of periodTxs) {
      const m = Number(tx.date.slice(5, 7));
      if (!Number.isFinite(m)) continue;
      const cur = map.get(m) || { inc: 0, exp: 0, count: 0 };
      if (tx.type === 'income') cur.inc += tx.baseAmountCents;
      else if (tx.type === 'expense') cur.exp += tx.baseAmountCents;
      cur.count += 1;
      map.set(m, cur);
    }
    return map;
  }, [periodTxs]);

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDow = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const trailingPads = (7 - ((firstDow + daysInMonth) % 7)) % 7;

  const handleExportCsv = () => {
    const header = '日期,类型,币种,金额,折合CNY,备注';
    const rows = filteredTxs.map((t) =>
      [
        t.date,
        t.type,
        t.currency,
        (t.amountCents / 100).toFixed(2),
        (t.baseAmountCents / 100).toFixed(2),
        `"${t.note.replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob(['\uFEFF' + [header, ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `travel-ledger-${fileSlug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onExportDone();
  };

  return (
    <div className="glass-card rounded-[18px] overflow-hidden">
      {/* Header Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-hairline flex flex-wrap items-center justify-between gap-2.5">
        <div ref={calAnchorRef} className="flex items-center gap-1.5 sm:gap-2 relative">
          <button
            type="button"
            onClick={() => onStepPeriod(-1)}
            className="w-8 h-8 rounded-[10px] btn-secondary flex items-center justify-center text-sub shrink-0"
            title="上一周期"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCalOpen((o) => !o)}
            className="px-2.5 sm:px-3 py-1 rounded-[9px] hover:bg-[var(--hover-bg)] font-serif-display text-base sm:text-lg font-semibold text-main tabular-nums whitespace-nowrap"
          >
            {periodLabel}
          </button>
          <button
            type="button"
            onClick={() => onStepPeriod(1)}
            className="w-8 h-8 rounded-[10px] btn-secondary flex items-center justify-center text-sub shrink-0"
            title="下一周期"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <CalendarPopover open={calOpen} onClose={() => setCalOpen(false)} anchorRef={calAnchorRef} />
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <SegmentedSlider<PeriodMode>
            variant="card"
            ariaLabel="周期模式"
            value={periodMode}
            onChange={onSelectMode}
            options={[
              { value: 'week', label: '周' },
              { value: 'month', label: '月' },
              { value: 'year', label: '年' },
            ]}
            className="grid grid-cols-3 text-xs font-medium"
            buttonClassName="px-2.5 sm:px-3 py-1"
          />

          <button
            type="button"
            onClick={handleExportCsv}
            title="导出当前视图 CSV"
            aria-label="导出当前视图 CSV"
            className="sm:hidden w-8 h-8 rounded-[10px] btn-secondary inline-flex items-center justify-center text-sub shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="hidden sm:inline-flex btn-secondary px-3 py-1.5 rounded-[10px] text-xs font-medium items-center gap-1.5 shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> 导出视图
          </button>
        </div>
      </div>

      {/* Embedded Calendar Table */}
      <div className="border-b border-hairline bg-[rgba(var(--card-rgb),0.45)]">
        {periodMode === 'month' && (
          <>
            <div className="grid grid-cols-7 border-b border-hairline text-center text-[11px] font-medium text-dim py-1.5 bg-[var(--surface-subtle)]/50">
              <div>一</div>
              <div>二</div>
              <div>三</div>
              <div>四</div>
              <div>五</div>
              <div className="text-expense">六</div>
              <div className="text-expense">日</div>
            </div>
            <div className="grid grid-cols-7">
              {Array.from({ length: firstDow }).map((_, idx) => (
                <div key={`pad-l-${idx}`} className="min-h-[52px] sm:min-h-[60px] border-r border-b border-hairline bg-[var(--surface-subtle)]/25" />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const stat = dailyTotals.get(iso);
                const isToday = iso === today;
                const isSelected = selectedDate === iso;
                const colIdx = (firstDow + d - 1) % 7;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => onSelectDate(isSelected ? null : iso)}
                    className={`min-h-[52px] sm:min-h-[60px] p-1 sm:p-1.5 border-b border-hairline ${
                      colIdx < 6 ? 'border-r' : ''
                    } flex flex-col items-center justify-between text-center transition cursor-pointer ${
                      isSelected
                        ? 'bg-accent-soft ring-1 ring-inset ring-[var(--accent)]'
                        : 'hover:bg-[var(--hover-bg)]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full text-[11px] sm:text-xs font-semibold tabular-nums flex items-center justify-center ${
                        isSelected
                          ? 'bg-accent text-[var(--on-accent)]'
                          : isToday
                            ? 'ring-1 ring-[var(--accent)] text-accent'
                            : 'text-main'
                      }`}
                    >
                      {d}
                    </span>
                    <div className="w-full space-y-0.5 leading-none min-h-[20px] flex flex-col items-center justify-end">
                      {stat && stat.inc > 0 && (
                        <span className="text-[9px] sm:text-[10px] font-medium tabular-nums text-income truncate max-w-full">
                          +{fmtCompactCell(convertCnyToDisplay(stat.inc), privacyMask)}
                        </span>
                      )}
                      {stat && stat.exp !== 0 && (
                        <span
                          className={`text-[9px] sm:text-[10px] font-medium tabular-nums truncate max-w-full ${
                            stat.exp < 0 ? 'text-income' : 'text-expense'
                          }`}
                        >
                          {stat.exp < 0 ? '+' : '-'}
                          {fmtCompactCell(convertCnyToDisplay(Math.abs(stat.exp)), privacyMask)}
                        </span>
                      )}
                      {stat && stat.inc === 0 && stat.exp === 0 && stat.trf > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#6366f1]" />
                      )}
                    </div>
                  </button>
                );
              })}
              {Array.from({ length: trailingPads }).map((_, idx) => (
                <div
                  key={`pad-r-${idx}`}
                  className={`min-h-[52px] sm:min-h-[60px] border-b border-hairline bg-[var(--surface-subtle)]/25 ${
                    idx < trailingPads - 1 ? 'border-r' : ''
                  }`}
                />
              ))}
            </div>
          </>
        )}

        {periodMode === 'week' && (
          <>
            <div className="grid grid-cols-7 border-b border-hairline text-center text-[11px] font-medium text-dim py-1.5 bg-[var(--surface-subtle)]/50">
              {weekDays.map((wd, i) => (
                <div key={wd.iso} className={i >= 5 ? 'text-expense' : ''}>
                  {wd.weekdayLabel.replace('周', '')}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-hairline">
              {weekDays.map((wd) => {
                const stat = dailyTotals.get(wd.iso);
                const isToday = wd.iso === today;
                const isSelected = selectedDate === wd.iso;
                const dayNum = Number(wd.iso.slice(8, 10));
                return (
                  <button
                    key={wd.iso}
                    type="button"
                    onClick={() => onSelectDate(isSelected ? null : wd.iso)}
                    className={`min-h-[62px] p-1.5 flex flex-col items-center justify-between transition cursor-pointer ${
                      isSelected ? 'bg-accent-soft ring-1 ring-inset ring-[var(--accent)]' : 'hover:bg-[var(--hover-bg)]'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full text-xs font-semibold tabular-nums flex items-center justify-center ${
                        isSelected
                          ? 'bg-accent text-[var(--on-accent)]'
                          : isToday
                            ? 'ring-1 ring-[var(--accent)] text-accent'
                            : 'text-main'
                      }`}
                    >
                      {dayNum}
                    </span>
                    <div className="w-full space-y-0.5 leading-none flex flex-col items-center">
                      {stat && stat.inc > 0 && (
                        <span className="text-[9px] sm:text-[10px] font-medium tabular-nums text-income truncate max-w-full">
                          +{fmtCompactCell(convertCnyToDisplay(stat.inc), privacyMask)}
                        </span>
                      )}
                      {stat && stat.exp !== 0 && (
                        <span
                          className={`text-[9px] sm:text-[10px] font-medium tabular-nums truncate max-w-full ${
                            stat.exp < 0 ? 'text-income' : 'text-expense'
                          }`}
                        >
                          {stat.exp < 0 ? '+' : '-'}
                          {fmtCompactCell(convertCnyToDisplay(Math.abs(stat.exp)), privacyMask)}
                        </span>
                      )}
                      {stat && stat.inc === 0 && stat.exp === 0 && stat.trf > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#6366f1]" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {periodMode === 'year' && (
          <div className="grid grid-cols-3 sm:grid-cols-4">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const stat = monthlyTotals.get(m);
              const isCurrentMonth = today.startsWith(`${year}-${String(m).padStart(2, '0')}`);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onJumpToMonth(m)}
                  className="p-2.5 sm:p-3 border-r border-b border-hairline text-left hover:bg-[var(--hover-bg)] transition cursor-pointer flex flex-col justify-between min-h-[66px]"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-xs font-semibold tabular-nums ${isCurrentMonth ? 'text-accent' : 'text-main'}`}>
                      {m}月
                    </span>
                    {stat && stat.count > 0 && (
                      <span className="text-[10px] text-dim tabular-nums">{stat.count}笔</span>
                    )}
                  </div>
                  <div className="mt-1.5 space-y-0.5 leading-tight">
                    {stat && stat.inc > 0 && (
                      <div className="text-[10px] font-medium tabular-nums text-income truncate">
                        +{fmtCompactCell(convertCnyToDisplay(stat.inc), privacyMask)}
                      </div>
                    )}
                    {stat && stat.exp !== 0 && (
                      <div
                        className={`text-[10px] font-medium tabular-nums truncate ${
                          stat.exp < 0 ? 'text-income' : 'text-expense'
                        }`}
                      >
                        {stat.exp < 0 ? '+' : '-'}
                        {fmtCompactCell(convertCnyToDisplay(Math.abs(stat.exp)), privacyMask)}
                      </div>
                    )}
                    {stat && stat.inc === 0 && stat.exp === 0 && stat.count > 0 && (
                      <div className="text-[10px] font-medium text-[#6366f1]">转账</div>
                    )}
                    {!stat && <div className="text-[10px] text-dim/60">无记录</div>}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {selectedDate && periodMode !== 'year' && (
          <div className="px-3.5 py-2 border-t border-hairline bg-accent-soft/60 flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-accent tabular-nums">已选日期：{selectedDate}</span>
            <button
              type="button"
              onClick={() => onSelectDate(null)}
              className="inline-flex items-center gap-1 text-accent font-semibold hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> 查看全部
            </button>
          </div>
        )}
      </div>

      {/* 4-Column Clickable Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4">
        {(
          [
            {
              key: 'income' as const,
              label: '收入',
              sum: scopeStats.incSum,
              activeBg: 'bg-income-soft',
              barBg: 'bg-[var(--income)]',
              textCls: 'text-income',
              borderCls: 'border-r border-b lg:border-b-0',
            },
            {
              key: 'expense' as const,
              label: '支出',
              sum: scopeStats.expSum,
              activeBg: 'bg-expense-soft',
              barBg: 'bg-[var(--expense)]',
              textCls: 'text-expense',
              borderCls: 'border-b lg:border-b-0 lg:border-r',
            },
            {
              key: 'transfer' as const,
              label: '转账',
              sum: scopeStats.trfSum,
              activeBg: 'bg-[#6366f1]/10',
              barBg: 'bg-[#6366f1]',
              textCls: 'text-[#6366f1]',
              borderCls: 'border-r',
            },
          ] as const
        ).map((cell) => {
          const active = typeFilter === cell.key;
          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => onChangeTypeFilter(active ? 'all' : cell.key)}
              className={`relative min-w-0 text-left px-3.5 py-3 sm:px-5 sm:py-3.5 lg:px-4 ${cell.borderCls} border-hairline transition cursor-pointer ${
                active ? cell.activeBg : 'hover:bg-[var(--hover-bg)]'
              }`}
            >
              {active && <span className={`absolute inset-x-0 bottom-0 h-[3px] ${cell.barBg}`} />}
              <div className="text-xs font-medium text-sub flex items-center justify-between gap-1">
                <span>{cell.label}</span>
                {active && (
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${cell.barBg} ${
                      cell.key === 'income' ? 'text-[var(--on-income)]' : 'text-white'
                    }`}
                  >
                    已筛
                  </span>
                )}
              </div>
              <div
                className={`text-base sm:text-xl lg:text-[16px] xl:text-[20px] font-bold tabular-nums tracking-tight ${cell.textCls} mt-1 truncate`}
              >
                {fmtCents(convertCnyToDisplay(cell.sum), displayCurrency, { masked: privacyMask })}
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => onChangeTypeFilter('all')}
          className="min-w-0 text-left px-3.5 py-3 sm:px-5 sm:py-3.5 lg:px-4 bg-accent text-[var(--on-accent)] transition hover:opacity-95 cursor-pointer"
        >
          <div className="text-xs font-medium opacity-85">结余</div>
          <div className="text-base sm:text-xl lg:text-[16px] xl:text-[20px] font-bold tabular-nums tracking-tight mt-1 truncate">
            {fmtCents(convertCnyToDisplay(scopeStats.net), displayCurrency, { masked: privacyMask })}
          </div>
        </button>
      </div>
    </div>
  );
}
