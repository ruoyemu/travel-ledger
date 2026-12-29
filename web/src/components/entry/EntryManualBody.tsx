import { CalendarDays, Plus } from 'lucide-react';
import type { AccountItem, CategoryItem, TransactionType } from '../../../../shared/types';
import { DynamicIcon } from '../../utils/icons';

export function EntryManualBody({
  mType,
  isEditing,
  visibleCats,
  categoryId,
  setCategoryId,
  date,
  setDate,
  todayStr,
  yesterdayStr,
  beforeYesterdayStr,
  accounts,
  accountId,
  setAccountId,
  toAccountId,
  setToAccountId,
  note,
  setNote,
  isCrossCurrencyTransfer,
  targetCurrency,
  toAmount,
  setToAmount,
  saving,
  onSubmit,
}: {
  mType: TransactionType;
  isEditing: boolean;
  visibleCats: CategoryItem[];
  categoryId: string;
  setCategoryId: (id: string) => void;
  date: string;
  setDate: (val: string) => void;
  todayStr: string;
  yesterdayStr: string;
  beforeYesterdayStr: string;
  accounts: AccountItem[];
  accountId: string;
  setAccountId: (id: string) => void;
  toAccountId: string;
  setToAccountId: (id: string) => void;
  note: string;
  setNote: (val: string) => void;
  isCrossCurrencyTransfer: boolean;
  targetCurrency?: string;
  toAmount: string;
  setToAmount: (val: string) => void;
  saving: boolean;
  onSubmit: (keepOpen: boolean) => void;
}) {
  return (
    <div className="p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6 space-y-5">
      {mType !== 'transfer' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-main">选择分类</span>
            <span className="text-dim">{visibleCats.length} 个可用</span>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
            {visibleCats.map((cat) => {
              const active = categoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  className={`pressable p-2 rounded-[14px] border flex flex-col items-center gap-1.5 text-[11px] transition-all ${
                    active
                      ? 'border-[var(--accent)] bg-accent-soft text-main font-semibold scale-[1.03] shadow-sm'
                      : 'border-hairline bg-subtle text-sub hover:text-main'
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-[11px] flex items-center justify-center text-white shadow-sm"
                    style={{ background: cat.color }}
                  >
                    <DynamicIcon name={cat.icon} className="w-4 h-4" />
                  </span>
                  <span className="truncate max-w-full">{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-main">
          <CalendarDays className="w-3.5 h-3.5 text-dim" />
          <span>发生日期</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: '今天', val: todayStr },
            { label: '昨天', val: yesterdayStr },
            { label: '前天', val: beforeYesterdayStr },
          ].map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => setDate(q.val)}
              className={`px-3.5 h-10 rounded-[11px] font-medium transition ${
                date === q.val ? 'btn-accent' : 'btn-secondary text-main'
              }`}
            >
              {q.label}
            </button>
          ))}
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input-surface flex-1 min-w-[130px] px-3 h-10 rounded-[11px] text-xs sm:text-sm tabular-nums"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <label className="block font-semibold text-main mb-1.5">
            {mType === 'transfer' ? '转出账户' : '资金账户'}
          </label>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="input-surface w-full px-3 h-10 rounded-[11px] text-sm"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.currency})
              </option>
            ))}
          </select>
        </div>

        {mType === 'transfer' ? (
          <div>
            <label className="block font-semibold text-main mb-1.5">转入账户</label>
            <select
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
              className="input-surface w-full px-3 h-10 rounded-[11px] text-sm"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label className="block font-semibold text-main mb-1.5">
              备注 <span className="font-normal text-dim">选填</span>
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：和朋友吃晚饭"
              className="input-surface w-full px-3 h-10 rounded-[11px] text-sm"
            />
          </div>
        )}

        {mType === 'transfer' && (
          <div className="sm:col-span-2">
            <label className="block font-semibold text-main mb-1.5">备注</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：银行卡转入零钱"
              className="input-surface w-full px-3 h-10 rounded-[11px] text-sm"
            />
          </div>
        )}

        {isCrossCurrencyTransfer && (
          <div className="sm:col-span-2">
            <label className="block text-sub mb-1">
              跨币种实际到账 ({targetCurrency}，留空按缓存汇率折算)
            </label>
            <input
              type="number"
              step="0.01"
              value={toAmount}
              onChange={(e) => setToAmount(e.target.value)}
              placeholder={`目标账户 ${targetCurrency} 金额`}
              className="input-surface w-full px-3 h-10 rounded-[11px] text-sm tabular-nums"
            />
          </div>
        )}
      </div>

      <div className={`grid gap-2.5 pt-1 ${isEditing ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {!isEditing && (
          <button
            type="button"
            disabled={saving}
            onClick={() => onSubmit(true)}
            className="btn-secondary h-11 rounded-[12px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>保存并再记一笔</span>
          </button>
        )}
        <button
          type="button"
          disabled={saving}
          onClick={() => onSubmit(false)}
          className="btn-accent h-11 rounded-[12px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          {saving
            ? '保存中...'
            : isEditing
              ? '保存修改'
              : mType === 'income'
                ? '保存收入'
                : mType === 'transfer'
                  ? '保存转账'
                  : '保存支出'}
        </button>
      </div>
    </div>
  );
}
