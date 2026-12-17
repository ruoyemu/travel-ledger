import { useState, type ChangeEvent } from 'react';
import {
  CalendarClock,
  CopyCheck,
  Download,
  FileSpreadsheet,
  FileUp,
  Flame,
  HardDriveDownload,
  ScanLine,
  ScanSearch,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export function DataCenterView() {
  const {
    accounts,
    setAccounts,
    categories,
    setCategories,
    transactions,
    setTransactions,
    plannedExpenses,
    setPlannedExpenses,
    subscriptions,
    setSubscriptions,
    loans,
    setLoans,
    healthAlerts,
    setCurrentView,
    openEntryModal,
    openCsvModal,
    showToast,
  } = useApp();

  const [restoring, setRestoring] = useState(false);

  function downloadClientBlob(content: string, filename: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportCsv() {
    const header = '日期,类型,币种,金额,折合CNY,备注';
    const rows = transactions.map((t) =>
      [t.date, t.type, t.currency, (t.amountCents / 100).toFixed(2), (t.baseAmountCents / 100).toFixed(2), `"${t.note.replace(/"/g, '""')}"`].join(',')
    );
    downloadClientBlob('\uFEFF' + [header, ...rows].join('\r\n'), 'moneybook-export.csv', 'text/csv;charset=utf-8');
    showToast('已导出账单 CSV', 'success');
  }

  function handleExportJson() {
    const snapshot = { version: 1, exportedAt: new Date().toISOString(), categories, accounts, transactions, plannedExpenses, subscriptions, loans };
    downloadClientBlob(JSON.stringify(snapshot, null, 2), 'moneybook-snapshot.json', 'application/json;charset=utf-8');
    showToast('已导出完整 JSON 快照', 'success');
  }

  function handleCsvClick(platform: 'wechat' | 'alipay') {
    openCsvModal(platform);
  }

  async function handleJsonRestore(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm('导入 JSON 快照将会替换您当前的全部账单、账户和计划数据，确定继续吗？')) {
      e.target.value = '';
      return;
    }
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
        throw new Error('快照文件格式不正确');
      }
      setAccounts(parsed.accounts);
      if (Array.isArray(parsed.categories)) setCategories(parsed.categories);
      setTransactions(parsed.transactions);
      if (Array.isArray(parsed.plannedExpenses)) setPlannedExpenses(parsed.plannedExpenses);
      if (Array.isArray(parsed.subscriptions)) setSubscriptions(parsed.subscriptions);
      if (Array.isArray(parsed.loans)) setLoans(parsed.loans);
      showToast(`已成功恢复 ${parsed.accounts.length} 个账户、${parsed.transactions.length} 笔账单`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '恢复快照失败', 'error');
    } finally {
      setRestoring(false);
      e.target.value = '';
    }
  }

  return (
    <section className="space-y-6 view-enter">
      {/* Page Heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif-display text-[30px] sm:text-[38px] font-semibold text-main leading-tight">
          账簿档案室
        </h1>

        <button
          type="button"
          onClick={() => openEntryModal('vision')}
          className="btn-accent px-4 h-10 rounded-[11px] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
        >
          <ScanLine className="w-4 h-4" /> AI 识图导入
        </button>
      </div>

      {/* 3-Column Personal Ledger Overview Strip */}
      <div className="glass-card rounded-[18px] overflow-hidden grid grid-cols-3 divide-x divide-hairline">
        <div className="px-4 py-4 sm:px-6 sm:py-5">
          <div className="text-[11px] sm:text-xs font-medium text-sub">有效账单</div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-main mt-1">{transactions.length}</div>
        </div>
        <div className="px-4 py-4 sm:px-6 sm:py-5">
          <div className="text-[11px] sm:text-xs font-medium text-sub">资金账户</div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-main mt-1">{accounts.length}</div>
        </div>
        <div className="px-4 py-4 sm:px-6 sm:py-5 bg-accent-soft/60">
          <div className="text-[11px] sm:text-xs font-medium text-sub">计划与订阅</div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-accent mt-1">
            {plannedExpenses.length + subscriptions.length}
          </div>
        </div>
      </div>

      {/* Smart Ledger Health Check */}
      <div className="glass-card rounded-[18px] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif-display text-xl font-semibold text-main">智能账本体检</h2>
          <button
            type="button"
            onClick={() => {
              showToast(`全账本体检完成，当前共发现 ${healthAlerts.length} 项关注点`, 'success');
            }}
            className="btn-secondary px-3.5 h-9 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <ScanSearch className="w-3.5 h-3.5" /> 重新体检
          </button>
        </div>

        {healthAlerts.length === 0 ? (
          <div className="p-6 rounded-[14px] bg-subtle border border-hairline text-center text-xs text-income font-medium">
            数据健康度 100 分，暂未检测到重复记账、异常大额支出或临期订阅风险。
          </div>
        ) : (
          <div className="divide-y divide-hairline border border-hairline rounded-[14px] overflow-hidden">
            {healthAlerts.map((a) => (
              <div
                key={a.id}
                onClick={() => setCurrentView(a.targetView)}
                className="cursor-pointer px-4 py-3.5 hover:bg-[var(--hover-bg)] flex items-start gap-3 transition"
              >
                <span className="w-8 h-8 rounded-[10px] bg-accent-soft text-accent flex items-center justify-center shrink-0 mt-0.5">
                  {a.kind === 'duplicate' ? (
                    <CopyCheck className="w-4 h-4" />
                  ) : a.kind === 'large_expense' ? (
                    <Flame className="w-4 h-4 text-expense" />
                  ) : (
                    <CalendarClock className="w-4 h-4" />
                  )}
                </span>
                <div className="text-xs leading-relaxed min-w-0">
                  <div className="font-semibold text-main">{a.title}</div>
                  <div className="text-sub mt-0.5">{a.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Import & Backup Actions */}
      <div className="glass-card rounded-[18px] p-5 sm:p-6 space-y-4">
        <h2 className="font-serif-display text-xl font-semibold text-main">导入与备份</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <button
            type="button"
            onClick={() => handleCsvClick('wechat')}
            className="p-4 rounded-[14px] bg-subtle border border-hairline hover:border-[var(--accent)] text-left transition"
          >
            <span className="w-9 h-9 rounded-[10px] bg-income-soft text-income flex items-center justify-center mb-3">
              <FileSpreadsheet className="w-4 h-4" />
            </span>
            <div className="font-semibold text-main">导入微信账单 CSV</div>
            <div className="text-dim mt-1 leading-relaxed">两步核对 + 本地规则 + 可选 AI 分类</div>
          </button>

          <button
            type="button"
            onClick={() => handleCsvClick('alipay')}
            className="p-4 rounded-[14px] bg-subtle border border-hairline hover:border-[var(--accent)] text-left transition"
          >
            <span className="w-9 h-9 rounded-[10px] bg-accent-soft text-accent flex items-center justify-center mb-3">
              <FileUp className="w-4 h-4" />
            </span>
            <div className="font-semibold text-main">导入支付宝账单 CSV</div>
            <div className="text-dim mt-1 leading-relaxed">兼容 GBK，自动标出内部转账与重复项</div>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="p-4 rounded-[14px] bg-subtle border border-hairline hover:border-[var(--accent)] text-left transition"
          >
            <span className="w-9 h-9 rounded-[10px] bg-accent-soft text-accent flex items-center justify-center mb-3">
              <Download className="w-4 h-4" />
            </span>
            <div className="font-semibold text-main">导出全部账单 CSV</div>
            <div className="text-dim mt-1 leading-relaxed">标准 UTF-8 表格，含原币种与汇率快照</div>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="p-4 rounded-[14px] bg-subtle border border-hairline hover:border-[var(--accent)] text-left transition"
          >
            <span className="w-9 h-9 rounded-[10px] bg-accent-soft text-accent flex items-center justify-center mb-3">
              <HardDriveDownload className="w-4 h-4" />
            </span>
            <div className="font-semibold text-main">导出完整 JSON 快照</div>
            <div className="text-dim mt-1 leading-relaxed">含分类、账户、账单、订阅、计划与借贷</div>
          </button>
        </div>

        <div className="pt-4 border-t border-hairline flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-sub">
            从之前导出的旅费账簿 JSON 快照恢复个人全部账本数据：
          </div>
          <label className="inline-flex items-center gap-2 px-4 h-10 rounded-[11px] btn-secondary text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>{restoring ? '正在恢复...' : '选择 JSON 快照恢复'}</span>
            <input type="file" accept=".json,application/json" disabled={restoring} onChange={handleJsonRestore} className="hidden" />
          </label>
        </div>
      </div>
    </section>
  );
}
