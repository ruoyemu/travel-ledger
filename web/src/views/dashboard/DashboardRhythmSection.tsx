import { useEffect, useMemo, useRef, useState } from 'react';
import { Chart } from '../../utils/chartSetup';
import type { CategoryItem, CurrencyCode, ThemeId, TransactionItem } from '../../../../shared/types';
import { fmtCents, formatDateIso } from '../../utils/format';
import { DynamicIcon } from '../../utils/icons';

export function DashboardRhythmSection({
  weekRange,
  weekTxs,
  catMap,
  displayCurrency,
  convertCnyToDisplay,
  privacyMask,
  theme,
  fmtDisp,
}: {
  weekRange: {
    startIso: string;
    endIso: string;
    days: Array<{ iso: string; weekdayLabel: string }>;
  };
  weekTxs: TransactionItem[];
  catMap: Map<string, CategoryItem>;
  displayCurrency: CurrencyCode;
  convertCnyToDisplay: (cnyCents: number) => number;
  privacyMask: boolean;
  theme?: ThemeId;
  fmtDisp: (cnyCents: number) => string;
}) {
  const [flowFocus, setFlowFocus] = useState<'expense' | 'income'>('expense');
  const rhythmCanvasRef = useRef<HTMLCanvasElement>(null);
  const rhythmChartRef = useRef<Chart | null>(null);

  const focusTxs = useMemo(
    () => weekTxs.filter((t) => t.type === flowFocus),
    [weekTxs, flowFocus]
  );

  const weeklyRhythm = useMemo(() => {
    const todayStr = formatDateIso(new Date());
    const flowWord = flowFocus === 'income' ? '收入' : '支出';
    const cols = weekRange.days.map((dObj) => ({
      key: dObj.iso,
      shortLabel: dObj.weekdayLabel.replace('周', ''),
      fullLabel: `${dObj.iso} (${dObj.weekdayLabel})`,
      cents: focusTxs.filter((t) => t.date === dObj.iso).reduce((s, t) => s + t.baseAmountCents, 0),
      isCurrent: dObj.iso === todayStr,
    }));
    return {
      title: `本周${flowWord}节奏`,
      cols,
      total: cols.reduce((s, c) => s + c.cents, 0),
    };
  }, [flowFocus, weekRange, focusTxs]);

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

    const cols = weeklyRhythm.cols;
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
              font: { size: 11 },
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
  }, [weeklyRhythm, flowFocus, privacyMask, displayCurrency, convertCnyToDisplay, theme]);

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
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-sub truncate">{weeklyRhythm.title}</span>
              <span className="text-sm font-bold tabular-nums text-main shrink-0">{fmtDisp(weeklyRhythm.total)}</span>
            </div>
            <div className="segmented-track grid grid-cols-2 text-[11px] font-medium shrink-0">
              <button
                type="button"
                onClick={() => setFlowFocus('expense')}
                className={`segmented-pill px-2.5 py-0.5 ${flowFocus === 'expense' ? 'active-solid' : ''}`}
              >
                支出
              </button>
              <button
                type="button"
                onClick={() => setFlowFocus('income')}
                className={`segmented-pill px-2.5 py-0.5 ${flowFocus === 'income' ? 'active-solid' : ''}`}
              >
                收入
              </button>
            </div>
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
              {flowFocus === 'income' ? '本周收入主要来源' : '本周钱花在哪些地方'}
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
