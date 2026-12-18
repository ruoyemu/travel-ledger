import { useEffect, useState, type ChangeEvent, type Dispatch, type SetStateAction } from 'react';
import { Download, HardDrive, Lock, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  buildLedgerSnapshot,
  downloadClientBlob,
  encryptSnapshotPayload,
  exportLedgerCsv,
  exportLedgerJson,
  parseLedgerSnapshotText,
  validateSnapshotIntegrity,
} from '../../utils/ledgerBackup';
import { formatDateTimeSlash, SNAPSHOT_STORAGE_KEY, type OpsMeta } from './opsMeta';

export function BackupExportCard({
  ops,
  setOps,
}: {
  ops: OpsMeta;
  setOps: Dispatch<SetStateAction<OpsMeta>>;
}) {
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
    fxRates,
    hasDemoData,
    resetLocalData,
    clearToCleanLedger,
    showToast,
  } = useApp();

  const [backingUp, setBackingUp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [gdrivePanelOpen, setGdrivePanelOpen] = useState(false);
  const [gdriveLabelInput, setGdriveLabelInput] = useState(ops.gdriveLabel);
  const [gdrivePassphrase, setGdrivePassphrase] = useState('');
  const [encryptingGdrive, setEncryptingGdrive] = useState(false);

  function buildSnapshotObject() {
    return buildLedgerSnapshot({
      categories,
      accounts,
      transactions,
      plannedExpenses,
      subscriptions,
      loans,
      fxRates,
    });
  }

  useEffect(() => {
    try {
      if (!localStorage.getItem(SNAPSHOT_STORAGE_KEY)) {
        localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(buildSnapshotObject()));
      }
    } catch {
      // ignore quota errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleBackupNow() {
    setBackingUp(true);
    const nowIso = new Date().toISOString();
    try {
      const snapshot = buildSnapshotObject();
      const check = validateSnapshotIntegrity(snapshot);
      localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
      setOps((prev) => ({
        ...prev,
        localSnapshotOk: check.ok,
        localSnapshotAttemptAt: nowIso,
        localSnapshotSuccessAt: check.ok ? nowIso : prev.localSnapshotSuccessAt,
      }));
      showToast(
        check.ok ? `本地快照备份完成（${check.summary}）` : `快照已保存，但检测到异常：${check.issues[0]}`,
        check.ok ? 'success' : 'warning'
      );
    } catch {
      setOps((prev) => ({ ...prev, localSnapshotOk: false, localSnapshotAttemptAt: nowIso }));
      showToast('本地快照写入失败，请检查浏览器存储空间', 'error');
    } finally {
      window.setTimeout(() => setBackingUp(false), 260);
    }
  }

  function handleRunRestoreVerify() {
    setVerifying(true);
    const nowIso = new Date().toISOString();
    try {
      const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
      const target = raw ? JSON.parse(raw) : buildSnapshotObject();
      const check = validateSnapshotIntegrity(target);
      setOps((prev) => ({
        ...prev,
        verifyStatus: check.ok ? 'passed' : 'failed',
        verifyAttemptAt: nowIso,
        verifySuccessAt: check.ok ? nowIso : prev.verifySuccessAt,
        verifyDetail: check.ok ? check.summary : check.issues.join('；'),
      }));
      showToast(
        check.ok ? `恢复验证通过：外键与数据完整性正常（${check.summary}）` : `恢复验证发现异常：${check.issues.join('；')}`,
        check.ok ? 'success' : 'warning'
      );
    } catch {
      setOps((prev) => ({ ...prev, verifyStatus: 'failed', verifyAttemptAt: nowIso, verifyDetail: '快照 JSON 解析失败' }));
      showToast('恢复验证失败：快照文件受损', 'error');
    } finally {
      window.setTimeout(() => setVerifying(false), 260);
    }
  }

  async function handleExportEncryptedGdrive() {
    if (!gdrivePassphrase.trim() || gdrivePassphrase.trim().length < 4) {
      showToast('请至少输入 4 位加密口令后再导出加密备份', 'error');
      return;
    }
    setEncryptingGdrive(true);
    const nowIso = new Date().toISOString();
    try {
      const encrypted = await encryptSnapshotPayload(JSON.stringify(buildSnapshotObject()), gdrivePassphrase.trim());
      const stamp = nowIso.slice(0, 10).replace(/-/g, '');
      downloadClientBlob(JSON.stringify(encrypted, null, 2), `travel-ledger-gdrive-${stamp}.enc.json`, 'application/json;charset=utf-8');
      setOps((prev) => ({
        ...prev,
        gdriveConfigured: true,
        gdriveLabel: gdriveLabelInput.trim() || 'Google Drive 加密归档',
        gdriveAttemptAt: nowIso,
        gdriveSuccessAt: nowIso,
      }));
      setGdrivePassphrase('');
      setGdrivePanelOpen(false);
      showToast('已生成 AES-256 加密备份包，可直接上传至 Google Drive', 'success');
    } catch {
      setOps((prev) => ({ ...prev, gdriveAttemptAt: nowIso }));
      showToast('当前环境不支持 Web Crypto 加密，请改用完整 JSON 导出', 'error');
    } finally {
      setEncryptingGdrive(false);
    }
  }

  async function handleJsonRestore(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm('导入 JSON 快照将会替换您当前的全部账单、账户和行程数据，确定继续吗？')) {
      e.target.value = '';
      return;
    }
    setRestoring(true);
    try {
      const parsed = parseLedgerSnapshotText(await file.text());
      setAccounts(parsed.accounts);
      if (parsed.categories) setCategories(parsed.categories);
      setTransactions(parsed.transactions);
      if (parsed.plannedExpenses) setPlannedExpenses(parsed.plannedExpenses);
      if (parsed.subscriptions) setSubscriptions(parsed.subscriptions);
      if (parsed.loans) setLoans(parsed.loans);
      showToast(`已成功恢复 ${parsed.accounts.length} 个账户、${parsed.transactions.length} 笔账单`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '恢复快照失败', 'error');
    } finally {
      setRestoring(false);
      e.target.value = '';
    }
  }

  return (
    <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-5">
      <div>
        <h2 className="font-serif-display text-[20px] sm:text-[22px] font-semibold text-main leading-snug">备份与导出</h2>
        <p className="text-xs text-sub mt-1">
          正式数据库保存在本机存储。快照会同时检查账本完整性与关联外键关系，状态中不会暴露本机路径或凭据。
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-[14px] bg-subtle border border-hairline p-4 space-y-2">
          <div className="text-xs text-sub">本地快照</div>
          <div className={`text-[15px] font-bold ${ops.localSnapshotOk ? 'text-income' : 'text-expense'}`}>
            {ops.localSnapshotOk ? '正常' : '待备份'}
          </div>
          <div className="text-[11px] text-dim tabular-nums space-y-0.5 leading-relaxed">
            <div>最近尝试：{formatDateTimeSlash(ops.localSnapshotAttemptAt)}</div>
            <div>最近成功：{formatDateTimeSlash(ops.localSnapshotSuccessAt)}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setGdrivePanelOpen((v) => !v)}
          className="rounded-[14px] bg-subtle border border-hairline hover:border-[var(--accent)] p-4 space-y-2 text-left transition cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-sub">Google Drive 加密上传</span>
            <span className="text-[11px] font-medium text-accent">
              {gdrivePanelOpen ? '收起' : ops.gdriveConfigured ? '导出新包' : '配置'}
            </span>
          </div>
          <div className={`text-[15px] font-bold ${ops.gdriveConfigured ? 'text-income' : 'text-main'}`}>
            {ops.gdriveConfigured ? '已配置' : '未配置'}
          </div>
          <div className="text-[11px] text-dim tabular-nums space-y-0.5 leading-relaxed">
            <div>最近尝试：{formatDateTimeSlash(ops.gdriveAttemptAt)}</div>
            <div>最近成功：{formatDateTimeSlash(ops.gdriveSuccessAt)}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={handleRunRestoreVerify}
          disabled={verifying}
          className="rounded-[14px] bg-subtle border border-hairline hover:border-[var(--accent)] p-4 space-y-2 text-left transition cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-sub">恢复验证</span>
            <span className="text-[11px] font-medium text-accent">{verifying ? '校验中...' : '立即校验'}</span>
          </div>
          <div
            className={`text-[15px] font-bold ${
              ops.verifyStatus === 'passed' ? 'text-income' : ops.verifyStatus === 'failed' ? 'text-expense' : 'text-main'
            }`}
          >
            {ops.verifyStatus === 'passed' ? '验证通过' : ops.verifyStatus === 'failed' ? '发现异常' : '尚未执行'}
          </div>
          <div className="text-[11px] text-dim tabular-nums space-y-0.5 leading-relaxed">
            <div>最近尝试：{formatDateTimeSlash(ops.verifyAttemptAt)}</div>
            <div>最近成功：{formatDateTimeSlash(ops.verifySuccessAt)}</div>
          </div>
        </button>
      </div>

      {gdrivePanelOpen && (
        <div className="rounded-[14px] bg-subtle border border-[var(--accent)]/40 p-4 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-main">
            <Lock className="w-3.5 h-3.5 text-accent" />
            <span>Google Drive AES-256 端到端加密快照</span>
          </div>
          <p className="text-sub leading-relaxed">
            在本地浏览器使用 AES-256-GCM 对账本加密后导出 <code className="font-mono">.enc.json</code>，口令不会写入本地存储或状态日志。
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-sub mb-1">云端目录备注（可选）</label>
              <input
                type="text"
                value={gdriveLabelInput}
                onChange={(e) => setGdriveLabelInput(e.target.value)}
                placeholder="如：My Drive / TravelLedger"
                className="input-surface w-full px-3 h-9 rounded-[10px]"
              />
            </div>
            <div>
              <label className="block text-sub mb-1">本次加密口令（至少 4 位）</label>
              <input
                type="password"
                value={gdrivePassphrase}
                onChange={(e) => setGdrivePassphrase(e.target.value)}
                placeholder="输入加密口令"
                className="input-surface w-full px-3 h-9 rounded-[10px] font-mono"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportEncryptedGdrive()}
              disabled={encryptingGdrive}
              className="btn-accent px-4 h-9 rounded-[10px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{encryptingGdrive ? '加密生成中...' : '生成加密快照包'}</span>
            </button>
            <button
              type="button"
              onClick={() => setGdrivePanelOpen(false)}
              className="btn-secondary px-3.5 h-9 rounded-[10px] font-medium cursor-pointer"
            >
              取消
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleBackupNow}
            disabled={backingUp}
            className="btn-accent rounded-[12px] px-4.5 h-10 text-xs sm:text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <HardDrive className="w-4 h-4" />
            <span>{backingUp ? '备份中...' : '立即备份'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportLedgerJson(buildSnapshotObject());
              showToast('已导出完整 JSON 快照', 'success');
            }}
            className="btn-secondary rounded-[12px] px-4 h-10 text-xs sm:text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>导出完整 JSON</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportLedgerCsv(transactions);
              showToast('已导出账单 CSV', 'success');
            }}
            className="btn-secondary rounded-[12px] px-4 h-10 text-xs sm:text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>导出 CSV</span>
          </button>
          <label className="btn-secondary rounded-[12px] px-4 h-10 text-xs sm:text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{restoring ? '恢复中...' : '恢复 JSON'}</span>
            <input type="file" accept=".json,application/json" disabled={restoring} onChange={handleJsonRestore} className="hidden" />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  '确定清空全部账单、行程、订阅与借贷，并将账户重置为 ¥0 初始状态吗？\n（收支分类、汇率与外观设置会保留）'
                )
              ) {
                clearToCleanLedger();
              }
            }}
            className="text-xs font-semibold text-expense bg-expense-soft/70 hover:bg-expense-soft inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[10px] transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{hasDemoData ? '清空示例开始记账' : '清空全部数据'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.confirm('确定载入示例体验数据吗？当前本地账本记录将被替换。')) {
                resetLocalData();
              }
            }}
            className="text-xs font-medium text-dim hover:text-main inline-flex items-center gap-1.5 px-3 h-9 rounded-[10px] hover:bg-[var(--hover-bg)] transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>载入示例数据</span>
          </button>
        </div>
      </div>
    </div>
  );
}
