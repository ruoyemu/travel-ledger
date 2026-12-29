import { useState } from 'react';
import { Check, ChevronDown, Globe, RotateCcw } from 'lucide-react';
import {
  CURRENCY_LIST,
  CURRENCY_SYMBOLS,
  DEFAULT_RATES_TO_CNY,
  type CurrencyCode,
} from '../../../shared/types';
import { useApp } from '../context/AppContext';

export function CurrencySwitcherButton({
  open,
  onToggle,
  compact = false,
  className = '',
}: {
  open: boolean;
  onToggle: () => void;
  compact?: boolean;
  className?: string;
}) {
  const { displayCurrency } = useApp();

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`pressable px-3 ${compact ? 'h-9 rounded-[10px]' : 'h-10 rounded-[11px]'} text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
        open
          ? 'bg-accent-soft border border-[var(--accent)] text-accent'
          : 'btn-secondary text-main'
      } ${className}`}
      title="切换全局记账与行程显示货币 / 调整汇率"
    >
      <Globe className="w-3.5 h-3.5 text-accent shrink-0" />
      <span className="tabular-nums">
        {CURRENCY_SYMBOLS[displayCurrency]} {displayCurrency}
      </span>
      <ChevronDown
        className={`w-3.5 h-3.5 text-dim transition-transform duration-200 shrink-0 ${
          open ? 'rotate-180 text-accent' : ''
        }`}
      />
    </button>
  );
}

export function CurrencySwitcherPanel({ onClose }: { onClose: () => void }) {
  const { displayCurrency, setDisplayCurrency, fxRates, updateFxRate, resetFxRates } = useApp();
  const [drafts, setDrafts] = useState<Partial<Record<CurrencyCode, string>>>({});

  return (
    <div className="glass-card rounded-[20px] overflow-hidden spring-enter">
      <div className="px-4 sm:px-5 py-3 border-b border-hairline bg-[var(--surface-subtle)]/55 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-main">
          <Globe className="w-4 h-4 text-accent" />
          <span>多货币系统 · 切换后全站与「行程」金额自动换算</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDrafts({});
              resetFxRates();
            }}
            className="text-[11px] text-sub hover:text-accent inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--hover-bg)] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> 恢复默认汇率
          </button>
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] text-dim hover:text-main px-2 py-1 cursor-pointer"
          >
            收起
          </button>
        </div>
      </div>

      {/* 8-Currency Table Grid Selector (2 cols on mobile & tablet, 4 cols on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-collapse">
        {CURRENCY_LIST.map((cur) => {
          const selected = displayCurrency === cur.code;
          const rateToCny = fxRates.rates[cur.code] ?? DEFAULT_RATES_TO_CNY[cur.code];
          const inputVal = drafts[cur.code] ?? String(rateToCny);
          return (
            <div
              key={cur.code}
              className={`min-w-0 p-3 sm:p-3.5 border-r border-b border-hairline transition ${
                selected ? 'bg-accent-soft/80' : 'hover:bg-[var(--hover-bg)]/70'
              }`}
            >
              <button
                type="button"
                onClick={() => setDisplayCurrency(cur.code)}
                className="w-full text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-[8px] flex items-center justify-center text-xs font-bold shrink-0 ${
                      selected ? 'bg-accent text-[var(--on-accent)]' : 'bg-subtle text-main'
                    }`}
                  >
                    {cur.symbol}
                  </span>
                  <div className="min-w-0">
                    <div className={`text-xs font-bold truncate ${selected ? 'text-accent' : 'text-main'}`}>
                      {cur.code} · {cur.name}
                    </div>
                    <div className="text-[10.5px] text-dim tabular-nums truncate">
                      {cur.code === 'CNY' ? '基准锚定 1.00' : `1 ${cur.code} ≈ ¥${rateToCny}`}
                    </div>
                  </div>
                </div>
                {selected && <Check className="w-4 h-4 text-accent shrink-0" />}
              </button>

              {cur.code !== 'CNY' && (
                <div className="mt-2 pt-2 border-t border-hairline flex items-center justify-between gap-1.5 min-w-0">
                  <span className="text-[10px] text-dim shrink-0">自定义(CNY)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={inputVal}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setDrafts((prev) => ({ ...prev, [cur.code]: raw }));
                      const v = Number.parseFloat(raw);
                      if (Number.isFinite(v) && v > 0) updateFxRate(cur.code, v);
                    }}
                    onBlur={() => {
                      setDrafts((prev) => {
                        const next = { ...prev };
                        delete next[cur.code];
                        return next;
                      });
                    }}
                    aria-label={`${cur.code} 兑人民币汇率`}
                    className="input-surface w-20 min-w-0 px-2 py-0.5 rounded-[7px] text-[11px] font-mono tabular-nums text-right"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
