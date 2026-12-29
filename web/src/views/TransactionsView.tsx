import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import type { TransactionType } from '../../../shared/types';
import { api } from '../api/client';
import { BillTicketStub } from '../components/BillTicketStub';
import { SegmentedSlider } from '../components/SegmentedSlider';
import { useApp, type PeriodMode } from '../context/AppContext';
import { fmtCents, getWeekRange, todayIso } from '../utils/format';
import { applyTxBalanceDelta, clampDayInMonth } from '../utils/ledgerMath';
import { TxFilterToolbar } from './transactions/TxFilterToolbar';
import { TxPeriodSummaryCard } from './transactions/TxPeriodSummaryCard';

type TxTab = 'recent' | 'period' | 'trash';

export function TransactionsView() {
  const {
    isDemoMode,
    accounts,
    setAccounts,
    categories,
    transactions,
    setTransactions,
    trashedTransactions,
    setTrashedTransactions,
    year,
    month,
    selectedDay,
    periodMode,
    setPeriod,
    stepPeriod,
    displayCurrency,
    convertCnyToDisplay,
    privacyMask,
    openTicketDetail,
    refreshAll,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<TxTab>('period');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [selectedCalDate, setSelectedCalDate] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [accFilter, setAccFilter] = useState('all');

  useEffect(() => {
    setSelectedCalDate(null);
  }, [year, month, periodMode]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const weekRange = useMemo(() => {
    const anchorDay = clampDayInMonth(year, month, selectedDay || new Date().getDate());
    return getWeekRange(year, month, anchorDay);
  }, [year, month, selectedDay]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'week') {
      const s = weekRange.start;
      const e = weekRange.end;
      return `${s.getMonth() + 1}月${s.getDate()}日 – ${e.getMonth() + 1}月${e.getDate()}日`;
    }
    if (periodMode === 'year') return `${year}年 全年`;
    return `${year}年 ${month}月`;
  }, [periodMode, year, month, weekRange]);

  const periodFileSlug = useMemo(() => {
    if (periodMode === 'year') return String(year);
    if (periodMode === 'week') return `${weekRange.startIso}_to_${weekRange.endIso}`;
    return `${year}-${String(month).padStart(2, '0')}`;
  }, [periodMode, year, month, weekRange]);

  const periodTxs = useMemo(() => {
    if (periodMode === 'year') return transactions.filter((t) => t.date.startsWith(`${year}-`));
    if (periodMode === 'week') return transactions.filter((t) => t.date >= weekRange.startIso && t.date <= weekRange.endIso);
    return transactions.filter((t) => t.date.startsWith(`${year}-${String(month).padStart(2, '0')}`));
  }, [transactions, periodMode, year, month, weekRange]);

  const scopedTxs = useMemo(() => {
    if (tab === 'trash') return trashedTransactions;
    if (tab === 'recent') {
      return [...transactions]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 60);
    }
    if (selectedCalDate && periodMode !== 'year') {
      return periodTxs.filter((t) => t.date === selectedCalDate);
    }
    return periodTxs;
  }, [tab, transactions, trashedTransactions, periodTxs, selectedCalDate, periodMode]);

  const scopeStats = useMemo(() => {
    const inc = scopedTxs.filter((t) => t.type === 'income');
    const exp = scopedTxs.filter((t) => t.type === 'expense');
    const trf = scopedTxs.filter((t) => t.type === 'transfer');
    const incSum = inc.reduce((s, t) => s + t.baseAmountCents, 0);
    const expSum = exp.reduce((s, t) => s + t.baseAmountCents, 0);
    const trfSum = trf.reduce((s, t) => s + t.baseAmountCents, 0);
    return { incSum, expSum, trfSum, net: incSum - expSum };
  }, [scopedTxs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedTxs.filter((t) => {
      if (tab !== 'trash' && typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (catFilter !== 'all' && t.categoryId !== catFilter) return false;
      if (accFilter !== 'all' && t.accountId !== accFilter && t.toAccountId !== accFilter) return false;
      if (q) {
        const catName = (t.categoryId && catMap.get(t.categoryId)?.name) || '';
        const accName = accMap.get(t.accountId)?.name || '';
        const hay = `${t.note} ${catName} ${accName} ${(Math.abs(t.amountCents) / 100).toFixed(2)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedTxs, tab, typeFilter, catFilter, accFilter, search, catMap, accMap]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const tx of filtered) {
      const list = map.get(tx.date) || [];
      list.push(tx);
      map.set(tx.date, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const handleSelectPeriodMode = (mode: PeriodMode) => {
    setSelectedCalDate(null);
    setPeriod({
      periodMode: mode,
      selectedDay: mode === 'week' ? selectedDay || new Date().getDate() : null,
    });
  };

  const handleStepPeriod = (delta: number) => {
    setSelectedCalDate(null);
    stepPeriod(delta);
  };

  const handleJumpToMonth = (targetMonth: number) => {
    setSelectedCalDate(null);
    setPeriod({ periodMode: 'month', year, month: targetMonth, selectedDay: null });
  };

  async function handleSoftDelete(id: string) {
    if (isDemoMode) {
      const target = transactions.find((t) => t.id === id);
      if (!target) return;
      setTransactions((prev) => prev.filter((t) => t.id !== id));
      setTrashedTransactions((prev) => [{ ...target, deletedAt: todayIso() }, ...prev]);
      setAccounts((prev) => applyTxBalanceDelta(prev, target, -1));
      showToast('已移入 30 天回收站并回滚账户余额', 'info');
      return;
    }
    try {
      await api.softDeleteTransaction(id);
      showToast('已移入 30 天回收站并自动回滚账户余额', 'info');
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除失败', 'error');
    }
  }

  async function handleRestore(id: string) {
    if (isDemoMode) {
      const target = trashedTransactions.find((t) => t.id === id);
      if (!target) return;
      setTrashedTransactions((prev) => prev.filter((t) => t.id !== id));
      setTransactions((prev) => [{ ...target, deletedAt: null }, ...prev]);
      setAccounts((prev) => applyTxBalanceDelta(prev, target, 1));
      showToast('已恢复账单并重新计入账户余额', 'success');
      return;
    }
    try {
      await api.restoreTransaction(id);
      showToast('已恢复账单并重新计入账户余额', 'success');
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '恢复失败', 'error');
    }
  }

  async function handleRestoreAll() {
    if (isDemoMode) {
      const toRestore = trashedTransactions;
      const count = toRestore.length;
      if (count === 0) return;
      setTransactions((prev) => [...toRestore.map((t) => ({ ...t, deletedAt: null })), ...prev]);
      setAccounts((prev) => toRestore.reduce((accList, tx) => applyTxBalanceDelta(accList, tx, 1), prev));
      setTrashedTransactions([]);
      showToast(`已全部恢复 ${count} 笔账单并更新账户余额`, 'success');
      return;
    }
    const res = await api.restoreAllTrash();
    showToast(`已全部恢复 ${res.restored} 笔账单`, 'success');
    await refreshAll();
  }

  async function handleEmptyTrash() {
    if (isDemoMode) {
      const count = trashedTransactions.length;
      setTrashedTransactions([]);
      showToast(`已清空回收站 ${count} 笔账单`, 'info');
      return;
    }
    const res = await api.emptyTrash();
    showToast(`已彻底清除回收站中的 ${res.deleted} 笔账单`, 'info');
    await refreshAll();
  }

  const hasActiveFilter =
    typeFilter !== 'all' || catFilter !== 'all' || accFilter !== 'all' || Boolean(search) || selectedCalDate !== null;

  return (
    <section className="space-y-5 view-enter">
      <h1 className="font-serif-display text-[30px] sm:text-[38px] font-semibold text-main leading-tight">旅途票夹</h1>

      {/* 3-Tab Segmented Slider: 最近录入 | 周期账单 | 回收站 */}
      <SegmentedSlider<TxTab>
        variant="card"
        ariaLabel="票夹视图切换"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'recent', label: '最近录入' },
          { value: 'period', label: '周期账单' },
          {
            value: 'trash',
            label: (
              <span className="inline-flex items-center justify-center gap-1.5">
                <span>回收站</span>
                {trashedTransactions.length > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-expense-soft text-expense tabular-nums">
                    {trashedTransactions.length}
                  </span>
                )}
              </span>
            ),
          },
        ]}
        className="grid grid-cols-3 sm:inline-grid sm:min-w-[340px] text-xs sm:text-sm font-medium"
        buttonClassName="px-3 sm:px-5 py-2 inline-flex items-center justify-center"
      />

      {tab === 'trash' && (
        <div className="glass-card rounded-[18px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-[11px] bg-expense-soft text-expense flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-semibold text-main">30 天账单回收站</div>
              <p className="text-xs text-dim mt-0.5">
                已删除的账单最多保留 30 天；恢复后会自动重新计入对应账户余额。
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => void handleRestoreAll()} className="btn-secondary px-3.5 py-2 rounded-[10px] text-xs font-medium">
              全部恢复
            </button>
            <button onClick={() => void handleEmptyTrash()} className="px-3.5 py-2 rounded-[10px] bg-expense-soft text-expense text-xs font-semibold">
              清空回收站
            </button>
          </div>
        </div>
      )}

      {tab === 'period' && (
        <TxPeriodSummaryCard
          periodMode={periodMode}
          year={year}
          month={month}
          weekDays={weekRange.days}
          periodLabel={periodLabel}
          fileSlug={periodFileSlug}
          periodTxs={periodTxs}
          selectedDate={selectedCalDate}
          onSelectDate={setSelectedCalDate}
          onJumpToMonth={handleJumpToMonth}
          onSelectMode={handleSelectPeriodMode}
          onStepPeriod={handleStepPeriod}
          scopeStats={scopeStats}
          typeFilter={typeFilter}
          onChangeTypeFilter={setTypeFilter}
          filteredTxs={filtered}
          displayCurrency={displayCurrency}
          convertCnyToDisplay={convertCnyToDisplay}
          privacyMask={privacyMask}
          onExportDone={() => showToast('已导出当前视图 CSV', 'success')}
        />
      )}

      <div className="glass-card rounded-[18px] p-3 sm:p-6 space-y-4">
        {tab === 'recent' && <h2 className="font-serif-display text-xl font-semibold text-main">最近录入</h2>}

        <TxFilterToolbar
          search={search}
          onSearchChange={setSearch}
          catFilter={catFilter}
          onCatFilterChange={setCatFilter}
          accFilter={accFilter}
          onAccFilterChange={setAccFilter}
          categories={categories}
          accounts={accounts}
          catMap={catMap}
          accMap={accMap}
          filteredCount={filtered.length}
          scopedCount={scopedTxs.length}
          hasActiveFilter={hasActiveFilter}
          onResetFilters={() => {
            setTypeFilter('all');
            setCatFilter('all');
            setAccFilter('all');
            setSearch('');
            setSelectedCalDate(null);
          }}
        />

        {groupedByDate.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <div className="w-11 h-11 rounded-[12px] bg-accent-soft text-accent font-serif-display text-lg font-semibold flex items-center justify-center mx-auto">
              记
            </div>
            <div className="text-sm font-semibold text-main">这个期间还没有账目</div>
            <p className="text-xs text-dim">每一笔小记录，都会让生活更清楚。</p>
          </div>
        ) : (
          <div className="space-y-5">
            {groupedByDate.map(([dateStr, items]) => {
              const dayExp = items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.baseAmountCents, 0);
              const dayInc = items.filter((t) => t.type === 'income').reduce((s, t) => s + t.baseAmountCents, 0);
              return (
                <div key={dateStr}>
                  <div className="flex items-center justify-between text-xs pb-2 border-b border-hairline">
                    <span className="font-semibold text-main tabular-nums">{dateStr}</span>
                    <span className="text-dim tabular-nums flex items-center gap-3">
                      {dayInc > 0 && (
                        <span className="text-income">
                          收 {fmtCents(convertCnyToDisplay(dayInc), displayCurrency, { masked: privacyMask })}
                        </span>
                      )}
                      {dayExp !== 0 && (
                        <span className="text-expense">
                          支 {fmtCents(convertCnyToDisplay(dayExp), displayCurrency, { masked: privacyMask })}
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="space-y-2.5 pt-2.5">
                    {items.map((tx) => {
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
                          onClick={tab !== 'trash' ? () => openTicketDetail({ kind: 'tx', id: tx.id }) : undefined}
                          onDiscard={tab !== 'trash' ? () => void handleSoftDelete(tx.id) : undefined}
                          actions={
                            tab === 'trash' ? (
                              <button
                                type="button"
                                onClick={() => void handleRestore(tx.id)}
                                className="p-2 rounded-[9px] bg-income-soft text-income"
                                title="恢复账单"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            ) : undefined
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
