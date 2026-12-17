import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { TransactionType } from '../../../shared/types';
import { api } from '../api/client';
import { BillTicketStub } from '../components/BillTicketStub';
import { CalendarPopover } from '../components/CalendarPopover';
import { useApp } from '../context/AppContext';
import { fmtCents } from '../utils/format';
import { DynamicIcon } from '../utils/icons';

type TxTab = 'recent' | 'month' | 'year' | 'trash';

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

  const [tab, setTab] = useState<TxTab>('month');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [accFilter, setAccFilter] = useState('all');
  const [openPicker, setOpenPicker] = useState<'category' | 'account' | null>(null);
  const [calOpen, setCalOpen] = useState(false);
  const calAnchorRef = useRef<HTMLDivElement>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const scopedTxs = useMemo(() => {
    if (tab === 'trash') return trashedTransactions;
    if (tab === 'recent') return transactions.slice(0, 60);
    if (tab === 'year') return transactions.filter((t) => t.date.startsWith(`${year}-`));
    return transactions.filter((t) => t.date.startsWith(`${year}-${String(month).padStart(2, '0')}`));
  }, [tab, transactions, trashedTransactions, year, month]);

  const scopeStats = useMemo(() => {
    const inc = scopedTxs.filter((t) => t.type === 'income');
    const exp = scopedTxs.filter((t) => t.type === 'expense');
    const trf = scopedTxs.filter((t) => t.type === 'transfer');
    const incSum = inc.reduce((s, t) => s + t.baseAmountCents, 0);
    const expSum = exp.reduce((s, t) => s + t.baseAmountCents, 0);
    const trfSum = trf.reduce((s, t) => s + t.baseAmountCents, 0);
    return { incSum, incCnt: inc.length, expSum, expCnt: exp.length, trfSum, trfCnt: trf.length, net: incSum - expSum };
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

  async function handleSoftDelete(id: string) {
    if (isDemoMode) {
      const target = transactions.find((t) => t.id === id);
      if (!target) return;
      setTransactions((prev) => prev.filter((t) => t.id !== id));
      setTrashedTransactions((prev) => [{ ...target, deletedAt: new Date().toISOString().slice(0, 10) }, ...prev]);
      setAccounts((prev) =>
        prev.map((a) => {
          if (target.type === 'expense' && a.id === target.accountId) return { ...a, balanceCents: a.balanceCents + target.amountCents };
          if (target.type === 'income' && a.id === target.accountId) return { ...a, balanceCents: a.balanceCents - target.amountCents };
          return a;
        })
      );
      showToast('已移入 30 天回收站', 'info');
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
      showToast('已恢复账单', 'success');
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
      const count = trashedTransactions.length;
      setTransactions((prev) => [...trashedTransactions.map((t) => ({ ...t, deletedAt: null })), ...prev]);
      setTrashedTransactions([]);
      showToast(`已全部恢复 ${count} 笔账单`, 'success');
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

  return (
    <section className="space-y-5 view-enter">
      {/* Page Heading */}
      <h1 className="font-serif-display text-[30px] sm:text-[38px] font-semibold text-main leading-tight">旅途票夹</h1>

      {/* 4-Tab Sliding Segmented Control */}
      <div className="segmented-track grid grid-cols-4 sm:inline-grid sm:min-w-[400px] text-xs sm:text-sm font-medium">
        {(
          [
            { id: 'recent', label: '最近录入' },
            { id: 'month', label: '月账单' },
            { id: 'year', label: '年账单' },
            { id: 'trash', label: '回收站' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              if (t.id === 'month' && periodMode !== 'month') setPeriod({ periodMode: 'month', selectedDay: null });
              if (t.id === 'year' && periodMode !== 'year') setPeriod({ periodMode: 'year', selectedDay: null });
            }}
            className={`segmented-pill px-3 sm:px-5 py-2 inline-flex items-center justify-center gap-1.5 ${
              tab === t.id ? 'active' : ''
            }`}
          >
            <span>{t.label}</span>
            {t.id === 'trash' && trashedTransactions.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-expense-soft text-expense tabular-nums">
                {trashedTransactions.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Trash Banner */}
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

      {/* Period + 3-Col Summary Strip (Month / Year tabs) */}
      {(tab === 'month' || tab === 'year') && (
        <div className="glass-card rounded-[18px] overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3">
            <div className="hidden sm:block sm:w-28" />
            <div ref={calAnchorRef} className="flex items-center gap-2 mx-auto sm:mx-0 relative">
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                className="w-8 h-8 rounded-[10px] btn-secondary flex items-center justify-center text-sub"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCalOpen((o) => !o)}
                className="px-3 py-1 rounded-[9px] hover:bg-[var(--hover-bg)] font-serif-display text-base sm:text-lg font-semibold text-main tabular-nums"
              >
                {tab === 'year' ? `${year}年 全年` : `${year}年 ${month}月`}
              </button>
              <button
                type="button"
                onClick={() => stepPeriod(1)}
                className="w-8 h-8 rounded-[10px] btn-secondary flex items-center justify-center text-sub"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <CalendarPopover open={calOpen} onClose={() => setCalOpen(false)} anchorRef={calAnchorRef} />
            </div>
            <div className="hidden sm:flex items-center justify-end sm:w-28">
              <button
                type="button"
                onClick={() => {
                  const header = '日期,类型,币种,金额,折合CNY,备注';
                  const rows = filtered.map((t) =>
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
                  a.download = `moneybook-${tab === 'year' ? year : `${year}-${String(month).padStart(2, '0')}`}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                  showToast('已导出当前视图 CSV', 'success');
                }}
                className="btn-secondary px-3 py-1.5 rounded-[10px] text-xs font-medium flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> 导出视图
              </button>
            </div>
          </div>

          {/* 4-Column Clickable Strip (2x2 until lg so full amounts never truncate; 4-across on wide desktop) */}
          <div className="grid grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setTypeFilter(typeFilter === 'income' ? 'all' : 'income')}
              className={`relative text-left px-4 py-3.5 sm:px-5 sm:py-4 lg:px-4 border-r border-b lg:border-b-0 border-hairline transition cursor-pointer ${
                typeFilter === 'income' ? 'bg-income-soft' : 'hover:bg-[var(--hover-bg)]'
              }`}
            >
              {typeFilter === 'income' && (
                <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[var(--income)]" />
              )}
              <div className="text-xs font-medium text-sub flex items-center justify-between gap-1">
                <span>收入</span>
                {typeFilter === 'income' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--income)] text-white">
                    已筛
                  </span>
                )}
              </div>
              <div className="text-lg sm:text-xl lg:text-[18px] xl:text-[21px] font-bold tabular-nums tracking-tight text-income mt-1 whitespace-nowrap">
                {fmtCents(convertCnyToDisplay(scopeStats.incSum), displayCurrency, { masked: privacyMask })}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTypeFilter(typeFilter === 'expense' ? 'all' : 'expense')}
              className={`relative text-left px-4 py-3.5 sm:px-5 sm:py-4 lg:px-4 border-b lg:border-b-0 lg:border-r border-hairline transition cursor-pointer ${
                typeFilter === 'expense' ? 'bg-expense-soft' : 'hover:bg-[var(--hover-bg)]'
              }`}
            >
              {typeFilter === 'expense' && (
                <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[var(--expense)]" />
              )}
              <div className="text-xs font-medium text-sub flex items-center justify-between gap-1">
                <span>支出</span>
                {typeFilter === 'expense' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--expense)] text-white">
                    已筛
                  </span>
                )}
              </div>
              <div className="text-lg sm:text-xl lg:text-[18px] xl:text-[21px] font-bold tabular-nums tracking-tight text-expense mt-1 whitespace-nowrap">
                {fmtCents(convertCnyToDisplay(scopeStats.expSum), displayCurrency, { masked: privacyMask })}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTypeFilter(typeFilter === 'transfer' ? 'all' : 'transfer')}
              className={`relative text-left px-4 py-3.5 sm:px-5 sm:py-4 lg:px-4 border-r border-hairline transition cursor-pointer ${
                typeFilter === 'transfer' ? 'bg-[#6366f1]/10' : 'hover:bg-[var(--hover-bg)]'
              }`}
            >
              {typeFilter === 'transfer' && (
                <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#6366f1]" />
              )}
              <div className="text-xs font-medium text-sub flex items-center justify-between gap-1">
                <span>转账</span>
                {typeFilter === 'transfer' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#6366f1] text-white">
                    已筛
                  </span>
                )}
              </div>
              <div className="text-lg sm:text-xl lg:text-[18px] xl:text-[21px] font-bold tabular-nums tracking-tight text-[#6366f1] mt-1 whitespace-nowrap">
                {fmtCents(convertCnyToDisplay(scopeStats.trfSum), displayCurrency, { masked: privacyMask })}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className="text-left px-4 py-3.5 sm:px-5 sm:py-4 lg:px-4 bg-accent text-white transition hover:opacity-95 cursor-pointer"
            >
              <div className="text-xs font-medium text-white/85">结余</div>
              <div className="text-lg sm:text-xl lg:text-[18px] xl:text-[21px] font-bold tabular-nums tracking-tight text-white mt-1 whitespace-nowrap">
                {fmtCents(convertCnyToDisplay(scopeStats.net), displayCurrency, { masked: privacyMask })}
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Search + Filter Toolbar & Ledger Card */}
      <div className="glass-card rounded-[18px] p-4 sm:p-6 space-y-4">
        {tab === 'recent' && (
          <h2 className="font-serif-display text-xl font-semibold text-main">最近录入</h2>
        )}

        <div className="space-y-2.5">
          {/* Responsive Toolbar: Search above Pickers on narrow screens; Search (left) + Pickers (right) on wider screens */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
            {/* Search Bar */}
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索备注、分类、账户或金额"
                className="input-surface w-full pl-10 pr-4 h-10 rounded-[11px] text-sm"
              />
            </div>

            {/* Category & Account Table-Picker Triggers */}
            <div className="grid grid-cols-2 lg:flex lg:items-center gap-2.5 shrink-0">
              {/* Category Table-Picker Trigger */}
              <button
                type="button"
                onClick={() => setOpenPicker((p) => (p === 'category' ? null : 'category'))}
                className={`input-surface w-full lg:w-40 xl:w-44 px-3.5 h-10 rounded-[11px] text-xs font-medium flex items-center justify-between gap-2 transition cursor-pointer ${
                  openPicker === 'category' || catFilter !== 'all'
                    ? 'border-[var(--accent)] text-accent'
                    : 'text-main'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {catFilter !== 'all' && catMap.get(catFilter) && (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: catMap.get(catFilter)?.color }}
                    />
                  )}
                  <span className="truncate">
                    {catFilter === 'all' ? '全部分类' : catMap.get(catFilter)?.name || '全部分类'}
                  </span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-dim shrink-0 transition-transform duration-200 ${
                    openPicker === 'category' ? 'rotate-180 text-accent' : ''
                  }`}
                />
              </button>

              {/* Account Table-Picker Trigger */}
              <button
                type="button"
                onClick={() => setOpenPicker((p) => (p === 'account' ? null : 'account'))}
                className={`input-surface w-full lg:w-40 xl:w-44 px-3.5 h-10 rounded-[11px] text-xs font-medium flex items-center justify-between gap-2 transition cursor-pointer ${
                  openPicker === 'account' || accFilter !== 'all'
                    ? 'border-[var(--accent)] text-accent'
                    : 'text-main'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {accFilter !== 'all' && accMap.get(accFilter) && (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: accMap.get(accFilter)?.color }}
                    />
                  )}
                  <span className="truncate">
                    {accFilter === 'all' ? '全部账户' : accMap.get(accFilter)?.name || '全部账户'}
                  </span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-dim shrink-0 transition-transform duration-200 ${
                    openPicker === 'account' ? 'rotate-180 text-accent' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Table-Grid Category Selector Panel (表格式选择) */}
          {openPicker === 'category' && (
            <div className="rounded-[14px] border border-hairline bg-[rgba(var(--card-rgb),0.92)] overflow-hidden spring-enter">
              <div className="px-3.5 py-2 border-b border-hairline bg-[var(--surface-subtle)]/60 flex items-center justify-between text-[11px] text-sub">
                <span className="font-semibold">选择分类</span>
                <button
                  type="button"
                  onClick={() => setOpenPicker(null)}
                  className="text-dim hover:text-main"
                >
                  收起
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 border-collapse">
                <button
                  type="button"
                  onClick={() => {
                    setCatFilter('all');
                    setOpenPicker(null);
                  }}
                  className={`px-3 py-2.5 border-r border-b border-hairline text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                    catFilter === 'all'
                      ? 'bg-accent-soft text-accent font-semibold'
                      : 'hover:bg-[var(--hover-bg)] text-main'
                  }`}
                >
                  <span className="truncate">全部分类</span>
                  {catFilter === 'all' && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
                {categories.map((c) => {
                  const selected = catFilter === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCatFilter(c.id);
                        setOpenPicker(null);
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
                          style={{ background: c.color }}
                        >
                          <DynamicIcon name={c.icon} className="w-3 h-3" />
                        </span>
                        <span className="truncate">{c.name}</span>
                      </span>
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Table-Grid Account Selector Panel (表格式选择) */}
          {openPicker === 'account' && (
            <div className="rounded-[14px] border border-hairline bg-[rgba(var(--card-rgb),0.92)] overflow-hidden spring-enter">
              <div className="px-3.5 py-2 border-b border-hairline bg-[var(--surface-subtle)]/60 flex items-center justify-between text-[11px] text-sub">
                <span className="font-semibold">选择账户</span>
                <button
                  type="button"
                  onClick={() => setOpenPicker(null)}
                  className="text-dim hover:text-main"
                >
                  收起
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 border-collapse">
                <button
                  type="button"
                  onClick={() => {
                    setAccFilter('all');
                    setOpenPicker(null);
                  }}
                  className={`px-3 py-2.5 border-r border-b border-hairline text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                    accFilter === 'all'
                      ? 'bg-accent-soft text-accent font-semibold'
                      : 'hover:bg-[var(--hover-bg)] text-main'
                  }`}
                >
                  <span className="truncate">全部账户</span>
                  {accFilter === 'all' && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
                {accounts.map((a) => {
                  const selected = accFilter === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setAccFilter(a.id);
                        setOpenPicker(null);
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
                          style={{ background: a.color }}
                        >
                          <DynamicIcon name={a.icon} className="w-3 h-3" />
                        </span>
                        <span className="truncate">{a.name}</span>
                      </span>
                      <span className="text-[10px] text-dim shrink-0">
                        {selected ? <Check className="w-3.5 h-3.5 text-accent" /> : a.currency}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-hairline text-xs text-dim flex items-center justify-between">
          <span className="tabular-nums">
            已显示 <strong className="text-main">{filtered.length}</strong> / {scopedTxs.length} 笔
          </span>
          {(typeFilter !== 'all' || catFilter !== 'all' || accFilter !== 'all' || search) && (
            <button
              type="button"
              onClick={() => {
                setTypeFilter('all');
                setCatFilter('all');
                setAccFilter('all');
                setSearch('');
              }}
              className="text-accent hover:underline font-medium"
            >
              重置筛选
            </button>
          )}
        </div>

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
                      {dayInc > 0 && <span className="text-income">收 {fmtCents(convertCnyToDisplay(dayInc), displayCurrency, { masked: privacyMask })}</span>}
                      {dayExp !== 0 && <span className="text-expense">支 {fmtCents(convertCnyToDisplay(dayExp), displayCurrency, { masked: privacyMask })}</span>}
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
