import { useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import type { AccountItem, CategoryItem } from '../../../../shared/types';
import { DynamicIcon } from '../../utils/icons';

export function TxFilterToolbar({
  search,
  onSearchChange,
  catFilter,
  onCatFilterChange,
  accFilter,
  onAccFilterChange,
  categories,
  accounts,
  catMap,
  accMap,
  filteredCount,
  scopedCount,
  hasActiveFilter,
  onResetFilters,
}: {
  search: string;
  onSearchChange: (val: string) => void;
  catFilter: string;
  onCatFilterChange: (id: string) => void;
  accFilter: string;
  onAccFilterChange: (id: string) => void;
  categories: CategoryItem[];
  accounts: AccountItem[];
  catMap: Map<string, CategoryItem>;
  accMap: Map<string, AccountItem>;
  filteredCount: number;
  scopedCount: number;
  hasActiveFilter: boolean;
  onResetFilters: () => void;
}) {
  const [openPicker, setOpenPicker] = useState<'category' | 'account' | null>(null);

  return (
    <>
      <div className="space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="搜索备注、分类、账户或金额"
              className="input-surface w-full pl-10 pr-4 h-10 rounded-[11px] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 lg:flex lg:items-center gap-2.5 shrink-0">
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

        {openPicker === 'category' && (
          <div className="rounded-[14px] border border-hairline bg-[rgba(var(--card-rgb),0.92)] overflow-hidden spring-enter">
            <div className="px-3.5 py-2 border-b border-hairline bg-[var(--surface-subtle)]/60 flex items-center justify-between text-[11px] text-sub">
              <span className="font-semibold">选择分类</span>
              <button type="button" onClick={() => setOpenPicker(null)} className="text-dim hover:text-main">
                收起
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 border-collapse">
              <button
                type="button"
                onClick={() => {
                  onCatFilterChange('all');
                  setOpenPicker(null);
                }}
                className={`px-3 py-2.5 border-r border-b border-hairline text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  catFilter === 'all' ? 'bg-accent-soft text-accent font-semibold' : 'hover:bg-[var(--hover-bg)] text-main'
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
                      onCatFilterChange(c.id);
                      setOpenPicker(null);
                    }}
                    className={`px-3 py-2.5 border-r border-b border-hairline text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                      selected ? 'bg-accent-soft text-accent font-semibold' : 'hover:bg-[var(--hover-bg)] text-main'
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

        {openPicker === 'account' && (
          <div className="rounded-[14px] border border-hairline bg-[rgba(var(--card-rgb),0.92)] overflow-hidden spring-enter">
            <div className="px-3.5 py-2 border-b border-hairline bg-[var(--surface-subtle)]/60 flex items-center justify-between text-[11px] text-sub">
              <span className="font-semibold">选择账户</span>
              <button type="button" onClick={() => setOpenPicker(null)} className="text-dim hover:text-main">
                收起
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 border-collapse">
              <button
                type="button"
                onClick={() => {
                  onAccFilterChange('all');
                  setOpenPicker(null);
                }}
                className={`px-3 py-2.5 border-r border-b border-hairline text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  accFilter === 'all' ? 'bg-accent-soft text-accent font-semibold' : 'hover:bg-[var(--hover-bg)] text-main'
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
                      onAccFilterChange(a.id);
                      setOpenPicker(null);
                    }}
                    className={`px-3 py-2.5 border-r border-b border-hairline text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                      selected ? 'bg-accent-soft text-accent font-semibold' : 'hover:bg-[var(--hover-bg)] text-main'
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
          已显示 <strong className="text-main">{filteredCount}</strong> / {scopedCount} 笔
        </span>
        {hasActiveFilter && (
          <button type="button" onClick={onResetFilters} className="text-accent hover:underline font-medium">
            重置筛选
          </button>
        )}
      </div>
    </>
  );
}
