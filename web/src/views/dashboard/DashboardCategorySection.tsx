import { useEffect, useMemo, useRef, useState } from 'react';
import { Chart } from '../../utils/chartSetup';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import type { AccountItem, CategoryItem, ThemeId, TransactionItem } from '../../../../shared/types';
import { BillTicketStub } from '../../components/BillTicketStub';
import { SegmentedSlider } from '../../components/SegmentedSlider';
import type { TicketDetailTarget } from '../../context/AppContext';
import { DynamicIcon } from '../../utils/icons';

export function DashboardCategorySection({
  periodLabel,
  monthTxs,
  catMap,
  accMap,
  privacyMask,
  theme,
  fmtDisp,
  openTicketDetail,
}: {
  periodLabel: string;
  monthTxs: TransactionItem[];
  catMap: Map<string, CategoryItem>;
  accMap: Map<string, AccountItem>;
  privacyMask: boolean;
  theme?: ThemeId;
  fmtDisp: (cnyCents: number) => string;
  openTicketDetail: (target: TicketDetailTarget) => void;
}) {
  const [flowFocus, setFlowFocus] = useState<'expense' | 'income'>('expense');
  const [categoryTab, setCategoryTab] = useState<'composition' | 'detail'>('composition');
  const [detailCategoryId, setDetailCategoryId] = useState<string>('all');
  const [detailCatPickerOpen, setDetailCatPickerOpen] = useState(false);
  const [hoveredCatIdx, setHoveredCatIdx] = useState<number | null>(null);

  const focusTxs = useMemo(
    () => monthTxs.filter((tx) => tx.type === flowFocus),
    [monthTxs, flowFocus]
  );

  const donutCanvasRef = useRef<HTMLCanvasElement>(null);
  const donutChartRef = useRef<Chart | null>(null);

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
      .filter(([, v]) => v.cents !== 0)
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
    const chartItems = items.filter((i) => i.cents > 0);
    return {
      items,
      chartItems,
      positiveTotal: chartItems.reduce((s, i) => s + i.cents, 0),
      total: focusTxs.reduce((s, t) => s + t.baseAmountCents, 0),
    };
  }, [focusTxs, catMap]);

  useEffect(() => {
    if (detailCategoryId !== 'all' && !categoryBreakdown.items.some((item) => item.id === detailCategoryId)) {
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

  // Donut canvas unmounts when switching to 明细, so categoryTab MUST remain in deps to redraw on switch back
  useEffect(() => {
    if (categoryTab !== 'composition' || !donutCanvasRef.current) return;
    donutChartRef.current?.destroy();

    const hasRealSlices = categoryBreakdown.chartItems.length > 0;
    const slices = hasRealSlices
      ? categoryBreakdown.chartItems
      : [{ id: 'empty', name: '暂无数据', color: '#dcd4c6', cents: 1 }];
    donutChartRef.current = new Chart(donutCanvasRef.current, {
      type: 'doughnut',
      data: {
        labels: slices.map((i) => i.name),
        datasets: [
          {
            data: slices.map((i) => i.cents / 100),
            backgroundColor: slices.map((i) => i.color),
            borderWidth: 0,
            borderRadius: slices.length > 1 ? 8 : 0,
            spacing: slices.length > 1 ? 3 : 0,
            hoverOffset: hasRealSlices ? 7 : 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '72%',
        onHover: (_evt, elements) => {
          setHoveredCatIdx(hasRealSlices && elements.length > 0 ? elements[0].index : null);
        },
        onClick: (_evt, elements) => {
          if (hasRealSlices && elements.length > 0 && categoryBreakdown.chartItems[elements[0].index]) {
            setDetailCategoryId(categoryBreakdown.chartItems[elements[0].index].id);
            setCategoryTab('detail');
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: hasRealSlices,
            displayColors: false,
            callbacks: {
              label: (ctx) => {
                const slice = categoryBreakdown.chartItems[ctx.dataIndex];
                if (!slice) return '';
                const pct =
                  categoryBreakdown.positiveTotal > 0
                    ? Math.round((slice.cents / categoryBreakdown.positiveTotal) * 100)
                    : 0;
                return `${slice.name}: ${fmtDisp(slice.cents)} (${pct}%)`;
              },
            },
          },
        },
      },
    });

    return () => {
      donutChartRef.current?.destroy();
    };
  }, [categoryBreakdown, categoryTab, theme, privacyMask, fmtDisp]);

  return (
    <div className="w-full border-t border-hairline pt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2.5 min-w-0">
          <h2 className="font-serif-display text-xl font-semibold text-main shrink-0">
            {categoryTab === 'composition' ? '分类构成' : '分类明细'}
          </h2>
          <span className="text-xs text-dim tabular-nums truncate">
            {periodLabel} · 共 {categoryBreakdown.items.length} 个分类
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <SegmentedSlider<'expense' | 'income'>
            variant="solid"
            ariaLabel="分类收支切换"
            value={flowFocus}
            onChange={(next) => {
              setFlowFocus(next);
              setHoveredCatIdx(null);
            }}
            options={[
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
            ]}
            className="inline-flex text-xs font-medium"
            buttonClassName="px-3 py-1.5"
          />

          <SegmentedSlider<'composition' | 'detail'>
            variant="card"
            ariaLabel="分类构成与明细切换"
            value={categoryTab}
            onChange={setCategoryTab}
            options={[
              { value: 'composition', label: '构成' },
              { value: 'detail', label: '明细' },
            ]}
            className="inline-flex text-xs font-medium"
            buttonClassName="px-3 py-1.5"
          />
        </div>
      </div>

      {categoryTab === 'composition' ? (
        <div className="glass-card rounded-[20px] p-4 sm:p-6 grid grid-cols-1 desk:grid-cols-12 gap-5 desk:gap-6 items-center">
          <div className="desk:col-span-5 lg:col-span-4 relative h-48 desk:h-56 flex items-center justify-center">
            <canvas ref={donutCanvasRef} className="cursor-pointer" />
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
              {hoveredCatIdx !== null && categoryBreakdown.chartItems[hoveredCatIdx] ? (
                <>
                  <span className="text-xl font-bold tabular-nums text-main leading-none">
                    {categoryBreakdown.positiveTotal > 0
                      ? `${Math.round((categoryBreakdown.chartItems[hoveredCatIdx].cents / categoryBreakdown.positiveTotal) * 100)}%`
                      : '0%'}
                  </span>
                  <span className="text-xs font-medium text-sub mt-1 truncate max-w-[96px]">
                    {categoryBreakdown.chartItems[hoveredCatIdx].name}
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

          <div className="desk:col-span-7 lg:col-span-8 divide-y divide-hairline">
            {categoryBreakdown.items.length === 0 ? (
              <div className="text-sm text-dim py-8 text-center">暂无分类数据</div>
            ) : (
              categoryBreakdown.items.map((it) => {
                const chartIdx = categoryBreakdown.chartItems.findIndex((c) => c.id === it.id);
                const pct =
                  it.cents > 0 && categoryBreakdown.positiveTotal > 0
                    ? Math.round((it.cents / categoryBreakdown.positiveTotal) * 100)
                    : 0;
                const highlighted = chartIdx >= 0 && hoveredCatIdx === chartIdx;
                return (
                  <div
                    key={it.id}
                    onMouseEnter={() => setHoveredCatIdx(chartIdx >= 0 ? chartIdx : null)}
                    onMouseLeave={() => setHoveredCatIdx(null)}
                    onClick={() => {
                      setDetailCategoryId(it.id);
                      setCategoryTab('detail');
                    }}
                    title={`点击查看「${it.name}」的账单明细`}
                    className={`py-3 px-2.5 sm:px-3 first:rounded-t-[11px] last:rounded-b-[11px] space-y-2 transition cursor-pointer ${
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
                            {it.cents < 0 ? `${it.count} 笔 · 净退款冲抵` : `${it.count} 笔 · 占 ${pct}%`}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-sm font-bold tabular-nums whitespace-nowrap ${
                            it.cents < 0 ? 'text-income' : 'text-main'
                          }`}
                        >
                          {fmtDisp(it.cents)}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-dim" />
                      </div>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[var(--hairline)] overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, background: it.color }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="glass-card rounded-[20px] p-4 sm:p-5 space-y-4">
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
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: activeDetailCategory.color }} />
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

              {detailCatPickerOpen && (
                <div className="rounded-[14px] border border-hairline bg-[rgba(var(--card-rgb),0.92)] overflow-hidden spring-enter">
                  <div className="px-3.5 py-2 border-b border-hairline bg-[var(--surface-subtle)]/60 flex items-center justify-between text-[11px] text-sub">
                    <span className="font-semibold">选择分类</span>
                    <button type="button" onClick={() => setDetailCatPickerOpen(false)} className="text-dim hover:text-main cursor-pointer">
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
                        detailCategoryId === 'all' ? 'bg-accent-soft text-accent font-semibold' : 'hover:bg-[var(--hover-bg)] text-main'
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
                            selected ? 'bg-accent-soft text-accent font-semibold' : 'hover:bg-[var(--hover-bg)] text-main'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-[6px] flex items-center justify-center text-white shrink-0" style={{ background: it.color }}>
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

          {detailTxs.length === 0 ? (
            <div className="text-sm text-dim py-8 text-center">当前周期暂无账单明细</div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {detailTxs.map((tx) => (
                <BillTicketStub
                  key={tx.id}
                  tx={tx}
                  category={tx.categoryId ? catMap.get(tx.categoryId) : undefined}
                  account={accMap.get(tx.accountId)}
                  toAccount={tx.toAccountId ? accMap.get(tx.toAccountId) : undefined}
                  masked={privacyMask}
                  compact
                  onClick={() => openTicketDetail({ kind: 'tx', id: tx.id })}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
