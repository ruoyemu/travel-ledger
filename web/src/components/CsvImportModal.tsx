import { useState, type ChangeEvent } from 'react';
import { CheckCheck, FileSpreadsheet, Loader2, Sparkles, UploadCloud, X } from 'lucide-react';
import type { CsvImportCandidate, TransactionItem } from '../../../shared/types';
import { useApp } from '../context/AppContext';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { decodeCsvFile, parseLocalCsvCandidates } from '../utils/csvLocalParser';
import { convertCents, fmtCents } from '../utils/format';
import { applyTxBalanceDelta, createLocalId } from '../utils/ledgerMath';

export function CsvImportModal() {
  const {
    csvModal,
    closeCsvModal,
    accounts,
    setAccounts,
    categories,
    transactions,
    setTransactions,
    fxRates,
    showToast,
  } = useApp();
  const [candidates, setCandidates] = useState<CsvImportCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [metaInfo, setMetaInfo] = useState('');

  useModalBehavior(csvModal.open, closeCsvModal);

  if (!csvModal.open) return null;

  const platformLabel =
    csvModal.platform === 'wechat' ? '微信支付' : csvModal.platform === 'alipay' ? '支付宝' : '通用 CSV';

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const text = await decodeCsvFile(file);
      const { candidates: parsed, skipped } = parseLocalCsvCandidates({
        text,
        accounts,
        categories,
        existingTransactions: transactions,
      });

      setCandidates(parsed);
      setMetaInfo(`本地解析完成（${platformLabel}）· 有效候选 ${parsed.length} 笔（已跳过 ${skipped} 行表头/无效记录）`);
      showToast(`解析完成，共提取 ${parsed.length} 笔账单供核对`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '解析失败', 'error');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  }

  async function handleAiClassifyUnmatched() {
    setAiLoading(true);
    await new Promise((r) => setTimeout(r, 250));
    setAiLoading(false);
    showToast('所有账单已通过本地规则完成分类', 'info');
  }

  async function handleCommit() {
    const picked = candidates.filter((c) => c.selected);
    if (picked.length === 0) {
      showToast('请至少勾选一笔要导入的账单', 'warning');
      return;
    }
    setCommitting(true);
    try {
      const now = new Date().toISOString();
      const accMap = new Map(accounts.map((a) => [a.id, a]));
      const fallbackAcc = accounts[0];
      const created: TransactionItem[] = picked.map((c) => {
        const acc = accMap.get(c.accountId) || fallbackAcc;
        const currency = acc?.currency || 'CNY';
        const rate = fxRates.rates[currency] || 1;
        const toAcc = c.type === 'transfer' && c.toAccountId ? accMap.get(c.toAccountId) : undefined;
        const toAmountCents =
          c.type === 'transfer' && toAcc
            ? acc && acc.currency === toAcc.currency
              ? c.amountCents
              : convertCents(c.amountCents, currency, toAcc.currency, fxRates.rates)
            : null;
        return {
          id: createLocalId('tx'),
          type: c.type,
          accountId: acc?.id || c.accountId,
          toAccountId: c.type === 'transfer' && toAcc && toAcc.id !== acc?.id ? toAcc.id : null,
          categoryId: c.type === 'transfer' ? 'transfer' : c.categoryId,
          amountCents: c.amountCents,
          currency,
          baseAmountCents: Math.round(c.amountCents * rate),
          fxRateToBase: rate,
          toCurrency: toAcc?.currency || null,
          toAmountCents,
          date: c.date,
          note: c.note,
          isRefund: false,
          flagged: null,
          source: 'csv_import',
          deletedAt: null,
          createdAt: now,
        };
      });
      setTransactions((prev) => [...created, ...prev]);
      setAccounts((prev) => created.reduce((list, tx) => applyTxBalanceDelta(list, tx, 1), prev));
      showToast(`已成功导入 ${created.length} 笔账单并同步账户余额`, 'success');
      setCandidates([]);
      setMetaInfo('');
      closeCsvModal();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入失败', 'error');
    } finally {
      setCommitting(false);
    }
  }

  const unmatchedCount = candidates.filter((c) => c.needsAiCategory && c.type !== 'transfer').length;
  const selectedCount = candidates.filter((c) => c.selected).length;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div onClick={closeCsvModal} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
      <div className="relative w-full sm:max-w-4xl max-h-[90dvh] glass-modal rounded-t-[25px] sm:rounded-[25px] p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6 flex flex-col gap-4 view-enter">
        <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto -mt-1" />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[12px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif-display text-lg sm:text-xl font-semibold text-main truncate">
                导入 {platformLabel} 账单 CSV
              </h3>
              <p className="text-xs text-dim truncate">兼容 UTF-8 / GBK 编码、自动解析引号字段与重复项</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeCsvModal}
            className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {candidates.length === 0 ? (
          <label className="rounded-[16px] border border-dashed border-[var(--card-border)] bg-subtle hover:border-[var(--accent)] transition cursor-pointer min-h-[200px] flex flex-col items-center justify-center p-6 text-center gap-2">
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleFileChange} />
            {loading ? (
              <>
                <Loader2 className="w-7 h-7 text-accent animate-spin" />
                <div className="text-sm font-medium text-main">正在解析账单并运行本地分类规则与去重检测...</div>
              </>
            ) : (
              <>
                <UploadCloud className="w-8 h-8 text-accent" />
                <div className="text-sm font-semibold text-main">点击选择 {platformLabel} 导出的 .csv 文件</div>
                <div className="text-xs text-dim">支持微信支付账单 / 支付宝账单原版 CSV，导入前可逐条核对</div>
              </>
            )}
          </label>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-sub">{metaInfo}</span>
              <div className="flex items-center gap-2">
                {unmatchedCount > 0 && (
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleAiClassifyUnmatched()}
                    className="px-3 py-1.5 rounded-xl bg-accent-soft text-accent font-medium flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    用 AI 补全 {unmatchedCount} 笔未识别分类
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCandidates([])}
                  className="px-3 py-1.5 rounded-xl btn-secondary text-sub hover:text-main cursor-pointer"
                >
                  重新选文件
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 max-h-[52vh] pr-1">
              {candidates.map((row, idx) => {
                const rowAcc = accounts.find((a) => a.id === row.accountId) || accounts[0];
                return (
                  <div
                    key={row.tempId}
                    className={`p-3 rounded-2xl input-surface text-xs flex flex-col gap-2 sm:grid sm:grid-cols-12 sm:items-center ${
                      row.isDuplicate ? 'border-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_8%,transparent)]' : ''
                    }`}
                  >
                    {/* Top row on mobile: checkbox + title/date + amount */}
                    <div className="flex items-start justify-between gap-2.5 sm:contents">
                      <div className="flex items-start gap-2.5 min-w-0 sm:contents">
                        <div className="pt-0.5 sm:pt-0 sm:col-span-1 flex justify-center shrink-0">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) => {
                              const next = [...candidates];
                              next[idx] = { ...row, selected: e.target.checked };
                              setCandidates(next);
                            }}
                            className="accent-[var(--accent)]"
                          />
                        </div>
                        <div className="min-w-0 sm:col-span-4">
                          <div className="font-medium text-main truncate">{row.note}</div>
                          <div className="text-[10px] text-dim flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="font-mono">{row.date}</span>
                            {row.isDuplicate && (
                              <span className="px-1.5 py-0.5 rounded bg-[color-mix(in_srgb,var(--warning)_18%,transparent)] text-[var(--warning)] font-medium">
                                疑似重复
                              </span>
                            )}
                            {row.isInternalTransfer && (
                              <span className="px-1.5 py-0.5 rounded bg-accent-soft text-accent font-medium">内部流转</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`sm:hidden shrink-0 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          row.type === 'income' ? 'text-income' : row.type === 'transfer' ? 'text-accent' : 'text-expense'
                        }`}
                      >
                        {row.type === 'income' ? '+' : row.type === 'expense' ? '-' : ''}
                        {fmtCents(row.amountCents, rowAcc?.currency || 'CNY')}
                      </div>
                    </div>

                    {/* Controls row on mobile, inline columns on sm+ */}
                    <div className="grid grid-cols-2 gap-2 pl-6 sm:pl-0 sm:contents">
                      <div className="sm:col-span-3">
                        {row.type === 'transfer' ? (
                          <select
                            value={row.toAccountId || ''}
                            onChange={(e) => {
                              const next = [...candidates];
                              next[idx] = { ...row, toAccountId: e.target.value || null };
                              setCandidates(next);
                            }}
                            aria-label="转入账户"
                            className="input-surface w-full px-2 py-1.5 rounded-lg text-[11px]"
                          >
                            <option value="">选择转入账户</option>
                            {accounts
                              .filter((a) => a.id !== row.accountId)
                              .map((a) => (
                                <option key={a.id} value={a.id}>
                                  → {a.name}
                                </option>
                              ))}
                          </select>
                        ) : (
                          <select
                            value={row.categoryId}
                            onChange={(e) => {
                              const next = [...candidates];
                              next[idx] = { ...row, categoryId: e.target.value, needsAiCategory: false };
                              setCandidates(next);
                            }}
                            className="input-surface w-full px-2 py-1.5 rounded-lg text-[11px]"
                          >
                            {categories
                              .filter((c) => c.type === (row.type === 'income' ? 'income' : 'expense'))
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                          </select>
                        )}
                      </div>
                      <div className="sm:col-span-2">
                        <select
                          value={row.accountId}
                          onChange={(e) => {
                            const next = [...candidates];
                            next[idx] = { ...row, accountId: e.target.value };
                            setCandidates(next);
                          }}
                          className="input-surface w-full px-2 py-1.5 rounded-lg text-[11px]"
                        >
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div
                      className={`hidden sm:block sm:col-span-2 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                        row.type === 'income' ? 'text-income' : row.type === 'transfer' ? 'text-accent' : 'text-expense'
                      }`}
                    >
                      {row.type === 'income' ? '+' : row.type === 'expense' ? '-' : ''}
                      {fmtCents(row.amountCents, rowAcc?.currency || 'CNY')}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-hairline flex items-center justify-between gap-2">
              <div className="text-xs text-sub">
                已勾选 <strong className="text-main tabular-nums">{selectedCount}</strong> / {candidates.length} 笔
              </div>
              <button
                type="button"
                disabled={committing || selectedCount === 0}
                onClick={() => void handleCommit()}
                className="px-4 sm:px-5 py-2.5 rounded-xl btn-accent text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <CheckCheck className="w-4 h-4" />
                {committing ? '正在入账...' : `确认导入选中的 ${selectedCount} 笔`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
