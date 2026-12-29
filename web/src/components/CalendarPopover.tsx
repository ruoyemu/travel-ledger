import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SegmentedSlider } from './SegmentedSlider';
import { useApp, type PeriodMode } from '../context/AppContext';
import { getWeekRange } from '../utils/format';
import { clampDayInMonth } from '../utils/ledgerMath';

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
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 80,
    left: 12,
    width: 330,
  });
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setTab(periodMode);
    setViewYear(year);
    setViewMonth(month);

    const updatePos = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(330, vw - 24);
      if (!anchorRef?.current) {
        setPos({ top: 80, left: Math.max(12, (vw - width) / 2), width });
        return;
      }
      const rect = anchorRef.current.getBoundingClientRect();
      const preferredLeft = vw < 680 ? (vw - width) / 2 : rect.left;
      const left = Math.max(12, Math.min(vw - width - 12, preferredLeft));
      const estHeight = 350;
      const top = Math.max(12, Math.min(vh - estHeight - 12, rect.bottom + 8));
      setPos({ top, left, width });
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
    const handler = (e: PointerEvent) => {
      const target = e.target as Node;
      if (popoverRef.current && popoverRef.current.contains(target)) return;
      if (anchorRef?.current && anchorRef.current.contains(target)) return;
      onClose();
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [open, onClose, anchorRef]);

  const activeDateSet = useMemo(() => new Set(transactions.map((t) => t.date)), [transactions]);
  const activeMonthSet = useMemo(() => new Set(transactions.map((t) => t.date.slice(0, 7))), [transactions]);
  const activeYearSet = useMemo(() => new Set(transactions.map((t) => t.date.slice(0, 4))), [transactions]);

  const now = new Date();
  const selectedWeek = useMemo(() => {
    if (periodMode !== 'week') return null;
    return getWeekRange(year, month, clampDayInMonth(year, month, selectedDay || now.getDate()));
  }, [periodMode, year, month, selectedDay]);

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

  const jumpQuick = (kind: 'thisMonth' | 'thisYear') => {
    if (kind === 'thisMonth') {
      setPeriod({ year: now.getFullYear(), month: now.getMonth() + 1, selectedDay: null, periodMode: 'month' });
    } else {
      setPeriod({ year: now.getFullYear(), selectedDay: null, periodMode: 'year' });
    }
    onClose();
  };

  return createPortal(
    <div
      ref={popoverRef}
      style={{ top: pos.top, left: pos.left, width: pos.width }}
      className="fixed glass-modal rounded-[18px] p-4 z-[80] max-h-[calc(100vh-24px)] overflow-y-auto space-y-3 view-enter"
    >
      <SegmentedSlider<PeriodMode>
        variant="solid"
        ariaLabel="统计周期类型"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'week', label: '按周' },
          { value: 'month', label: '按月' },
          { value: 'year', label: '按年' },
        ]}
        className="grid grid-cols-3 gap-1 text-xs font-medium"
        buttonClassName="py-1.5"
      />

      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          onClick={() => stepGrid(-1)}
          className="w-8 h-8 rounded-[9px] hover:bg-[var(--hover-bg)] text-sub flex items-center justify-center"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="font-serif-display text-sm font-semibold text-main tabular-nums">
          {tab === 'week'
            ? `${viewYear}年 ${viewMonth}月`
            : tab === 'month'
              ? `${viewYear}年`
              : `${viewYear - 4} - ${viewYear + 4}`}
        </div>
        <button
          type="button"
          onClick={() => stepGrid(1)}
          className="w-8 h-8 rounded-[9px] hover:bg-[var(--hover-bg)] text-sub flex items-center justify-center"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {tab === 'week' && (
        <div className="space-y-1.5">
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-dim font-medium">
            <div>一</div>
            <div>二</div>
            <div>三</div>
            <div>四</div>
            <div>五</div>
            <div className="text-expense">六</div>
            <div className="text-expense">日</div>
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
                    inSelectedWeek
                      ? 'bg-accent text-[var(--on-accent)] font-semibold'
                      : 'hover:bg-[var(--hover-bg)] text-main'
                  }`}
                >
                  <span>{d}</span>
                  {hasTx && (
                    <span
                      className={`w-1 h-1 rounded-full ${inSelectedWeek ? 'bg-[var(--on-accent)]' : 'bg-accent'}`}
                    />
                  )}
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
                  isSelected
                    ? 'bg-accent text-[var(--on-accent)] font-semibold'
                    : 'input-surface hover:border-[var(--accent)] text-main'
                }`}
              >
                <span>{m}月</span>
                {hasTx && (
                  <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-[var(--on-accent)]' : 'bg-accent'}`} />
                )}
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
                  isSelected
                    ? 'bg-accent text-[var(--on-accent)] font-semibold'
                    : 'input-surface hover:border-[var(--accent)] text-main'
                }`}
              >
                <span>{y}</span>
                {hasTx && (
                  <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-[var(--on-accent)]' : 'bg-accent'}`} />
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="pt-2.5 border-t border-hairline flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => jumpQuick('thisMonth')} className="px-2.5 py-1 rounded-[8px] btn-secondary text-sub">
            本月
          </button>
          <button type="button" onClick={() => jumpQuick('thisYear')} className="px-2.5 py-1 rounded-[8px] btn-secondary text-sub">
            今年
          </button>
        </div>
        <span className="text-dim flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-accent inline-block" />
          有账单
        </span>
      </div>
    </div>,
    document.body
  );
}
