import { useState, type ChangeEvent } from 'react';
import { CheckCheck, ListChecks, Loader2, Sparkles, UploadCloud, Wand2 } from 'lucide-react';
import type { AccountItem, CategoryItem, TransactionType } from '../../../../shared/types';
import { fmtCents } from '../../utils/format';

export interface VisionCandidate {
  tempId: string;
  type: TransactionType;
  date: string;
  amountCents: number;
  accountId: string;
  categoryId: string;
  note: string;
  isDuplicate: boolean;
  selected: boolean;
}

export interface ChatCandidate {
  tempId: string;
  type: TransactionType;
  date: string;
  amountCents: number;
  accountId: string;
  categoryId: string;
  note: string;
}

export function EntryVisionTab({
  previewImg,
  scanning,
  visionItems,
  setVisionItems,
  categories,
  saving,
  onUpload,
  onCommit,
}: {
  previewImg: string | null;
  scanning: boolean;
  visionItems: VisionCandidate[];
  setVisionItems: (items: VisionCandidate[]) => void;
  categories: CategoryItem[];
  saving: boolean;
  onUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onCommit: () => void;
}) {
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const selectedVision = visionItems.filter((i) => i.selected);
  const selectedVisionSum = selectedVision.reduce((s, i) => s + i.amountCents, 0);

  return (
    <div className="p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-5 space-y-3">
          <label className="relative rounded-[16px] border border-dashed border-[var(--card-border)] bg-subtle hover:border-[var(--accent)] transition cursor-pointer min-h-[220px] flex flex-col items-center justify-center p-4 text-center overflow-hidden">
            <input type="file" accept="image/*" className="hidden" onChange={onUpload} />
            {!previewImg ? (
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-[12px] bg-accent-soft text-accent flex items-center justify-center mx-auto">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <div className="text-sm font-semibold text-main">上传小票或账单截图</div>
                <p className="text-[11px] text-dim leading-relaxed">
                  阅后即焚：图片仅在内存中转发给您配置的 BYOK 模型，绝不落盘
                </p>
              </div>
            ) : (
              <img src={previewImg} alt="账单预览" className="max-h-60 rounded-[12px] object-contain" />
            )}

            {scanning && (
              <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center">
                <div className="scan-laser" />
                <div className="px-3 py-1.5 rounded-full bg-black/80 text-white text-xs font-medium flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  AI 正在识别...
                </div>
              </div>
            )}
          </label>
        </div>

        <div className="md:col-span-7 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-main flex items-center gap-1.5">
              <ListChecks className="w-4 h-4 text-accent" />
              识别结果（可逐条修改/勾选）
            </span>
            <span className="text-[11px] text-dim">
              {visionItems.length > 0 ? `共识别 ${visionItems.length} 笔` : '等待上传'}
            </span>
          </div>

          <div className="flex-1 min-h-[220px] max-h-[340px] overflow-y-auto space-y-2 pr-1">
            {visionItems.length === 0 ? (
              <div className="h-full min-h-[220px] rounded-[14px] bg-subtle border border-hairline flex flex-col items-center justify-center text-center p-6 text-dim text-xs">
                <Sparkles className="w-6 h-6 mb-2 opacity-50" />
                <div>上传小票/截图后，AI 自动提取日期、金额、商户与分类</div>
              </div>
            ) : (
              visionItems.map((item, idx) => (
                <div
                  key={item.tempId}
                  className={`p-3 rounded-[13px] border space-y-2 text-xs ${
                    item.isDuplicate ? 'border-[var(--accent)] bg-accent-soft/50' : 'border-hairline bg-subtle'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={(e) => {
                          const next = [...visionItems];
                          next[idx] = { ...item, selected: e.target.checked };
                          setVisionItems(next);
                        }}
                        className="accent-[var(--accent)]"
                      />
                      <input
                        type="text"
                        value={item.note}
                        onChange={(e) => {
                          const next = [...visionItems];
                          next[idx] = { ...item, note: e.target.value };
                          setVisionItems(next);
                        }}
                        className="bg-transparent font-medium text-main focus:outline-none truncate"
                      />
                    </label>
                    {item.isDuplicate && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent-soft text-accent shrink-0">
                        疑似重复
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="date"
                      value={item.date}
                      onChange={(e) => {
                        const next = [...visionItems];
                        next[idx] = { ...item, date: e.target.value };
                        setVisionItems(next);
                      }}
                      className="input-surface px-2 py-1 rounded-[8px] text-[11px]"
                    />
                    <select
                      value={item.categoryId}
                      onChange={(e) => {
                        const next = [...visionItems];
                        next[idx] = { ...item, categoryId: e.target.value };
                        setVisionItems(next);
                      }}
                      className="input-surface px-2 py-1 rounded-[8px] text-[11px]"
                    >
                      {categories
                        .filter((c) => c.type === (item.type === 'income' ? 'income' : 'expense'))
                        .map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                    </select>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={amountDrafts[item.tempId] ?? (item.amountCents / 100).toFixed(2)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setAmountDrafts((prev) => ({ ...prev, [item.tempId]: raw }));
                        const v = Number.parseFloat(raw);
                        if (Number.isFinite(v) && v >= 0) {
                          const next = [...visionItems];
                          next[idx] = { ...item, amountCents: Math.round(v * 100) };
                          setVisionItems(next);
                        }
                      }}
                      onBlur={() => {
                        setAmountDrafts((prev) => {
                          const next = { ...prev };
                          delete next[item.tempId];
                          return next;
                        });
                      }}
                      className="input-surface px-2 py-1 rounded-[8px] text-[11px] tabular-nums text-right text-expense font-semibold"
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          {visionItems.length > 0 && (
            <div className="mt-3 pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-sub">
                已选 <strong className="text-main">{selectedVision.length}</strong> 笔 · 合计{' '}
                <strong className="text-expense tabular-nums">{fmtCents(selectedVisionSum)}</strong>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={onCommit}
                className="btn-accent px-4 h-10 rounded-[11px] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
              >
                <CheckCheck className="w-4 h-4" />
                一键全部入账
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function EntryChatTab({
  chatText,
  setChatText,
  chatLoading,
  chatItems,
  accounts,
  saving,
  onParse,
  onCommit,
}: {
  chatText: string;
  setChatText: (val: string) => void;
  chatLoading: boolean;
  chatItems: ChatCandidate[];
  accounts: AccountItem[];
  saving: boolean;
  onParse: () => void;
  onCommit: () => void;
}) {
  return (
    <div className="p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6 space-y-4">
      <div className="space-y-2">
        <label className="text-xs font-semibold text-main">用自然语言描述一笔或多笔消费，AI 自动拆分解析：</label>
        <textarea
          rows={3}
          value={chatText}
          onChange={(e) => setChatText(e.target.value)}
          placeholder="例如：今天中午麦当劳42.5用支付宝，下午星巴克拿铁38微信支付"
          className="input-surface w-full p-3.5 rounded-[14px] text-sm resize-none"
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setChatText('今天中午麦当劳42.5用支付宝，下午星巴克拿铁38微信支付')}
            className="btn-secondary text-[11px] px-2.5 py-1 rounded-[8px]"
          >
            填入示例 1（两笔餐饮）
          </button>
          <button
            type="button"
            onClick={() => setChatText('收到副业设计费收入2800转入储蓄卡')}
            className="btn-secondary text-[11px] px-2.5 py-1 rounded-[8px]"
          >
            填入示例 2（收入记录）
          </button>
        </div>
      </div>

      <button
        type="button"
        disabled={chatLoading}
        onClick={onParse}
        className="w-full h-11 rounded-[12px] btn-accent text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
      >
        {chatLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
        {chatLoading ? 'AI 解析中...' : '智能解析账单'}
      </button>

      {chatItems.length > 0 && (
        <div className="space-y-2.5 pt-3 border-t border-hairline">
          <div className="divide-y divide-hairline border border-hairline rounded-[14px] overflow-hidden">
            {chatItems.map((it) => (
              <div key={it.tempId} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-main">{it.note || 'AI 解析账单'}</div>
                  <div className="text-dim text-[11px] mt-0.5 tabular-nums">
                    {it.date} · {accounts.find((a) => a.id === it.accountId)?.name || '默认账户'}
                  </div>
                </div>
                <div className={`font-bold tabular-nums ${it.type === 'income' ? 'text-income' : 'text-expense'}`}>
                  {it.type === 'income' ? '+' : '-'}
                  {fmtCents(it.amountCents)}
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onCommit}
            className="w-full h-11 rounded-[12px] btn-accent text-xs sm:text-sm font-semibold"
          >
            确认保存这 {chatItems.length} 笔账单
          </button>
        </div>
      )}
    </div>
  );
}
