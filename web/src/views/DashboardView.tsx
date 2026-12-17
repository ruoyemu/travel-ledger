import { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CopyCheck,
  Flame,
  Handshake,
  ReceiptText,
  ShieldCheck,
  Target,
  Wallet,
} from 'lucide-react';
import { api } from '../api/client';
import { BillTicketStub } from '../components/BillTicketStub';
import { CalendarPopover } from '../components/CalendarPopover';
import { TicketDeckCard } from '../components/TicketDeckCard';
import { useApp, type PeriodMode } from '../context/AppContext';
import { fmtCents, formatDateIso, getWeekRange } from '../utils/format';
import { DynamicIcon } from '../utils/icons';

type FlowFocus = 'expense' | 'income';

export function DashboardView() {
  const {
    isDemoMode,
    accounts,
    categories,
    transactions,
    plannedExpenses,
    subscriptions,
    loans,
    healthAlerts,
    settings,
    setSettings,
    displayCurrency,
    convertToDisplay,
    convertCnyToDisplay,
    periodMode,
    year,
    month,
    selectedDay,
    setPeriod,
    stepPeriod,
    privacyMask,
    setCurrentView,
    openHealthCategory,
    openTicketDetail,
    refreshAll,
    showToast,
  } = useApp();

  const [calOpen, setCalOpen] = useState(false);
  const calAnchorRef = useRef<HTMLDivElement>(null);
  const [flowFocus, setFlowFocus] = useState<FlowFocus>('expense');
  const [categoryTab, setCategoryTab] = useState<'composition' | 'detail'>('composition');
  const [detailCategoryId, setDetailCategoryId] = useState<string>('all');
  const [detailCatPickerOpen, setDetailCatPickerOpen] = useState(false);
  const [expandedRow, setExpandedRow] = useState<'budget' | 'health' | null>(null);
  const [budgetEditing, setBudgetEditing] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [hoveredCatIdx, setHoveredCatIdx] = useState<number | null>(null);

  const donutCanvasRef = useRef<HTMLCanvasElement>(null);
  const donutChartRef = useRef<Chart | null>(null);
  const rhythmCanvasRef = useRef<HTMLCanvasElement>(null);
  const rhythmChartRef = useRef<Chart | null>(null);

  const monthlyBudgetCents = settings?.monthlyBudgetCents || 800000;

  const weekRange = useMemo(() => {
    const anchorDay = selectedDay || new Date().getDate();
    return getWeekRange(year, month, anchorDay);
  }, [year, month, selectedDay]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'week') {
      const s = weekRange.start;
      const e = weekRange.end;
      return `${s.getMonth() + 1}月${s.getDate()}日 – ${e.getMonth() + 1}月${e.getDate()}日`;
    }
    if (periodMode === 'year') return `${year}年`;
    return `${year}年${month}月`;
  }, [periodMode, year, month, weekRange]);

  const periodTxs = useMemo(() => {
    return transactions.filter((t) => {
      if (periodMode === 'year') return t.date.startsWith(`${year}-`);
      if (periodMode === 'week') {
        return t.date >= weekRange.startIso && t.date <= weekRange.endIso;
      }
      return t.date.startsWith(`${year}-${String(month).padStart(2, '0')}`);
    });
  }, [transactions, periodMode, year, month, weekRange]);

  const expenseTxs = useMemo(() => periodTxs.filter((t) => t.type === 'expense'), [periodTxs]);
  const incomeTxs = useMemo(() => periodTxs.filter((t) => t.type === 'income'), [periodTxs]);
  const focusTxs = flowFocus === 'expense' ? expenseTxs : incomeTxs;

  const totalExpenseCents = useMemo(() => expenseTxs.reduce((s, t) => s + t.baseAmountCents, 0), [expenseTxs]);
  const totalIncomeCents = useMemo(() => incomeTxs.reduce((s, t) => s + t.baseAmountCents, 0), [incomeTxs]);
  const netBalanceCents = totalIncomeCents - totalExpenseCents;
  const focusTotalCents = flowFocus === 'expense' ? totalExpenseCents : totalIncomeCents;

  const daysDivisor = useMemo(() => {
    const now = new Date();
    const todayStr = formatDateIso(now);
    if (periodMode === 'week') {
      if (todayStr >= weekRange.startIso && todayStr <= weekRange.endIso) {
        return ((now.getDay() + 6) % 7) + 1;
      }
      return 7;
    }
    if (periodMode === 'year') return 365;
    if (now.getFullYear() === year && now.getMonth() + 1 === month) return Math.max(1, now.getDate());
    return new Date(year, month, 0).getDate();
  }, [periodMode, year, month, weekRange]);

  const dailyAvgCents = Math.round(focusTotalCents / daysDivisor);

  // Previous period comparison (same elapsed window)
  const prevComparison = useMemo(() => {
    let prevSum = 0;
    let label = '';

    if (periodMode === 'year') {
      const prevPrefix = `${year - 1}-`;
      label = `${year - 1}年同期`;
      prevSum = transactions
        .filter((t) => t.type === flowFocus && t.date.startsWith(prevPrefix))
        .reduce((s, t) => s + t.baseAmountCents, 0);
    } else if (periodMode === 'week') {
      const prevStart = new Date(weekRange.start.getFullYear(), weekRange.start.getMonth(), weekRange.start.getDate() - 7);
      const prevEnd = new Date(prevStart.getFullYear(), prevStart.getMonth(), prevStart.getDate() + daysDivisor - 1);
      const prevStartIso = formatDateIso(prevStart);
      const prevEndIso = formatDateIso(prevEnd);
      label = `${prevStart.getMonth() + 1}/${prevStart.getDate()}–${prevEnd.getMonth() + 1}/${prevEnd.getDate()}`;
      prevSum = transactions
        .filter((t) => t.type === flowFocus && t.date >= prevStartIso && t.date <= prevEndIso)
        .reduce((s, t) => s + t.baseAmountCents, 0);
    } else {
      const prevM = new Date(year, month - 2, 1);
      const prevPrefix = `${prevM.getFullYear()}-${String(prevM.getMonth() + 1).padStart(2, '0')}-`;
      label = `${prevM.getMonth() + 1}月1日–${prevM.getMonth() + 1}月${daysDivisor}日`;
      prevSum = transactions
        .filter((t) => {
          if (t.type !== flowFocus || !t.date.startsWith(prevPrefix)) return false;
          return Number(t.date.slice(8, 10)) <= daysDivisor;
        })
        .reduce((s, t) => s + t.baseAmountCents, 0);
    }

    const delta = focusTotalCents - prevSum;
    let headline = '— 持平';
    if (prevSum === 0 && focusTotalCents > 0) headline = '新增记录';
    else if (prevSum > 0 && delta !== 0) {
      const pct = Math.round((Math.abs(delta) / prevSum) * 100);
      headline = delta > 0 ? `↑ ${pct}%` : `↓ ${pct}%`;
    }
    return { delta, headline, label };
  }, [transactions, periodMode, year, month, weekRange, daysDivisor, flowFocus, focusTotalCents]);

  const fmtDisp = (cnyCents: number) =>
    fmtCents(convertCnyToDisplay(cnyCents), displayCurrency, { masked: privacyMask });

  const totalNetWorthDisplayCents = useMemo(() => {
    const accTotal = accounts.reduce((s, a) => s + convertToDisplay(a.balanceCents, a.currency), 0);
    const loanDelta = loans
      .filter((l) => !l.settled)
      .reduce((s, l) => {
        const base = convertToDisplay(l.amountCents, l.currency);
        return s + (l.direction === 'lend' ? base : -base);
      }, 0);
    return accTotal + loanDelta;
  }, [accounts, loans, convertToDisplay]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const categoryBreakdown = useMemo(() => {
    const sumMap = new Map<string, { cents: number; count: number }>();
    for (const tx of focusTxs) {
      const cid = tx.categoryId || 'other';
      const cur = sumMap.get(cid) || { cents: 0, count: 0 };
      cur.cents += tx.baseAmountCents;
      cur.count += 1;
      sumMap.set(cid, cur);
    }
    const items = Array.from(sumMap.entries())
      .filter(([, v]) => v.cents > 0)
      .map(([cid, v]) => {
        const cat = catMap.get(cid);
        return {
          id: cid,
          name: cat?.name || '其他',
          icon: cat?.icon || 'tag',
          color: cat?.color || '#8c867c',
          cents: v.cents,
          count: v.count,
        };
      })
      .sort((a, b) => b.cents - a.cents);
    const total = items.reduce((s, i) => s + i.cents, 0);
    return { items, total };
  }, [focusTxs, catMap]);

  // Reset selected detail category filter when switching period or expense/income if no longer present
  useEffect(() => {
    if (
      detailCategoryId !== 'all' &&
      !categoryBreakdown.items.some((item) => item.id === detailCategoryId)
    ) {
      setDetailCategoryId('all');
    }
  }, [categoryBreakdown.items, detailCategoryId]);

  const detailTxs = useMemo(() => {
    const list =
      detailCategoryId === 'all'
        ? focusTxs
        : focusTxs.filter((tx) => (tx.categoryId || 'other') === detailCategoryId);
    return [...list].sort((a, b) => b.date.localeCompare(a.date) || b.baseAmountCents - a.baseAmountCents);
  }, [focusTxs, detailCategoryId]);

  const activeDetailCategory = useMemo(
    () => (detailCategoryId === 'all' ? null : categoryBreakdown.items.find((i) => i.id === detailCategoryId) || null),
    [categoryBreakdown.items, detailCategoryId]
  );

  // Rounded-Cap Multi-Color Donut Chart (Unified on Desktop & Mobile, re-syncs when switching back to 构成 tab)
  useEffect(() => {
    if (categoryTab !== 'composition' || !donutCanvasRef.current) return;
    donutChartRef.current?.destroy();

    const items =
      categoryBreakdown.items.length > 0
        ? categoryBreakdown.items
        : [{ id: 'empty', name: '暂无数据', color: '#dcd4c6', cents: 1 }];
    donutChartRef.current = new Chart(donutCanvasRef.current, {
      type: 'doughnut',
      data: {
        labels: items.map((i) => i.name),
        datasets: [
          {
            data: items.map((i) => i.cents / 100),
            backgroundColor: items.map((i) => i.color),
            borderWidth: 0,
            borderRadius: items.length > 1 ? 8 : 0,
            spacing: items.length > 1 ? 3 : 0,
            hoverOffset: 7,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '72%',
        onHover: (_evt, elements) => {
          setHoveredCatIdx(elements.length > 0 ? elements[0].index : null);
        },
        onClick: (_evt, elements) => {
          if (elements.length > 0 && categoryBreakdown.items[elements[0].index]) {
            setDetailCategoryId(categoryBreakdown.items[elements[0].index].id);
            setCategoryTab('detail');
          }
        },
        plugins: { legend: { display: false } },
      },
    });

    return () => {
      donutChartRef.current?.destroy();
    };
  }, [categoryBreakdown, categoryTab, settings?.theme]);

  // Overview Right Rail metrics (converted into displayCurrency)
  const activePlans = plannedExpenses.filter((p) => !p.done);
  const activePlansSum = activePlans.reduce((s, p) => s + convertToDisplay(p.amountCents, p.currency), 0);
  const openLoans = loans.filter((l) => !l.settled);
  const pendingLendCents = openLoans
    .filter((l) => l.direction === 'lend')
    .reduce((s, l) => s + convertToDisplay(l.amountCents, l.currency), 0);
  const subsMonthlyCents = subscriptions.reduce((s, sub) => {
    const m = sub.cycle === '每年' ? Math.round(sub.amountCents / 12) : sub.cycle === '每季' ? Math.round(sub.amountCents / 3) : sub.amountCents;
    return s + convertToDisplay(m, sub.currency);
  }, 0);

  const now = new Date();
  const curMonthPrefix =
    periodMode === 'year'
      ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      : `${year}-${String(month).padStart(2, '0')}`;
  const monthExpenseForBudget = transactions
    .filter((t) => t.type === 'expense' && t.date.startsWith(curMonthPrefix))
    .reduce((s, t) => s + t.baseAmountCents, 0);
  const budgetPct = Math.min(100, monthlyBudgetCents > 0 ? Math.round((monthExpenseForBudget / monthlyBudgetCents) * 100) : 0);
  const budgetLeft = monthlyBudgetCents - monthExpenseForBudget;
  const remainingDaysInMonth = Math.max(1, new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1);
  const dailyAllowanceCents = Math.max(0, Math.round(budgetLeft / remainingDaysInMonth));

  // Dynamic Capsule Bar Bento data synced with periodMode (周/月/年) and flowFocus (支出/收入)
  const periodRhythmBars = useMemo(() => {
    const todayStr = formatDateIso(now);
    const flowWord = flowFocus === 'income' ? '收入' : '支出';

    if (periodMode === 'year') {
      const cols = Array.from({ length: 12 }, (_, idx) => {
        const m = idx + 1;
        const prefix = `${year}-${String(m).padStart(2, '0')}`;
        const cents = focusTxs
          .filter((t) => t.date.startsWith(prefix))
          .reduce((s, t) => s + t.baseAmountCents, 0);
        return {
          key: prefix,
          shortLabel: `${m}月`,
          fullLabel: `${year}年${m}月`,
          cents,
          isCurrent: now.getFullYear() === year && now.getMonth() + 1 === m,
        };
      });
      const maxCents = Math.max(1, ...cols.map((c) => c.cents));
      const total = cols.reduce((s, c) => s + c.cents, 0);
      return { title: `${year}年${flowWord}节奏`, cols, maxCents, total };
    }

    if (periodMode === 'month') {
      const daysInMonth = new Date(year, month, 0).getDate();
      const ranges: Array<{ start: number; end: number; label: string }> = [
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
      const maxCents = Math.max(1, ...cols.map((c) => c.cents));
      const total = cols.reduce((s, c) => s + c.cents, 0);
      return { title: `${month}月${flowWord}节奏`, cols, maxCents, total };
    }

    // periodMode === 'week'
    const cols = weekRange.days.map((dObj) => {
      const cents = focusTxs
        .filter((t) => t.date === dObj.iso)
        .reduce((s, t) => s + t.baseAmountCents, 0);
      return {
        key: dObj.iso,
        shortLabel: dObj.weekdayLabel.replace('周', ''),
        fullLabel: `${dObj.iso} (${dObj.weekdayLabel})`,
        cents,
        isCurrent: dObj.iso === todayStr,
      };
    });
    const maxCents = Math.max(1, ...cols.map((c) => c.cents));
    const total = cols.reduce((s, c) => s + c.cents, 0);
    const isCurWeek = todayStr >= weekRange.startIso && todayStr <= weekRange.endIso;
    return {
      title: isCurWeek ? `本周${flowWord}节奏` : `当周${flowWord}节奏`,
      cols,
      maxCents,
      total,
    };
  }, [periodMode, flowFocus, year, month, weekRange, focusTxs]);

  // Smooth Line Chart for Period Rhythm Card (周 / 月 / 年 + 支出 / 收入)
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
              title: (items) => {
                const idx = items[0]?.dataIndex ?? 0;
                return cols[idx]?.fullLabel || '';
              },
              label: (item) => {
                const idx = item.dataIndex;
                const cents = cols[idx]?.cents ?? 0;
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
  }, [periodRhythmBars, flowFocus, periodMode, privacyMask, displayCurrency, convertCnyToDisplay, settings?.theme]);

  // Top Items synced with periodMode & flowFocus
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
    const maxCents = Math.max(1, list[0]?.cents || 1);
    return { list, maxCents };
  }, [focusTxs, flowFocus, catMap]);

  const recentTxs = useMemo(
    () => [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8),
    [transactions]
  );

  async function handleSaveBudget() {
    const val = Number.parseFloat(budgetInput);
    if (!Number.isFinite(val) || val < 100) {
      showToast('请输入不小于 100 的月度预算', 'error');
      return;
    }
    if (isDemoMode) {
      setSettings((prev) => (prev ? { ...prev, monthlyBudgetCents: Math.round(val * 100) } : prev));
      setBudgetEditing(false);
      showToast('月度总预算已更新', 'success');
      return;
    }
    try {
      await api.updateSettings({ monthlyBudgetCents: Math.round(val * 100) });
      setBudgetEditing(false);
      await refreshAll();
      showToast('月度总预算已更新', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新失败', 'error');
    }
  }

  return (
    <section className="space-y-5 lg:space-y-6 view-enter">
      {/* ==================== TOPMOST: FOLDED POKER-CARD UPCOMING REMINDERS ==================== */}
      <TicketDeckCard />

      {/* ==================== STICKY PERIOD & FLOW CONTROL BAR ==================== */}
      <div className="sticky top-16 desk:top-3 z-20 glass-card rounded-[18px] p-2.5 sm:px-3.5 sm:py-2.5 flex flex-col desk:flex-row desk:items-center desk:justify-between gap-2.5">
        {/* Period Stepper & Serif Heading */}
        <div ref={calAnchorRef} className="flex items-center justify-between desk:justify-start gap-2 relative">
          <button
            type="button"
            onClick={() => stepPeriod(-1)}
            className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub shrink-0"
            title="上一周期"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setCalOpen((o) => !o)}
            className="px-3 py-1 rounded-[10px] hover:bg-[var(--hover-bg)] font-serif-display text-[20px] sm:text-[24px] font-semibold text-main tabular-nums transition whitespace-nowrap"
          >
            {periodLabel}
          </button>

          <button
            type="button"
            onClick={() => stepPeriod(1)}
            className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub shrink-0"
            title="下一周期"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <CalendarPopover open={calOpen} onClose={() => setCalOpen(false)} anchorRef={calAnchorRef} />
        </div>

        {/* Granularity (周 / 月 / 年) + Flow (支出 / 收入) */}
        <div className="grid grid-cols-2 desk:flex items-center gap-2">
          <div className="segmented-track grid grid-cols-3 text-xs font-medium">
            {(['week', 'month', 'year'] as PeriodMode[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() =>
                  setPeriod({
                    periodMode: g,
                    selectedDay: g === 'week' ? selectedDay || new Date().getDate() : null,
                  })
                }
                className={`segmented-pill px-3 py-1.5 ${periodMode === g ? 'active' : ''}`}
              >
                {g === 'week' ? '周' : g === 'month' ? '月' : '年'}
              </button>
            ))}
          </div>

          <div className="segmented-track grid grid-cols-2 text-xs font-medium">
            <button
              type="button"
              onClick={() => setFlowFocus('expense')}
              className={`segmented-pill px-4 py-1.5 ${flowFocus === 'expense' ? 'active-solid' : ''}`}
            >
              支出
            </button>
            <button
              type="button"
              onClick={() => setFlowFocus('income')}
              className={`segmented-pill px-4 py-1.5 ${flowFocus === 'income' ? 'active-solid' : ''}`}
            >
              收入
            </button>
          </div>
        </div>
      </div>

      {/* ==================== UNIFIED 4-COLUMN KPI SUMMARY + DIAGONAL-HATCHED BUDGET BAR ==================== */}
      <div className="glass-card rounded-[20px] overflow-hidden spring-enter">
        <div className="grid grid-cols-1 desk:grid-cols-[1.45fr_1fr_1fr_1fr] divide-y desk:divide-y-0 desk:divide-x divide-hairline">
          {/* Hero Accent Cell */}
          <div className="bg-accent text-white px-5 py-4 sm:px-6 sm:py-5 flex flex-col justify-between min-h-[112px] relative overflow-hidden">
            <div className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full bg-white/10 blur-xl" />
            <div className="text-xs font-medium text-white/85 relative">
              {flowFocus === 'expense' ? '本期支出' : '本期收入'}
            </div>
            <div className="text-[26px] sm:text-[30px] font-bold tabular-nums leading-tight mt-1 relative">
              {fmtDisp(focusTotalCents)}
            </div>
            <div className="text-xs text-white/85 mt-2 tabular-nums relative">
              {flowFocus === 'expense'
                ? `收入 ${fmtDisp(totalIncomeCents)} · 结余 ${fmtDisp(netBalanceCents)}`
                : `支出 ${fmtDisp(totalExpenseCents)} · 结余 ${fmtDisp(netBalanceCents)}`}
            </div>
          </div>

          {/* 3 Secondary Metric Cells */}
          <div className="grid grid-cols-3 desk:contents divide-x divide-hairline">
            <div className="px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between">
              <div className="text-[11px] sm:text-xs font-medium text-sub">日均</div>
              <div className="text-base sm:text-2xl font-bold tabular-nums text-main mt-1.5 truncate">
                {fmtDisp(dailyAvgCents)}
              </div>
              <div className="text-[11px] text-dim mt-1.5 leading-snug">
                按 {daysDivisor} 个自然日
              </div>
            </div>

            <div className="px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between">
              <div className="text-[11px] sm:text-xs font-medium text-sub">
                {periodMode === 'week' ? '较上周同期' : periodMode === 'year' ? '较上年同期' : '较上月同期'}
              </div>
              <div className="font-serif-display text-base sm:text-2xl font-semibold text-main mt-1.5 truncate">
                {prevComparison.headline}
              </div>
              <div className="text-[11px] text-dim mt-1.5 leading-snug truncate">
                {prevComparison.label}
              </div>
            </div>

            <div className="px-3.5 py-3.5 sm:px-5 sm:py-5 flex flex-col justify-between">
              <div className="text-[11px] sm:text-xs font-medium text-sub">记录笔数</div>
              <div className="font-serif-display text-base sm:text-2xl font-semibold tabular-nums text-main mt-1.5">
                {focusTxs.length}
              </div>
              <div className="text-[11px] text-dim mt-1.5 leading-snug">
                本期有效账目
              </div>
            </div>
          </div>
        </div>

        {/* Design 2.0 Diagonal-Hatched Split Budget Bar */}
        <div
          onClick={() => setExpandedRow(expandedRow === 'budget' ? null : 'budget')}
          className="cursor-pointer border-t border-hairline px-4 py-3 sm:px-5 sm:py-3.5 bg-[rgba(var(--card-rgb),0.55)] hover:bg-[var(--hover-bg)] transition"
          title="点击调整本月预算"
        >
          <div className="relative h-12 rounded-[13px] overflow-hidden border border-hairline budget-hatched-track flex items-center">
            <div
              className="h-full transition-all duration-500 ease-out"
              style={{
                width: `${Math.max(budgetPct, 6)}%`,
                background:
                  budgetPct >= 88
                    ? 'linear-gradient(90deg, #d45b47, #b83b3b)'
                    : 'linear-gradient(90deg, color-mix(in srgb, var(--accent) 88%, #fff), var(--accent))',
              }}
            />
            <div className="absolute inset-0 px-3.5 flex items-center justify-between gap-2 text-xs pointer-events-none">
              <div className="flex flex-col justify-center">
                <span className={`text-[10px] font-medium ${budgetPct >= 28 ? 'text-white/85' : 'text-sub'}`}>
                  本月已花 {budgetPct}%
                </span>
                <span className={`font-bold tabular-nums leading-tight ${budgetPct >= 28 ? 'text-white' : 'text-main'}`}>
                  {fmtDisp(monthExpenseForBudget)}
                </span>
              </div>
              <div className="text-right flex flex-col justify-center">
                <span className={`text-[10px] font-medium ${budgetPct >= 82 ? 'text-white/85' : 'text-sub'}`}>
                  {budgetLeft >= 0
                    ? `预算还剩 · 每天可花 ${fmtDisp(dailyAllowanceCents)}`
                    : '本月预算已超支'}
                </span>
                <span className={`font-bold tabular-nums leading-tight ${budgetPct >= 82 ? 'text-white' : 'text-main'}`}>
                  {fmtDisp(Math.abs(budgetLeft))}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ==================== 6-ITEM OVERVIEW GRID (2 PER ROW, ABOVE TREND CHART) ==================== */}
      <div className="glass-card rounded-[18px] overflow-hidden grid grid-cols-2 border-hairline">
        {/* Item 1: 本月预算 */}
        <div className="border-r border-b border-hairline">
          <button
            type="button"
            onClick={() => setExpandedRow(expandedRow === 'budget' ? null : 'budget')}
            className="w-full min-h-[68px] px-3 sm:px-4 py-3 flex items-center justify-between gap-2 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
          >
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <Target className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] text-dim leading-none">本月预算</div>
                <div className="text-xs sm:text-sm font-bold text-main mt-1 tabular-nums truncate">
                  已用 {budgetPct}% · {fmtDisp(monthExpenseForBudget)}
                </div>
                <div className="text-[11px] text-dim mt-0.5 truncate">
                  {budgetLeft >= 0
                    ? `剩余 ${fmtDisp(budgetLeft)} / ${fmtDisp(monthlyBudgetCents)}`
                    : `超支 ${fmtDisp(-budgetLeft)}`}
                </div>
              </div>
            </div>
            <ChevronRight className={`w-4 h-4 text-dim shrink-0 transition-transform ${expandedRow === 'budget' ? 'rotate-90' : ''}`} />
          </button>
          {expandedRow === 'budget' && (
            <div className="px-3.5 sm:px-4 pb-3.5 pt-1 space-y-2.5 bg-[var(--surface-subtle)]/50 border-t border-hairline">
              <div className="w-full h-2 rounded-full bg-[var(--hairline)] overflow-hidden">
                <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${budgetPct}%` }} />
              </div>
              {budgetEditing ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="100"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    className="input-surface flex-1 px-2.5 py-1.5 rounded-[9px] text-xs tabular-nums min-w-0"
                  />
                  <button onClick={() => void handleSaveBudget()} className="px-3 py-1.5 rounded-[9px] btn-accent text-xs font-medium shrink-0">
                    保存
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setBudgetInput(String(monthlyBudgetCents / 100));
                    setBudgetEditing(true);
                  }}
                  className="text-xs text-accent font-medium hover:underline"
                >
                  调整本月总预算 →
                </button>
              )}
            </div>
          )}
        </div>

        {/* Item 2: 账本体检 */}
        <div className="border-b border-hairline">
          <button
            type="button"
            onClick={() => setExpandedRow(expandedRow === 'health' ? null : 'health')}
            className="w-full min-h-[68px] px-3 sm:px-4 py-3 flex items-center justify-between gap-2 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
          >
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] text-dim leading-none">账本体检</div>
                <div className="text-xs sm:text-sm font-bold text-main mt-1 truncate">
                  {healthAlerts.length === 0 ? '暂无待核对' : `${healthAlerts.length} 项待核对`}
                </div>
                <div className="text-[11px] text-dim mt-0.5 truncate">
                  {healthAlerts.length === 0 ? '目前没有异常项目' : healthAlerts[0].title}
                </div>
              </div>
            </div>
            <ChevronRight className={`w-4 h-4 text-dim shrink-0 transition-transform ${expandedRow === 'health' ? 'rotate-90' : ''}`} />
          </button>
          {expandedRow === 'health' && (
            <div className="px-3.5 sm:px-4 pb-3.5 pt-2 space-y-2 bg-[var(--surface-subtle)]/50 border-t border-hairline">
              {healthAlerts.length === 0 ? (
                <div className="text-xs text-income">当前账本状态良好，未发现重复或异常风险</div>
              ) : (
                healthAlerts.map((a) => (
                  <div
                    key={a.id}
                    onClick={() => setCurrentView(a.targetView)}
                    className="cursor-pointer flex items-start gap-2 text-xs py-1 hover:text-accent"
                  >
                    {a.kind === 'duplicate' ? (
                      <CopyCheck className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                    ) : a.kind === 'large_expense' ? (
                      <Flame className="w-3.5 h-3.5 text-expense shrink-0 mt-0.5" />
                    ) : (
                      <CalendarDays className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium text-main truncate">{a.title}</div>
                      <div className="text-[11px] text-dim truncate">{a.detail}</div>
                    </div>
                  </div>
                ))
              )}
              <button type="button" onClick={() => setCurrentView('data-center')} className="text-xs text-accent font-medium hover:underline">
                前往档案室 →
              </button>
            </div>
          )}
        </div>

        {/* Item 3: 资金追踪 */}
        <button
          type="button"
          onClick={() => setCurrentView('accounts')}
          className="w-full min-h-[68px] px-3 sm:px-4 py-3 border-r border-b border-hairline flex items-center justify-between gap-2 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
        >
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] text-dim leading-none">资金追踪</div>
              <div className="text-xs sm:text-sm font-bold text-main mt-1 tabular-nums truncate">
                {fmtCents(totalNetWorthDisplayCents, displayCurrency, { masked: privacyMask })}
              </div>
              <div className="text-[11px] text-dim mt-0.5 truncate">
                {accounts.length} 个正资产账户
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-dim shrink-0" />
        </button>

        {/* Item 4: 借贷往来 */}
        <button
          type="button"
          onClick={() => openHealthCategory('loan')}
          className="w-full min-h-[68px] px-3 sm:px-4 py-3 border-b border-hairline flex items-center justify-between gap-2 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
        >
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Handshake className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] text-dim leading-none">借贷往来</div>
              <div className="text-xs sm:text-sm font-bold text-main mt-1 tabular-nums truncate">
                {openLoans.length} 笔未结 · {fmtCents(pendingLendCents, displayCurrency, { masked: privacyMask })}
              </div>
              <div className="text-[11px] text-dim mt-0.5 truncate">查看借款人明细</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-dim shrink-0" />
        </button>

        {/* Item 5: 订阅续费 */}
        <button
          type="button"
          onClick={() => openHealthCategory('sub')}
          className="w-full min-h-[68px] px-3 sm:px-4 py-3 border-r border-hairline flex items-center justify-between gap-2 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
        >
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] text-dim leading-none">订阅续费</div>
              <div className="text-xs sm:text-sm font-bold text-main mt-1 tabular-nums truncate">
                {subscriptions.length === 0 ? '暂无订阅' : `${subscriptions.length} 项订阅`}
              </div>
              <div className="text-[11px] text-dim mt-0.5 truncate">
                {subscriptions.length === 0
                  ? '续费前自动提醒'
                  : `月均 ${fmtCents(subsMonthlyCents, displayCurrency, { masked: privacyMask })}`}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-dim shrink-0" />
        </button>

        {/* Item 6: 待办计划 */}
        <button
          type="button"
          onClick={() => openHealthCategory('plan')}
          className="w-full min-h-[68px] px-3 sm:px-4 py-3 flex items-center justify-between gap-2 sm:gap-3 text-left hover:bg-[var(--hover-bg)] transition"
        >
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] text-dim leading-none">待办计划</div>
              <div className="text-xs sm:text-sm font-bold text-main mt-1 tabular-nums truncate">
                {activePlans.length === 0 ? '暂无计划' : `${activePlans.length} 项待办`}
              </div>
              <div className="text-[11px] text-dim mt-0.5 truncate">
                {activePlans.length === 0
                  ? '预售尾款与提醒'
                  : `合计 ${fmtCents(activePlansSum, displayCurrency, { masked: privacyMask })}`}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-dim shrink-0" />
        </button>
      </div>

      {/* ==================== DYNAMIC PERIOD CAPSULE BENTO + TOP SPOTS ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className={`${topFlowItems.list.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'}`}>
          {/* Dynamic Period Smooth Line Chart (周 / 月 / 年 + 支出 / 收入) */}
          <div className="glass-card rounded-[20px] p-5 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-sub">{periodRhythmBars.title}</span>
              <span className="text-sm font-bold tabular-nums text-main">
                {fmtDisp(periodRhythmBars.total)}
              </span>
            </div>

            <div className="relative h-[156px] w-full mt-3">
              <canvas ref={rhythmCanvasRef} />
            </div>
          </div>
        </div>

        {/* Top Spending / Income Spots */}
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
                          <span className="tabular-nums font-semibold text-main shrink-0">
                            {fmtDisp(item.cents)}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-subtle overflow-hidden mt-1">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, background: item.color }}
                          />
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

      {/* ==================== BOTTOM FULL-ROW SECTIONS: CATEGORY COMPOSITION / DETAILS + RECENT ENTRIES ==================== */}
      <div className="space-y-6">
        {/* FULL-WIDTH: Unified Category Section with 「构成 | 明细」 Switch (Consistent on Desktop & Mobile) */}
        <div className="w-full border-t border-hairline pt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h2 className="font-serif-display text-xl font-semibold text-main shrink-0">
                {categoryTab === 'composition' ? '分类构成' : '分类明细'}
              </h2>
              <span className="text-xs text-dim tabular-nums truncate">
                {periodLabel} · 共 {categoryBreakdown.items.length} 个分类
              </span>
            </div>

            <div className="segmented-track inline-flex text-xs font-medium shrink-0">
              <button
                type="button"
                onClick={() => setCategoryTab('composition')}
                className={`segmented-pill px-3.5 py-1.5 ${categoryTab === 'composition' ? 'active' : ''}`}
              >
                构成
              </button>
              <button
                type="button"
                onClick={() => setCategoryTab('detail')}
                className={`segmented-pill px-3.5 py-1.5 ${categoryTab === 'detail' ? 'active' : ''}`}
              >
                明细
              </button>
            </div>
          </div>

          {categoryTab === 'composition' ? (
            <div className="glass-card rounded-[20px] p-4 sm:p-6 grid grid-cols-1 desk:grid-cols-12 gap-5 desk:gap-6 items-center">
              <div className="desk:col-span-5 lg:col-span-4 relative h-48 desk:h-56 flex items-center justify-center">
                <canvas ref={donutCanvasRef} className="cursor-pointer" />
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
                  {hoveredCatIdx !== null && categoryBreakdown.items[hoveredCatIdx] ? (
                    <>
                      <span className="text-xl font-bold tabular-nums text-main leading-none">
                        {categoryBreakdown.total > 0
                          ? `${Math.round((categoryBreakdown.items[hoveredCatIdx].cents / categoryBreakdown.total) * 100)}%`
                          : '0%'}
                      </span>
                      <span className="text-xs font-medium text-sub mt-1 truncate max-w-[96px]">
                        {categoryBreakdown.items[hoveredCatIdx].name}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-xs text-dim">{flowFocus === 'income' ? '收入合计' : '支出合计'}</span>
                      <span className="text-base font-bold tabular-nums text-main mt-0.5">
                        {fmtDisp(categoryBreakdown.total)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="desk:col-span-7 lg:col-span-8 divide-y divide-hairline max-h-[340px] overflow-y-auto pr-1">
                {categoryBreakdown.items.length === 0 ? (
                  <div className="text-sm text-dim py-8 text-center">暂无分类数据</div>
                ) : (
                  categoryBreakdown.items.map((it, idx) => {
                    const pct = categoryBreakdown.total > 0 ? Math.round((it.cents / categoryBreakdown.total) * 100) : 0;
                    const highlighted = hoveredCatIdx === idx;
                    return (
                      <div
                        key={it.id}
                        onMouseEnter={() => setHoveredCatIdx(idx)}
                        onMouseLeave={() => setHoveredCatIdx(null)}
                        onClick={() => {
                          setDetailCategoryId(it.id);
                          setCategoryTab('detail');
                        }}
                        title={`点击查看「${it.name}」的账单明细`}
                        className={`py-3 px-2.5 sm:px-3 rounded-[11px] space-y-2 transition cursor-pointer ${
                          highlighted ? 'bg-accent-soft' : 'hover:bg-[var(--hover-bg)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                            <span
                              className="w-8 h-8 rounded-[10px] flex items-center justify-center text-white shrink-0"
                              style={{ background: it.color }}
                            >
                              <DynamicIcon name={it.icon} className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-main truncate">{it.name}</div>
                              <div className="text-[11px] text-dim tabular-nums">
                                {it.count} 笔 · 占 {pct}%
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-sm font-bold tabular-nums text-main whitespace-nowrap">
                              {fmtDisp(it.cents)}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-dim" />
                          </div>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[var(--hairline)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, background: it.color }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="glass-card rounded-[20px] p-4 sm:p-5 space-y-4">
              {/* Top Bar: Table-Grid Category Picker Trigger (same style as 旅途票夹) + Active Summary */}
              {categoryBreakdown.items.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDetailCatPickerOpen((o) => !o)}
                      className={`input-surface min-w-[168px] sm:min-w-[196px] px-3.5 h-10 rounded-[11px] text-xs font-medium flex items-center justify-between gap-2.5 transition cursor-pointer ${
                        detailCatPickerOpen || detailCategoryId !== 'all'
                          ? 'border-[var(--accent)] text-accent'
                          : 'text-main'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {activeDetailCategory && (
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ background: activeDetailCategory.color }}
                          />
                        )}
                        <span className="truncate">
                          {activeDetailCategory
                            ? `${activeDetailCategory.name} (${activeDetailCategory.count})`
                            : `全部分类 (${focusTxs.length})`}
                        </span>
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-dim shrink-0 transition-transform duration-200 ${
                          detailCatPickerOpen ? 'rotate-180 text-accent' : ''
                        }`}
                      />
                    </button>

                    <div className="flex items-center gap-2 text-xs tabular-nums text-sub">
                      <span>
                        {activeDetailCategory
                          ? `${activeDetailCategory.count} 笔 · 占 ${
                              categoryBreakdown.total > 0
                                ? Math.round((activeDetailCategory.cents / categoryBreakdown.total) * 100)
                                : 0
                            }%`
                          : `共 ${focusTxs.length} 笔`}
                      </span>
                      <span className="text-sm sm:text-base font-bold text-main">
                        {fmtDisp(activeDetailCategory ? activeDetailCategory.cents : categoryBreakdown.total)}
                      </span>
                    </div>
                  </div>

                  {/* Table-Grid Category Selector Panel (表格式选择 — 与票夹一致) */}
                  {detailCatPickerOpen && (
                    <div className="rounded-[14px] border border-hairline bg-[rgba(var(--card-rgb),0.92)] overflow-hidden spring-enter">
                      <div className="px-3.5 py-2 border-b border-hairline bg-[var(--surface-subtle)]/60 flex items-center justify-between text-[11px] text-sub">
                        <span className="font-semibold">选择分类</span>
                        <button
                          type="button"
                          onClick={() => setDetailCatPickerOpen(false)}
                          className="text-dim hover:text-main cursor-pointer"
                        >
                          收起
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 border-collapse">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailCategoryId('all');
                            setDetailCatPickerOpen(false);
                          }}
                          className={`px-3 py-2.5 border-r border-b border-hairline text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                            detailCategoryId === 'all'
                              ? 'bg-accent-soft text-accent font-semibold'
                              : 'hover:bg-[var(--hover-bg)] text-main'
                          }`}
                        >
                          <span className="truncate">全部分类 ({focusTxs.length})</span>
                          {detailCategoryId === 'all' && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                        {categoryBreakdown.items.map((it) => {
                          const selected = detailCategoryId === it.id;
                          return (
                            <button
                              key={it.id}
                              type="button"
                              onClick={() => {
                                setDetailCategoryId(it.id);
                                setDetailCatPickerOpen(false);
                              }}
                              className={`px-3 py-2.5 border-r border-b border-hairline text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                                selected
                                  ? 'bg-accent-soft text-accent font-semibold'
                                  : 'hover:bg-[var(--hover-bg)] text-main'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-5 h-5 rounded-[6px] flex items-center justify-center text-white shrink-0"
                                  style={{ background: it.color }}
                                >
                                  <DynamicIcon name={it.icon} className="w-3 h-3" />
                                </span>
                                <span className="truncate">{it.name}</span>
                                <span className="text-[10px] text-dim tabular-nums shrink-0">{it.count}</span>
                              </span>
                              {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Filtered Category Transaction Tickets */}
              {detailTxs.length === 0 ? (
                <div className="text-sm text-dim py-8 text-center">当前周期暂无账单明细</div>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {detailTxs.map((tx) => {
                    const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
                    const acc = accMap.get(tx.accountId);
                    const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
                    return (
                      <BillTicketStub
                        key={tx.id}
                        tx={tx}
                        category={cat}
                        account={acc}
                        toAccount={toAcc}
                        masked={privacyMask}
                        compact
                        onClick={() => openTicketDetail({ kind: 'tx', id: tx.id })}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* FULL-WIDTH: Borderless Recent Entries Section */}
        <div className="w-full border-t border-hairline pt-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-display text-xl font-semibold text-main">最近录入</h2>
            <button
              type="button"
              onClick={() => setCurrentView('transactions')}
              className="text-xs text-accent font-medium hover:underline flex items-center gap-1"
            >
              <span>查看全部</span>
              <ReceiptText className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTxs.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-11 h-11 rounded-[12px] bg-accent-soft text-accent font-serif-display text-lg font-semibold flex items-center justify-center mx-auto">
                录
              </div>
              <div className="text-sm font-semibold text-main">还没有最近录入</div>
              <p className="text-xs text-dim">MCP 助手或你自己新记的账会出现在这里。</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentTxs.map((tx) => {
                const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
                const acc = accMap.get(tx.accountId);
                const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
                return (
                  <BillTicketStub
                    key={tx.id}
                    tx={tx}
                    category={cat}
                    account={acc}
                    toAccount={toAcc}
                    masked={privacyMask}
                    compact
                    onClick={() => openTicketDetail({ kind: 'tx', id: tx.id })}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
