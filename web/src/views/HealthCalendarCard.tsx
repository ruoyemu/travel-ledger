import { useMemo } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { AccountItem, LoanItem, PlannedExpenseItem, SubscriptionItem } from '../../../shared/types';
import { HEALTH_ENTRY_COLORS, type UnifiedHealthEntry } from '../components/TearableHealthTicket';
import { daysBetweenIso } from '../utils/format';
import { isValidIsoDate } from '../utils/ledgerMath';

export function buildHealthEntryMeta(
  entry: UnifiedHealthEntry,
  today: string,
  accMap: Map<string, AccountItem>
): { subtitleText: string; noteText: string; isCompleted: boolean } {
  if (entry.kind === 'plan') {
    const p = entry.data;
    const left = isValidIsoDate(p.targetDate) ? daysBetweenIso(today, p.targetDate) : 0;
    const statusText = p.done ? '已完成并入账' : left === 0 ? '今天到期' : left > 0 ? `还剩 ${left} 天` : `已过 ${-left} 天`;
    return {
      subtitleText: `${p.targetDate} ${p.remindTime} · ${statusText}`,
      noteText: p.note,
      isCompleted: p.done,
    };
  }
  if (entry.kind === 'sub') {
    const s = entry.data;
    const isPaid = Boolean(s.paidCycleDate && s.paidCycleDate === s.nextDate);
    const accName = (s.accountId && accMap.get(s.accountId)?.name) || '默认账户';
    return {
      subtitleText: `${s.cycle} · 下次 ${s.nextDate} · ${accName}${isPaid ? ' · 本期已扣款' : ''}`,
      noteText: '',
      isCompleted: isPaid,
    };
  }
  const l = entry.data;
  return {
    subtitleText: `${l.date} · ${accMap.get(l.accountId)?.name || '账户'}${l.settled ? ' · 已结清' : ''}`,
    noteText: l.note,
    isCompleted: l.settled,
  };
}

export function toUnifiedHealthEntries(
  plans: PlannedExpenseItem[],
  subs: SubscriptionItem[],
  loans: LoanItem[]
): UnifiedHealthEntry[] {
  return [
    ...plans.map((p): UnifiedHealthEntry => ({
      kind: 'plan',
      id: p.id,
      date: p.targetDate,
      title: p.title,
      color: HEALTH_ENTRY_COLORS.plan,
      badge: '计划',
      data: p,
    })),
    ...subs.map((s): UnifiedHealthEntry => ({
      kind: 'sub',
      id: s.id,
      date: s.nextDate,
      title: s.name,
      color: HEALTH_ENTRY_COLORS.sub,
      badge: '订阅',
      data: s,
    })),
    ...loans.map((l): UnifiedHealthEntry => ({
      kind: 'loan',
      id: l.id,
      date: l.date,
      title: `${l.person} · ${l.direction === 'lend' ? '借出' : '借入'}`,
      color: l.direction === 'lend' ? HEALTH_ENTRY_COLORS.lend : HEALTH_ENTRY_COLORS.borrow,
      badge: l.direction === 'lend' ? '借出' : '借入',
      data: l,
    })),
  ];
}

export function HealthCalendarCard({
  entries,
  calYear,
  calMonth,
  today,
  selectedDate,
  onSelectDate,
  onStepMonth,
  onResetToday,
}: {
  entries: UnifiedHealthEntry[];
  calYear: number;
  calMonth: number;
  today: string;
  selectedDate: string | null;
  onSelectDate: (iso: string | null) => void;
  onStepMonth: (delta: number) => void;
  onResetToday: () => void;
}) {
  const entriesByDate = useMemo(() => {
    const map = new Map<string, UnifiedHealthEntry[]>();
    for (const item of entries) {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [entries]);

  const daysInMonth = new Date(calYear, calMonth, 0).getDate();
  const firstDow = (new Date(calYear, calMonth - 1, 1).getDay() + 6) % 7;
  const trailingPads = (7 - ((firstDow + daysInMonth) % 7)) % 7;

  return (
    <div className="glass-card rounded-[20px] overflow-hidden">
      {/* Calendar Header */}
      <div className="px-4 sm:px-5 py-3 border-b border-hairline flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onStepMonth(-1)}
            className="w-8 h-8 rounded-[10px] btn-secondary flex items-center justify-center text-sub shrink-0"
            title="上个月"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-serif-display text-base sm:text-lg font-semibold text-main tabular-nums px-1.5">
            {calYear}年 {calMonth}月
          </span>
          <button
            type="button"
            onClick={() => onStepMonth(1)}
            className="w-8 h-8 rounded-[10px] btn-secondary flex items-center justify-center text-sub shrink-0"
            title="下个月"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onResetToday}
            className="btn-secondary px-2.5 h-8 rounded-[9px] text-[11px] font-medium text-sub shrink-0"
          >
            本月
          </button>
        </div>

        <div className="flex items-center gap-2.5 text-[11px] text-dim">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full" style={{ background: HEALTH_ENTRY_COLORS.plan }} /> 计划
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full" style={{ background: HEALTH_ENTRY_COLORS.sub }} /> 订阅
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full" style={{ background: HEALTH_ENTRY_COLORS.lend }} /> 借出
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full" style={{ background: HEALTH_ENTRY_COLORS.borrow }} /> 借入
          </span>
        </div>
      </div>

      {/* Weekday Row */}
      <div className="grid grid-cols-7 border-b border-hairline text-center text-[11px] font-medium text-dim py-1.5 bg-[var(--surface-subtle)]/50">
        <div>一</div>
        <div>二</div>
        <div>三</div>
        <div>四</div>
        <div>五</div>
        <div className="text-expense">六</div>
        <div className="text-expense">日</div>
      </div>

      {/* Month Grid */}
      <div className="grid grid-cols-7 bg-[rgba(var(--card-rgb),0.45)]">
        {Array.from({ length: firstDow }).map((_, idx) => (
          <div key={`pad-l-${idx}`} className="min-h-[50px] sm:min-h-[68px] border-r border-b border-hairline bg-[var(--surface-subtle)]/25" />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
          const iso = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const items = entriesByDate.get(iso) || [];
          const isToday = iso === today;
          const isSelected = selectedDate === iso;
          const colIdx = (firstDow + d - 1) % 7;

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectDate(isSelected ? null : iso)}
              className={`min-h-[50px] sm:min-h-[68px] p-1 sm:p-1.5 border-b border-hairline ${
                colIdx < 6 ? 'border-r' : ''
              } flex flex-col items-center sm:items-stretch justify-between transition cursor-pointer ${
                isSelected
                  ? 'bg-accent-soft ring-1 ring-inset ring-[var(--accent)]'
                  : 'hover:bg-[var(--hover-bg)]'
              }`}
            >
              <div className="flex items-center justify-center sm:justify-between w-full">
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
                {items.length > 0 && (
                  <span className="hidden sm:inline text-[10px] text-dim tabular-nums">{items.length}</span>
                )}
              </div>

              {items.length > 0 && (
                <>
                  {/* Mobile compact color markers */}
                  <div className="sm:hidden flex items-center justify-center gap-0.5 flex-wrap mt-1">
                    {items.slice(0, 4).map((it) => (
                      <span
                        key={`${it.kind}_${it.id}`}
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: it.color }}
                      />
                    ))}
                    {items.length > 4 && (
                      <span className="text-[9px] text-dim leading-none">+{items.length - 4}</span>
                    )}
                  </div>

                  {/* Desktop compact titled pills */}
                  <div className="hidden sm:flex flex-col gap-0.5 mt-1 w-full overflow-hidden">
                    {items.slice(0, 2).map((it) => (
                      <div
                        key={`${it.kind}_${it.id}`}
                        className="px-1.5 py-0.5 rounded-[5px] text-[10px] leading-tight truncate text-left font-medium"
                        style={{
                          backgroundColor: `${it.color}1e`,
                          color: it.color,
                        }}
                      >
                        {it.title}
                      </div>
                    ))}
                    {items.length > 2 && (
                      <div className="text-[9px] text-dim pl-1 text-left">+{items.length - 2} 项</div>
                    )}
                  </div>
                </>
              )}
            </button>
          );
        })}
        {Array.from({ length: trailingPads }).map((_, idx) => (
          <div
            key={`pad-r-${idx}`}
            className={`min-h-[50px] sm:min-h-[68px] border-b border-hairline bg-[var(--surface-subtle)]/25 ${
              idx < trailingPads - 1 ? 'border-r' : ''
            }`}
          />
        ))}
      </div>

      {selectedDate && (
        <div className="px-4 py-2 border-t border-hairline bg-accent-soft/60 flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-accent tabular-nums">已选日期：{selectedDate}</span>
          <button
            type="button"
            onClick={() => onSelectDate(null)}
            className="inline-flex items-center gap-1 text-accent font-semibold hover:underline cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> 显示全部日期
          </button>
        </div>
      )}
    </div>
  );
}
