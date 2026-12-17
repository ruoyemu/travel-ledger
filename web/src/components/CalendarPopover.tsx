import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useApp, type PeriodMode } from '../context/AppContext';
import { getWeekRange } from '../utils/format';

export function CalendarPopover({
  open,
  onClose,
  anchorRef,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef?: RefObject<HTMLElement | null>;
}) {
  const { year, month, selectedDay, periodMode, setPeriod, transactions } = useApp();
  const [tab, setTab] = useState<PeriodMode>(periodMode);
  const [viewYear, setViewYear] = useState(year);
  const [viewMonth, setViewMonth] = useState(month);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 80, left: 16 });
  const desktopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setTab(periodMode);
    setViewYear(year);
    setViewMonth(month);

    const updatePos = () => {
      if (!anchorRef?.current) return;
      const rect = anchorRef.current.getBoundingClientRect();
      const width = 330;
      const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left));
      const top = Math.min(window.innerHeight - 390, rect.bottom + 10);
      setPos({ top: Math.max(12, top), left });
    };

    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [open, periodMode, year, month, anchorRef]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (desktopRef.current && desktopRef.current.contains(target)) return;
      if (anchorRef?.current && anchorRef.current.contains(target)) return;
      onClose();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, onClose, anchorRef]);

  const activeDateSet = useMemo(() => new Set(transactions.map((t) => t.date)), [transactions]);
  const activeMonthSet = useMemo(() => new Set(transactions.map((t) => t.date.slice(0, 7))), [transactions]);
  const activeYearSet = useMemo(() => new Set(transactions.map((t) => t.date.slice(0, 4))), [transactions]);

  const now = new Date();
  const selectedWeek = useMemo(() => {
    if (periodMode !== 'week') return null;
    return getWeekRange(year, month, selectedDay || now.getDate());
  }, [periodMode, year, month, selectedDay]);

  // Distinct weeks covering the viewed month (for mobile vertical scrollable list)
  const mobileWeeks = useMemo(() => {
    const daysInM = new Date(viewYear, viewMonth, 0).getDate();
    const seen = new Set<string>();
    const list: Array<{ startIso: string; endIso: string; label: string; anchorYear: number; anchorMonth: number; anchorDay: number; hasTx: boolean }> = [];
    for (let d = 1; d <= daysInM; d++) {
      const wk = getWeekRange(viewYear, viewMonth, d);
      if (seen.has(wk.startIso)) continue;
      seen.add(wk.startIso);
      const hasTx = wk.days.some((dayObj) => activeDateSet.has(dayObj.iso));
      list.push({
        startIso: wk.startIso,
        endIso: wk.endIso,
        label: `${wk.start.getMonth() + 1}月${wk.start.getDate()}日 – ${wk.end.getMonth() + 1}月${wk.end.getDate()}日`,
        anchorYear: wk.start.getFullYear(),
        anchorMonth: wk.start.getMonth() + 1,
        anchorDay: wk.start.getDate(),
        hasTx,
      });
    }
    return list;
  }, [viewYear, viewMonth, activeDateSet]);

  if (!open) return null;

  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
  const firstDow = (new Date(viewYear, viewMonth - 1, 1).getDay() + 6) % 7;

  const stepGrid = (delta: number) => {
    if (tab === 'week') {
      const d = new Date(viewYear, viewMonth - 1 + delta, 1);
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth() + 1);
    } else if (tab === 'month') {
      setViewYear((y) => y + delta);
    } else {
      setViewYear((y) => y + delta * 9);
    }
  };

  const mobileYears = Array.from({ length: 11 }, (_, i) => now.getFullYear() + 1 - i);
  const mobileMonths = Array.from({ length: 12 }, (_, i) => i + 1);

  const jumpQuick = (kind: 'thisWeek' | 'thisMonth' | 'thisYear') => {
    if (kind === 'thisWeek') {
      setPeriod({ year: now.getFullYear(), month: now.getMonth() + 1, selectedDay: now.getDate(), periodMode: 'week' });
    } else if (kind === 'thisMonth') {
      setPeriod({ year: now.getFullYear(), month: now.getMonth() + 1, selectedDay: null, periodMode: 'month' });
    } else {
      setPeriod({ year: now.getFullYear(), selectedDay: null, periodMode: 'year' });
    }
    onClose();
  };

  return createPortal(
    <>
      {/* ==================== MOBILE (< 680px): VERTICAL SCROLLABLE PICKER SHEET ==================== */}
      <div className="desk:hidden fixed inset-0 z-[80] flex items-end justify-center">
        <div onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
        <div className="relative w-full glass-modal rounded-t-[25px] p-5 space-y-4 max-h-[82vh] flex flex-col view-enter">
          <div className="w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto shrink-0" />
          <div className="flex items-center justify-between shrink-0">
            <span className="font-serif-display text-lg font-semibold text-main">选择统计周期</span>
            <button type="button" onClick={onClose} className="w-8 h-8 rounded-[10px] btn-secondary flex items-center justify-center text-sub">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="segmented-track grid grid-cols-3 gap-1 text-xs font-medium shrink-0">
            {(['week', 'month', 'year'] as PeriodMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setTab(m)}
                className={`segmented-pill py-2 ${tab === m ? 'active-solid' : ''}`}
              >
                {m === 'week' ? '按周' : m === 'month' ? '按月' : '按年'}
              </button>
            ))}
          </div>

          {tab !== 'year' && (
            <div className="flex items-center gap-2 text-xs shrink-0">
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="input-surface flex-1 px-3 py-2.5 rounded-[11px] font-semibold text-main tabular-nums"
              >
                {mobileYears.map((y) => (
                  <option key={y} value={y}>{y}年</option>
                ))}
              </select>
              {tab === 'week' && (
                <select
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="input-surface flex-1 px-3 py-2.5 rounded-[11px] font-semibold text-main tabular-nums"
                >
                  {mobileMonths.map((m) => (
                    <option key={m} value={m}>{m}月</option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Scrollable Vertical List */}
          <div className="flex-1 overflow-y-auto divide-y divide-hairline border border-line rounded-[14px] bg-[rgba(var(--card-rgb),0.7)] min-h-[220px]">
            {tab === 'year' &&
              mobileYears.map((y) => {
                const isSel = periodMode === 'year' && year === y;
                const hasTx = activeYearSet.has(String(y));
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => {
                      setPeriod({ year: y, selectedDay: null, periodMode: 'year' });
                      onClose();
                    }}
                    className={`w-full px-4 py-3 text-sm flex items-center justify-between transition ${
                      isSel ? 'bg-accent-soft text-accent font-semibold' : 'text-main hover:bg-[var(--hover-bg)]'
                    }`}
                  >
                    <span className="tabular-nums">{y} 年 全年</span>
                    <span className="flex items-center gap-2 text-xs">
                      {hasTx && <span className="px-2 py-0.5 rounded-full text-[10px] bg-accent-soft text-accent">有账单</span>}
                      {isSel && <Check className="w-4 h-4" />}
                    </span>
                  </button>
                );
              })}

            {tab === 'month' &&
              mobileMonths.map((m) => {
                const key = `${viewYear}-${String(m).padStart(2, '0')}`;
                const isSel = periodMode === 'month' && year === viewYear && month === m;
                const hasTx = activeMonthSet.has(key);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setPeriod({ year: viewYear, month: m, selectedDay: null, periodMode: 'month' });
                      onClose();
                    }}
                    className={`w-full px-4 py-3 text-sm flex items-center justify-between transition ${
                      isSel ? 'bg-accent-soft text-accent font-semibold' : 'text-main hover:bg-[var(--hover-bg)]'
                    }`}
                  >
                    <span className="tabular-nums">{viewYear}年 {String(m).padStart(2, '0')}月</span>
                    <span className="flex items-center gap-2 text-xs">
                      {hasTx && <span className="px-2 py-0.5 rounded-full text-[10px] bg-accent-soft text-accent">有账单</span>}
                      {isSel && <Check className="w-4 h-4" />}
                    </span>
                  </button>
                );
              })}

            {tab === 'week' &&
              mobileWeeks.map((wk) => {
                const isSel = selectedWeek?.startIso === wk.startIso;
                return (
                  <button
                    key={wk.startIso}
                    type="button"
                    onClick={() => {
                      setPeriod({ year: wk.anchorYear, month: wk.anchorMonth, selectedDay: wk.anchorDay, periodMode: 'week' });
                      onClose();
                    }}
                    className={`w-full px-4 py-3 text-sm flex items-center justify-between transition ${
                      isSel ? 'bg-accent-soft text-accent font-semibold' : 'text-main hover:bg-[var(--hover-bg)]'
                    }`}
                  >
                    <span className="tabular-nums">{wk.label}</span>
                    <span className="flex items-center gap-2 text-xs">
                      {wk.hasTx && <span className="px-2 py-0.5 rounded-full text-[10px] bg-accent-soft text-accent">有账单</span>}
                      {isSel && <Check className="w-4 h-4" />}
                    </span>
                  </button>
                );
              })}
          </div>

          <div className="pt-2 border-t border-hairline flex items-center gap-2 text-xs shrink-0">
            <button type="button" onClick={() => jumpQuick('thisWeek')} className="flex-1 py-2.5 rounded-[11px] btn-secondary font-medium">本周</button>
            <button type="button" onClick={() => jumpQuick('thisMonth')} className="flex-1 py-2.5 rounded-[11px] btn-secondary font-medium">本月</button>
            <button type="button" onClick={() => jumpQuick('thisYear')} className="flex-1 py-2.5 rounded-[11px] btn-secondary font-medium">今年</button>
          </div>
        </div>
      </div>

      {/* ==================== DESKTOP (>= 680px): TOP-LEVEL PORTAL CALENDAR POPOVER ==================== */}
      <div
        ref={desktopRef}
        style={{ top: pos.top, left: pos.left }}
        className="hidden desk:block fixed w-[330px] glass-modal rounded-[18px] p-4 z-[80] space-y-3 view-enter"
      >
        <div className="segmented-track grid grid-cols-3 gap-1 text-xs font-medium">
          {(['week', 'month', 'year'] as PeriodMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setTab(m)}
              className={`segmented-pill py-1.5 ${tab === m ? 'active-solid' : ''}`}
            >
              {m === 'week' ? '按周' : m === 'month' ? '按月' : '按年'}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between px-1">
          <button type="button" onClick={() => stepGrid(-1)} className="w-8 h-8 rounded-[9px] hover:bg-[var(--hover-bg)] text-sub flex items-center justify-center">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="font-serif-display text-sm font-semibold text-main tabular-nums">
            {tab === 'week'
              ? `${viewYear}年 ${viewMonth}月`
              : tab === 'month'
                ? `${viewYear}年`
                : `${viewYear - 4} - ${viewYear + 4}`}
          </div>
          <button type="button" onClick={() => stepGrid(1)} className="w-8 h-8 rounded-[9px] hover:bg-[var(--hover-bg)] text-sub flex items-center justify-center">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {tab === 'week' && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-dim font-medium">
              <div>一</div><div>二</div><div>三</div><div>四</div><div>五</div><div className="text-expense">六</div><div className="text-expense">日</div>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: firstDow }).map((_, idx) => (
                <div key={`pad-${idx}`} />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                const iso = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const hasTx = activeDateSet.has(iso);
                const inSelectedWeek =
                  selectedWeek !== null && iso >= selectedWeek.startIso && iso <= selectedWeek.endIso;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setPeriod({ year: viewYear, month: viewMonth, selectedDay: d, periodMode: 'week' });
                      onClose();
                    }}
                    className={`h-8 rounded-[9px] text-xs tabular-nums relative flex flex-col items-center justify-center transition ${
                      inSelectedWeek ? 'bg-accent text-white font-semibold' : 'hover:bg-[var(--hover-bg)] text-main'
                    }`}
                  >
                    <span>{d}</span>
                    {hasTx && <span className={`w-1 h-1 rounded-full ${inSelectedWeek ? 'bg-white' : 'bg-accent'}`} />}
                  </button>
                );
              })}
            </div>
            <div className="text-[11px] text-dim text-center">点击任意日期即可选中该自然周（周一至周日）</div>
          </div>
        )}

        {tab === 'month' && (
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const key = `${viewYear}-${String(m).padStart(2, '0')}`;
              const hasTx = activeMonthSet.has(key);
              const isSelected = periodMode === 'month' && year === viewYear && month === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setPeriod({ year: viewYear, month: m, selectedDay: null, periodMode: 'month' });
                    onClose();
                  }}
                  className={`py-2.5 rounded-[10px] text-xs font-medium flex flex-col items-center gap-1 transition ${
                    isSelected ? 'bg-accent text-white font-semibold' : 'input-surface hover:border-[var(--accent)] text-main'
                  }`}
                >
                  <span>{m}月</span>
                  {hasTx && <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-accent'}`} />}
                </button>
              );
            })}
          </div>
        )}

        {tab === 'year' && (
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 9 }, (_, i) => viewYear - 4 + i).map((y) => {
              const hasTx = activeYearSet.has(String(y));
              const isSelected = periodMode === 'year' && year === y;
              return (
                <button
                  key={y}
                  type="button"
                  onClick={() => {
                    setPeriod({ year: y, selectedDay: null, periodMode: 'year' });
                    onClose();
                  }}
                  className={`py-2.5 rounded-[10px] text-xs tabular-nums flex flex-col items-center gap-1 transition ${
                    isSelected ? 'bg-accent text-white font-semibold' : 'input-surface hover:border-[var(--accent)] text-main'
                  }`}
                >
                  <span>{y}</span>
                  {hasTx && <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-accent'}`} />}
                </button>
              );
            })}
          </div>
        )}

        <div className="pt-2.5 border-t border-hairline flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => jumpQuick('thisWeek')} className="px-2.5 py-1 rounded-[8px] btn-secondary text-sub">本周</button>
            <button type="button" onClick={() => jumpQuick('thisMonth')} className="px-2.5 py-1 rounded-[8px] btn-secondary text-sub">本月</button>
            <button type="button" onClick={() => jumpQuick('thisYear')} className="px-2.5 py-1 rounded-[8px] btn-secondary text-sub">今年</button>
          </div>
          <span className="text-dim flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-accent inline-block" />
            有账单
          </span>
        </div>
      </div>
    </>,
    document.body
  );
}
