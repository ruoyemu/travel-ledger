import { useEffect, useMemo, useRef } from 'react';
import Chart from 'chart.js/auto';
import type { CategoryItem, CurrencyCode, ThemeId, TransactionItem } from '../../../../shared/types';
import type { PeriodMode } from '../../context/AppContext';
import { fmtCents, formatDateIso } from '../../utils/format';
import { DynamicIcon } from '../../utils/icons';

export function DashboardRhythmSection({
  periodMode,
  flowFocus,
  year,
  month,
  weekRange,
  focusTxs,
  catMap,
  displayCurrency,
  convertCnyToDisplay,
  privacyMask,
  theme,
  fmtDisp,
}: {
  periodMode: PeriodMode;
  flowFocus: 'expense' | 'income';
  year: number;
  month: number;
  weekRange: {
    startIso: string;
    endIso: string;
    days: Array<{ iso: string; weekdayLabel: string }>;
  };
  focusTxs: TransactionItem[];
  catMap: Map<string, CategoryItem>;
  displayCurrency: CurrencyCode;
  convertCnyToDisplay: (cnyCents: number) => number;
  privacyMask: boolean;
  theme?: ThemeId;
  fmtDisp: (cnyCents: number) => string;
}) {
  const rhythmCanvasRef = useRef<HTMLCanvasElement>(null);
  const rhythmChartRef = useRef<Chart | null>(null);

  const periodRhythmBars = useMemo(() => {
    const now = new Date();
    const todayStr = formatDateIso(now);
    const flowWord = flowFocus === 'income' ? '收入' : '支出';

    if (periodMode === 'year') {
      const cols = Array.from({ length: 12 }, (_, idx) => {
        const m = idx + 1;
        const prefix = `${year}-${String(m).padStart(2, '0')}`;
        const cents = focusTxs.filter((t) => t.date.startsWith(prefix)).reduce((s, t) => s + t.baseAmountCents, 0);
        return {
          key: prefix,
          shortLabel: `${m}月`,
          fullLabel: `${year}年${m}月`,
          cents,
          isCurrent: now.getFullYear() === year && now.getMonth() + 1 === m,
        };
      });
      return { title: `${year}年${flowWord}节奏`, cols, total: cols.reduce((s, c) => s + c.cents, 0) };
    }

    if (periodMode === 'month') {
      const daysInMonth = new Date(year, month, 0).getDate();
      const ranges = [
        { start: 1, end: 6, label: '1-6日' },
        { start: 7, end: 12, label: '7-12日' },
        { start: 13, end: 18, label: '13-18日' },
        { start: 19, end: 24, label: '19-24日' },
        { start: 25, end: daysInMonth, label: `25-${daysInMonth}日` },
      ];
      const isCurMonth = now.getFullYear() === year && now.getMonth() + 1 === month;
      const curDay = now.getDate();
      const cols = ranges.map((r) => {
        const cents = focusTxs
          .filter((t) => {
            const d = Number(t.date.slice(8, 10));
            return d >= r.start && d <= r.end;
          })
          .reduce((s, t) => s + t.baseAmountCents, 0);
        return {
          key: `${year}-${month}-${r.start}`,
          shortLabel: r.label,
          fullLabel: `${month}月${r.label}`,
          cents,
          isCurrent: isCurMonth && curDay >= r.start && curDay <= r.end,
        };
      });
      return { title: `${month}月${flowWord}节奏`, cols, total: cols.reduce((s, c) => s + c.cents, 0) };
    }

    const cols = weekRange.days.map((dObj) => ({
      key: dObj.iso,
      shortLabel: dObj.weekdayLabel.replace('周', ''),
      fullLabel: `${dObj.iso} (${dObj.weekdayLabel})`,
      cents: focusTxs.filter((t) => t.date === dObj.iso).reduce((s, t) => s + t.baseAmountCents, 0),
      isCurrent: dObj.iso === todayStr,
    }));
    const isCurWeek = todayStr >= weekRange.startIso && todayStr <= weekRange.endIso;
    return {
      title: isCurWeek ? `本周${flowWord}节奏` : `当周${flowWord}节奏`,
      cols,
      total: cols.reduce((s, c) => s + c.cents, 0),
    };
  }, [periodMode, flowFocus, year, month, weekRange, focusTxs]);

  useEffect(() => {
    const canvas = rhythmCanvasRef.current;
    if (!canvas) return;
    rhythmChartRef.current?.destroy();

    const styles = getComputedStyle(document.documentElement);
    const lineColor =
      (flowFocus === 'income' ? styles.getPropertyValue('--income') : styles.getPropertyValue('--accent')).trim() ||
      (flowFocus === 'income' ? '#2f7a5a' : '#b85c3b');
    const tickColor = styles.getPropertyValue('--text-muted').trim() || '#8a8175';
    const gridColor = styles.getPropertyValue('--hairline').trim() || 'rgba(40,38,34,0.08)';
    const cardBg = `rgb(${styles.getPropertyValue('--card-rgb').trim() || '254, 252, 247'})`;

    const ctx = canvas.getContext('2d');
    let fillGrad: CanvasGradient | string = 'transparent';
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 150);
      grad.addColorStop(0, `${lineColor}33`);
      grad.addColorStop(1, `${lineColor}00`);
      fillGrad = grad;
    }

    const cols = periodRhythmBars.cols;
    rhythmChartRef.current = new Chart(canvas, {
      type: 'line',
      data: {
        labels: cols.map((c) => c.shortLabel),
        datasets: [
          {
            label: flowFocus === 'income' ? '收入' : '支出',
            data: cols.map((c) => Number((convertCnyToDisplay(c.cents) / 100).toFixed(2))),
            borderColor: lineColor,
            backgroundColor: fillGrad,
            borderWidth: 2.25,
            fill: true,
            tension: 0.36,
            pointRadius: cols.map((c) => (c.isCurrent ? 4.5 : 3)),
            pointHoverRadius: 6,
            pointBackgroundColor: cols.map((c) => (c.isCurrent ? lineColor : cardBg)),
            pointBorderColor: lineColor,
            pointBorderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            displayColors: false,
            callbacks: {
              title: (items) => cols[items[0]?.dataIndex ?? 0]?.fullLabel || '',
              label: (item) => {
                const cents = cols[item.dataIndex]?.cents ?? 0;
                return `${flowFocus === 'income' ? '收入' : '支出'}: ${fmtCents(convertCnyToDisplay(cents), displayCurrency, { masked: privacyMask })}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: tickColor,
              font: { size: periodMode === 'year' ? 10 : 11 },
              maxRotation: 0,
              autoSkip: false,
            },
          },
          y: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: gridColor },
            ticks: {
              color: tickColor,
              maxTicksLimit: 4,
              font: { size: 10 },
              callback: (v) => {
                if (privacyMask) return '••';
                const num = Number(v);
                if (num >= 10000) return `${(num / 10000).toFixed(1)}w`;
                if (num >= 1000) return `${(num / 1000).toFixed(num % 1000 === 0 ? 0 : 1)}k`;
                return String(num);
              },
            },
          },
        },
      },
    });

    return () => {
      rhythmChartRef.current?.destroy();
    };
  }, [periodRhythmBars, flowFocus, periodMode, privacyMask, displayCurrency, convertCnyToDisplay, theme]);

  const topFlowItems = useMemo(() => {
    const map = new Map<string, { label: string; cents: number; count: number; color: string; icon: string }>();
    for (const tx of focusTxs) {
      const fallbackName = flowFocus === 'income' ? '其他收入' : '其他支出';
      const label = (tx.note || '').split(/[·（(]/)[0].trim() || catMap.get(tx.categoryId || 'other')?.name || fallbackName;
      const cat = catMap.get(tx.categoryId || 'other');
      const cur = map.get(label) || {
        label,
        cents: 0,
        count: 0,
        color: cat?.color || (flowFocus === 'income' ? '#2f7a5a' : '#b85c3b'),
        icon: cat?.icon || 'tag',
      };
      cur.cents += tx.baseAmountCents;
      cur.count += 1;
      map.set(label, cur);
    }
    const list = Array.from(map.values())
      .filter((x) => x.cents > 0)
      .sort((a, b) => b.cents - a.cents)
      .slice(0, 4);
    return { list, maxCents: Math.max(1, list[0]?.cents || 1) };
  }, [focusTxs, flowFocus, catMap]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      <div className={topFlowItems.list.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'}>
        <div className="glass-card rounded-[20px] p-5 h-full flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-sub">{periodRhythmBars.title}</span>
            <span className="text-sm font-bold tabular-nums text-main">{fmtDisp(periodRhythmBars.total)}</span>
          </div>
          <div className="relative h-[156px] w-full mt-3">
            <canvas ref={rhythmCanvasRef} />
          </div>
        </div>
      </div>

      {topFlowItems.list.length > 0 && (
        <div className="lg:col-span-6">
          <div className="glass-card rounded-[20px] p-5 h-full space-y-3">
            <div className="text-xs font-semibold text-sub">
              {flowFocus === 'income' ? '收入主要来源' : '钱花在哪些地方'}
            </div>
            <div className="space-y-2.5">
              {topFlowItems.list.slice(0, 4).map((item) => {
                const pct = Math.max(12, Math.round((item.cents / topFlowItems.maxCents) * 100));
                return (
                  <div key={item.label} className="flex items-center gap-2.5 text-xs">
                    <span
                      className="w-7 h-7 rounded-[9px] flex items-center justify-center text-white shrink-0"
                      style={{ background: item.color }}
                    >
                      <DynamicIcon name={item.icon} className="w-3.5 h-3.5" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-main truncate">{item.label}</span>
                        <span className="tabular-nums font-semibold text-main shrink-0">{fmtDisp(item.cents)}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-subtle overflow-hidden mt-1">
                        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, background: item.color }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
