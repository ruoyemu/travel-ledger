import { useMemo, useState } from 'react';
import { ArrowLeftRight, Eye, Plus, RefreshCw } from 'lucide-react';
import { CURRENCY_SYMBOLS, type CurrencyCode } from '../../../shared/types';
import { api } from '../api/client';
import { CurrencySwitcherButton, CurrencySwitcherPanel } from '../components/CurrencySwitcherPanel';
import { PeelFilmAccountCard, PeelFilmKpiCell } from '../components/PeelFilmAccountCards';
import { PeelCornerIcon } from '../components/peelFilmEngine';
import { useApp } from '../context/AppContext';
import { fmtCents, getCrossRate } from '../utils/format';

export function AccountsView() {
  const {
    isDemoMode,
    accounts,
    fxRates,
    displayCurrency,
    convertToDisplay,
    setAddAccountOpen,
    setCalibrateAccountTarget,
    openEntryModal,
    refreshAll,
    showToast,
  } = useApp();

  const [refreshingRates, setRefreshingRates] = useState(false);
  const [currencyPanelOpen, setCurrencyPanelOpen] = useState(false);
  const [revealedIds, setRevealedIds] = useState<string[]>([]);

  const revealedSet = useMemo(() => new Set(revealedIds), [revealedIds]);

  const revealedCount = useMemo(
    () => accounts.filter((a) => revealedSet.has(a.id)).length,
    [accounts, revealedSet]
  );

  const allRevealed = accounts.length > 0 && revealedCount === accounts.length;
  const anyRevealed = revealedCount > 0;

  const totalNetWorthDisplayCents = useMemo(
    () => accounts.reduce((s, a) => s + convertToDisplay(a.balanceCents, a.currency), 0),
    [accounts, convertToDisplay]
  );

  const nativeCount = accounts.filter((a) => a.currency === displayCurrency).length;
  const foreignCount = accounts.length - nativeCount;

  const fxPreviewText = useMemo(() => {
    const samplePair: CurrencyCode[] =
      displayCurrency === 'CNY'
        ? ['USD', 'EUR']
        : displayCurrency === 'USD'
          ? ['CNY', 'EUR']
          : ['CNY', 'USD'];
    return samplePair
      .map((code) => {
        const rate = getCrossRate(code, displayCurrency, fxRates.rates);
        const formatted = rate >= 10 ? rate.toFixed(1) : rate >= 1 ? rate.toFixed(2) : rate.toFixed(4);
        return `1 ${code} ≈ ${CURRENCY_SYMBOLS[displayCurrency]}${formatted}`;
      })
      .join(' · ');
  }, [displayCurrency, fxRates.rates]);

  function handleRevealAccount(accountId: string) {
    setRevealedIds((prev) => (prev.includes(accountId) ? prev : [...prev, accountId]));
  }

  function handleCoverAccount(accountId: string) {
    setRevealedIds((prev) => prev.filter((id) => id !== accountId));
  }

  function handleRevealAll() {
    setRevealedIds(accounts.map((a) => a.id));
  }

  function handleCoverAll() {
    setRevealedIds([]);
  }

  async function handleRefreshRates() {
    if (isDemoMode) {
      showToast('当前使用内置参考汇率，可在货币面板中自定义汇率', 'info');
      return;
    }
    setRefreshingRates(true);
    try {
      await api.refreshFxRates();
      await refreshAll();
      showToast('已更新最新公开汇率缓存', 'success');
    } catch {
      showToast('汇率接口暂不可达，继续使用本地缓存汇率', 'warning');
    } finally {
      setRefreshingRates(false);
    }
  }

  return (
    <section className="space-y-5 view-enter">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif-display text-[30px] sm:text-[38px] font-semibold text-main leading-tight">
          随行行囊
        </h1>

        <div className="w-full sm:w-auto flex items-center gap-2 min-w-0">
          <CurrencySwitcherButton
            open={currencyPanelOpen}
            onToggle={() => setCurrencyPanelOpen((o) => !o)}
            compact
            className="flex-1 sm:flex-none"
          />

          <button
            type="button"
            onClick={() => void handleRefreshRates()}
            disabled={refreshingRates}
            className="btn-secondary pressable px-3 h-9 sm:h-10 rounded-[10px] sm:rounded-[11px] text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
            title="刷新公开汇率"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingRates ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">刷新汇率</span>
          </button>

          {!allRevealed && accounts.length > 0 && (
            <button
              type="button"
              onClick={handleRevealAll}
              className="btn-secondary pressable flex-1 sm:flex-none px-3 h-9 sm:h-10 rounded-[10px] sm:rounded-[11px] text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5 text-income shrink-0" />
              <span>全部撕膜</span>
            </button>
          )}
          {anyRevealed && (
            <button
              type="button"
              onClick={handleCoverAll}
              className="btn-secondary pressable flex-1 sm:flex-none px-3 h-9 sm:h-10 rounded-[10px] sm:rounded-[11px] text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <PeelCornerIcon className="w-3.5 h-3.5 text-accent shrink-0" />
              <span>全部贴膜</span>
            </button>
          )}
        </div>
      </div>

      {currencyPanelOpen && <CurrencySwitcherPanel onClose={() => setCurrencyPanelOpen(false)} />}

      {/* Unified KPI Panel: Full-Width Total Assets Row + 3-Column Action Row */}
      <div className="glass-card rounded-[20px] overflow-hidden">
        <PeelFilmKpiCell
          covered={!allRevealed}
          accentColor="#b85c3b"
          revealedCount={revealedCount}
          totalCount={accounts.length}
          onRevealAll={handleRevealAll}
        >
          <div className="bg-accent text-white px-4 py-4 sm:px-6 sm:py-5 flex flex-col justify-between min-h-[116px] sm:min-h-[132px]">
            <div className="text-xs font-medium text-white/85 flex items-center justify-between gap-2">
              <span className="truncate">总资产折合 ({displayCurrency})</span>
              <button
                type="button"
                data-no-peel="true"
                onClick={handleCoverAll}
                className="pressable shrink-0 px-2.5 py-0.5 rounded-full bg-black/22 hover:bg-black/34 border border-white/25 text-[11px] font-semibold text-white inline-flex items-center gap-1 transition cursor-pointer"
                title="一键重新贴膜隐藏全部余额"
              >
                <PeelCornerIcon className="w-3 h-3" />
                <span>贴膜</span>
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 min-w-0">
              <div className="text-2xl sm:text-3xl font-bold tabular-nums leading-tight whitespace-nowrap">
                {fmtCents(totalNetWorthDisplayCents, displayCurrency, { masked: false })}
              </div>
              <div className="text-[11px] text-white/80 tabular-nums truncate">
                {fxPreviewText}
              </div>
            </div>
          </div>
        </PeelFilmKpiCell>

        <div className="grid grid-cols-3 divide-x divide-hairline border-t border-hairline">
          <div className="px-3 py-3.5 sm:px-5 sm:py-4 md:px-6 md:py-5 flex flex-col justify-between min-w-0">
            <div className="text-[11px] sm:text-xs font-medium text-sub truncate">账户数量</div>
            <div className="text-lg sm:text-2xl font-bold tabular-nums text-main mt-1.5 whitespace-nowrap">
              {accounts.length} <span className="text-xs sm:text-sm font-normal text-sub">个</span>
            </div>
            <div className="text-[11px] sm:text-xs text-dim mt-2 truncate">
              {displayCurrency} {nativeCount} · 其他 {foreignCount}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAddAccountOpen(true)}
            className="text-left px-3 py-3.5 sm:px-5 sm:py-4 md:px-6 md:py-5 hover:bg-[var(--hover-bg)] transition flex flex-col justify-between cursor-pointer min-w-0"
          >
            <div className="text-[11px] sm:text-xs font-medium text-sub flex items-center justify-between gap-1">
              <span className="truncate">新增账户</span>
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-accent shrink-0" />
            </div>
            <div className="font-serif-display text-sm sm:text-xl font-semibold text-main mt-1.5 truncate">
              添加新账户
            </div>
            <div className="text-[11px] sm:text-xs text-dim mt-2 truncate">银行卡 / 钱包</div>
          </button>

          <button
            type="button"
            onClick={() => openEntryModal('manual', 'transfer')}
            className="text-left px-3 py-3.5 sm:px-5 sm:py-4 md:px-6 md:py-5 hover:bg-[var(--hover-bg)] transition flex flex-col justify-between cursor-pointer min-w-0"
          >
            <div className="text-[11px] sm:text-xs font-medium text-sub flex items-center justify-between gap-1">
              <span className="truncate">内部转账</span>
              <ArrowLeftRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-accent shrink-0" />
            </div>
            <div className="font-serif-display text-sm sm:text-xl font-semibold text-main mt-1.5 truncate">
              账户间划转
            </div>
            <div className="text-[11px] sm:text-xs text-dim mt-2 truncate">跨币种折算</div>
          </button>
        </div>
      </div>

      {accounts.length === 0 ? (
        <div className="glass-card rounded-[20px] py-14 text-center space-y-2">
          <div className="text-sm font-semibold text-main">还没有资金账户</div>
          <p className="text-xs text-dim">点击右上角「新增账户」添加你的银行卡或电子钱包。</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pr-4 pt-1">
          {accounts.map((acc) => (
            <PeelFilmAccountCard
              key={acc.id}
              acc={acc}
              displayCurrency={displayCurrency}
              displayEqCents={convertToDisplay(acc.balanceCents, acc.currency)}
              isRevealed={revealedSet.has(acc.id)}
              onReveal={() => handleRevealAccount(acc.id)}
              onCover={() => handleCoverAccount(acc.id)}
              onTransfer={() => openEntryModal('manual', 'transfer')}
              onCalibrate={() => setCalibrateAccountTarget(acc)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
