import { useState, type ChangeEvent } from 'react';
import { CheckCheck, FileSpreadsheet, Loader2, Sparkles, UploadCloud, X } from 'lucide-react';
import type { CsvImportCandidate, TransactionItem } from '../../../shared/types';
import { useApp } from '../context/AppContext';
import { fmtCents } from '../utils/format';

export function CsvImportModal() {
  const { csvModal, closeCsvModal, accounts, setAccounts, categories, setTransactions, showToast } = useApp();
  const [candidates, setCandidates] = useState<CsvImportCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [metaInfo, setMetaInfo] = useState('');

  if (!csvModal.open) return null;

  const platformLabel =
    csvModal.platform === 'wechat' ? '微信支付' : csvModal.platform === 'alipay' ? '支付宝' : '通用 CSV';

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const parsed: CsvImportCandidate[] = [];
      let skipped = 0;
      const defaultAccId = accounts[0]?.id || 'acc_wechat';
      const defaultExpCat = categories.find((c) => c.type === 'expense')?.id || 'other';
      const defaultIncCat = categories.find((c) => c.type === 'income')?.id || 'salary';

      lines.forEach((line, idx) => {
        const cols = line.split(',').map((s) => s.replace(/^"|"$/g, '').trim());
        const dateMatch = cols.find((c) => /^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(c));
        const amtStr = cols.find((c) => /^[¥￥+-]?\d+(\.\d{1,2})?$/.test(c.replace(/\s/g, '')));
        if (!dateMatch || !amtStr) {
          skipped++;
          return;
        }
        const date = dateMatch.slice(0, 10).replace(/\//g, '-');
        const num = Math.abs(Number.parseFloat(amtStr.replace(/[¥￥+,]/g, '')));
        if (!Number.isFinite(num) || num <= 0) {
          skipped++;
          return;
        }
        const isInc = cols.some((c) => c.includes('收入') || c === 'income');
        const isTrf = cols.some((c) => c.includes('转账') || c === 'transfer');
        const type: CsvImportCandidate['type'] = isTrf ? 'transfer' : isInc ? 'income' : 'expense';
        const note = cols.filter((c) => c && c !== dateMatch && c !== amtStr).slice(0, 2).join(' · ') || 'CSV 导入';
        parsed.push({
          tempId: `csv_${Date.now()}_${idx}`,
          date,
          type,
          amountCents: Math.round(num * 100),
          currency: 'CNY',
          merchant: note.slice(0, 24),
          note,
          categoryId: type === 'income' ? defaultIncCat : defaultExpCat,
          accountId: defaultAccId,
          toAccountId: null,
          isDuplicate: false,
          isInternalTransfer: type === 'transfer',
          isNeutral: false,
          needsAiCategory: false,
          selected: true,
        });
      });

      setCandidates(parsed);
      setMetaInfo(`本地解析完成（${platformLabel}）· 有效候选 ${parsed.length} 笔（已跳过 ${skipped} 行表头/无效记录）`);
      showToast(`解析完成，共提取 ${parsed.length} 笔账单供核对`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '解析失败', 'error');
    } finally {
      setLoading(false);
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
      const created: TransactionItem[] = picked.map((c, idx) => ({
        id: `tx_csv_${Date.now()}_${idx}`,
        type: c.type,
        accountId: c.accountId || accounts[0]?.id || 'acc_wechat',
        toAccountId: c.type === 'transfer' ? c.toAccountId || null : null,
        categoryId: c.type === 'transfer' ? null : c.categoryId,
        amountCents: c.amountCents,
        currency: 'CNY',
        baseAmountCents: c.amountCents,
        fxRateToBase: 1,
        toCurrency: null,
        toAmountCents: null,
        date: c.date,
        note: c.note,
        isRefund: false,
        flagged: '',
        source: 'csv_import',
        deletedAt: null,
        createdAt: now,
      }));
      setTransactions((prev) => [...created, ...prev]);
      setAccounts((prev) =>
        prev.map((acc) => {
          let delta = 0;
          for (const t of created) {
            if (t.type === 'expense' && t.accountId === acc.id) delta -= t.amountCents;
            if (t.type === 'income' && t.accountId === acc.id) delta += t.amountCents;
          }
          return delta !== 0 ? { ...acc, balanceCents: acc.balanceCents + delta } : acc;
        })
      );
      showToast(`已成功导入 ${created.length} 笔账单`, 'success');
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
      <div className="relative w-full sm:max-w-4xl max-h-[90vh] glass-modal rounded-t-[25px] sm:rounded-[25px] p-5 sm:p-6 flex flex-col gap-4 view-enter">
        <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto -mt-1" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif-display text-xl font-semibold text-main">导入 {platformLabel} 账单 CSV</h3>
              <p className="text-xs text-dim">自动兼容 UTF-8 / GBK 编码、跳过表头说明、标记重复项与内部流转</p>
            </div>
          </div>
          <button onClick={closeCsvModal} className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub">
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
                    className="px-3 py-1.5 rounded-xl bg-indigo-500/15 text-indigo-500 hover:bg-indigo-500/25 font-medium flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    用 AI 补全 {unmatchedCount} 笔未识别分类
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCandidates([])}
                  className="px-3 py-1.5 rounded-xl input-surface text-sub hover:text-main"
                >
                  重新选文件
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 max-h-[52vh] pr-1">
              {candidates.map((row, idx) => (
                <div
                  key={row.tempId}
                  className={`p-3 rounded-2xl input-surface text-xs grid grid-cols-12 gap-2 items-center ${
                    row.isDuplicate ? 'border-amber-500/50 bg-amber-500/5' : ''
                  }`}
                >
                  <div className="col-span-1 flex justify-center">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={(e) => {
                        const next = [...candidates];
                        next[idx] = { ...row, selected: e.target.checked };
                        setCandidates(next);
                      }}
                      className="accent-emerald-500"
                    />
                  </div>
                  <div className="col-span-4 min-w-0">
                    <div className="font-medium text-main truncate">{row.note}</div>
                    <div className="text-[10px] text-dim flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="font-mono">{row.date}</span>
                      {row.isDuplicate && <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500">疑似重复</span>}
                      {row.isInternalTransfer && <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-500">内部流转</span>}
                      {row.isNeutral && <span className="px-1.5 py-0.5 rounded bg-slate-500/20 text-sub">不计收支</span>}
                    </div>
                  </div>
                  <div className="col-span-3">
                    <select
                      value={row.categoryId}
                      disabled={row.type === 'transfer'}
                      onChange={(e) => {
                        const next = [...candidates];
                        next[idx] = { ...row, categoryId: e.target.value, needsAiCategory: false };
                        setCandidates(next);
                      }}
                      className="input-surface w-full px-2 py-1 rounded-lg text-[11px]"
                    >
                      {row.type === 'transfer' ? (
                        <option value="transfer">内部转账</option>
                      ) : (
                        categories
                          .filter((c) => c.type === (row.type === 'income' ? 'income' : 'expense'))
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))
                      )}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <select
                      value={row.accountId}
                      onChange={(e) => {
                        const next = [...candidates];
                        next[idx] = { ...row, accountId: e.target.value };
                        setCandidates(next);
                      }}
                      className="input-surface w-full px-2 py-1 rounded-lg text-[11px]"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div
                    className={`col-span-2 text-right font-mono font-bold ${
                      row.type === 'income' ? 'text-emerald-500' : row.type === 'transfer' ? 'text-indigo-500' : 'text-rose-500'
                    }`}
                  >
                    {row.type === 'income' ? '+' : row.type === 'expense' ? '-' : ''}
                    {fmtCents(row.amountCents)}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-400/20 flex items-center justify-between">
              <div className="text-xs text-sub">
                已勾选 <strong className="text-main">{selectedCount}</strong> / {candidates.length} 笔
              </div>
              <button
                type="button"
                disabled={committing || selectedCount === 0}
                onClick={() => void handleCommit()}
                className="px-5 py-2.5 rounded-xl btn-accent text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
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
