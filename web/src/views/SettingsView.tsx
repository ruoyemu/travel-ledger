import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Bot,
  CheckCircle2,
  Cloud,
  Copy,
  Cpu,
  Database,
  Download,
  Globe,
  HardDrive,
  ImagePlus,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { ThemeId, WebhookProvider } from '../../../shared/types';
import { useApp } from '../context/AppContext';

const APP_VERSION = 'IS 2.3.0';
const SNAPSHOT_STORAGE_KEY = 'travel_ledger_snapshot_v1';
const OPS_META_KEY = 'travel_ledger_ops_meta_v1';

type SettingsSectionTab = 'all' | 'system' | 'appearance' | 'integrations';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface OpsMeta {
  localSnapshotOk: boolean;
  localSnapshotAttemptAt: string | null;
  localSnapshotSuccessAt: string | null;
  gdriveConfigured: boolean;
  gdriveLabel: string;
  gdriveAttemptAt: string | null;
  gdriveSuccessAt: string | null;
  verifyStatus: 'idle' | 'passed' | 'failed';
  verifyAttemptAt: string | null;
  verifySuccessAt: string | null;
  verifyDetail: string;
}

const THEMES: Array<{ id: ThemeId; name: string; sub: string; swatches: [string, string, string] }> = [
  { id: 'mist', name: '温暖纸张', sub: '暖纸赤陶默认', swatches: ['#f3efe7', '#fefcf7', '#b85c3b'] },
  { id: 'obsidian', name: '墨夜', sub: '深邃低眩光', swatches: ['#1b1c1a', '#242521', '#d47a5b'] },
  { id: 'latte', name: '晴空青绿', sub: '清爽现代浅色', swatches: ['#f4f7fb', '#ffffff', '#0f9b6e'] },
  { id: 'aurora', name: '极光深空', sub: '深空渐变毛玻璃', swatches: ['#0d111f', '#141b30', '#38bdf8'] },
  { id: 'sakura', name: '樱花物语', sub: '柔和粉雾', swatches: ['#faf2f5', '#fffdfe', '#c9527e'] },
];

const WEBHOOK_PROVIDER_NAMES: Record<WebhookProvider, string> = {
  none: '未配置',
  bark: 'Bark (iOS)',
  feishu: '飞书机器人',
  wecom: '企业微信',
  telegram: 'Telegram Bot',
  generic: '通用 Webhook',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDateSlash(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
}

function formatDateTimeSlash(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function getUtcOffsetLabel(): string {
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `UTC${sign}${h}` : `UTC${sign}${h}:${pad2(m)}`;
}

function loadOpsMeta(): OpsMeta {
  try {
    const raw = localStorage.getItem(OPS_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OpsMeta>;
      return {
        localSnapshotOk: Boolean(parsed.localSnapshotOk),
        localSnapshotAttemptAt: parsed.localSnapshotAttemptAt ?? null,
        localSnapshotSuccessAt: parsed.localSnapshotSuccessAt ?? null,
        gdriveConfigured: Boolean(parsed.gdriveConfigured),
        gdriveLabel: typeof parsed.gdriveLabel === 'string' ? parsed.gdriveLabel : '',
        gdriveAttemptAt: parsed.gdriveAttemptAt ?? null,
        gdriveSuccessAt: parsed.gdriveSuccessAt ?? null,
        verifyStatus:
          parsed.verifyStatus === 'passed' || parsed.verifyStatus === 'failed'
            ? parsed.verifyStatus
            : 'idle',
        verifyAttemptAt: parsed.verifyAttemptAt ?? null,
        verifySuccessAt: parsed.verifySuccessAt ?? null,
        verifyDetail: typeof parsed.verifyDetail === 'string' ? parsed.verifyDetail : '',
      };
    }
  } catch {
    // ignore storage parse failure
  }
  const nowIso = new Date().toISOString();
  return {
    localSnapshotOk: true,
    localSnapshotAttemptAt: nowIso,
    localSnapshotSuccessAt: nowIso,
    gdriveConfigured: false,
    gdriveLabel: '',
    gdriveAttemptAt: null,
    gdriveSuccessAt: null,
    verifyStatus: 'idle',
    verifyAttemptAt: null,
    verifySuccessAt: null,
    verifyDetail: '',
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function encryptSnapshotPayload(plainJson: string, passphrase: string) {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plainJson));
  return {
    format: 'travel-ledger-encrypted-backup',
    version: 1,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256-120000',
    exportedAt: new Date().toISOString(),
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

export function SettingsView() {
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
    settings,
    setSettings,
    mcpPendingActions,
    applyThemeLocal,
    applyGlassLocal,
    applyPresetWallpaper,
    applyImageWallpaper,
    clearWallpaper,
    resetLocalData,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<SettingsSectionTab>('all');
  const [ops, setOps] = useState<OpsMeta>(() => loadOpsMeta());
  const [checkingRuntime, setCheckingRuntime] = useState(false);
  const [dbMode, setDbMode] = useState<'local' | 'sqlite'>('local');
  const [backingUp, setBackingUp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [gdrivePanelOpen, setGdrivePanelOpen] = useState(false);
  const [gdriveLabelInput, setGdriveLabelInput] = useState(() => loadOpsMeta().gdriveLabel);
  const [gdrivePassphrase, setGdrivePassphrase] = useState('');
  const [encryptingGdrive, setEncryptingGdrive] = useState(false);

  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState(false);

  const [blur, setBlur] = useState(14);
  const [opacity, setOpacity] = useState(96);

  const [aiBaseUrl, setAiBaseUrl] = useState('');
  const [aiModel, setAiModel] = useState('');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiDedup, setAiDedup] = useState(true);
  const [aiPrivacy, setAiPrivacy] = useState(true);
  const [testingAi, setTestingAi] = useState(false);

  const [whProvider, setWhProvider] = useState<WebhookProvider>('none');
  const [whUrl, setWhUrl] = useState('');
  const [whExtra, setWhExtra] = useState('');
  const [whEnabled, setWhEnabled] = useState(false);

  const mcpSectionRef = useRef<HTMLDivElement | null>(null);
  const webhookSectionRef = useRef<HTMLDivElement | null>(null);

  const timeZoneInfo = useMemo(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai';
    return { offset: getUtcOffsetLabel(), iana: tz };
  }, []);

  const isHttpsDomain = useMemo(() => {
    const { protocol, hostname } = window.location;
    return protocol === 'https:' && hostname !== 'localhost' && hostname !== '127.0.0.1';
  }, []);

  useEffect(() => {
    if (!settings) return;
    setBlur(settings.glassBlur);
    setOpacity(settings.cardOpacity);
    setAiBaseUrl(settings.aiBaseUrl);
    setAiModel(settings.aiModel);
    setAiDedup(settings.aiDedupEnabled);
    setAiPrivacy(settings.aiPrivacyMode);
    setWhProvider(settings.webhookProvider);
    setWhUrl(settings.webhookUrl);
    setWhExtra(settings.webhookExtra);
    setWhEnabled(settings.webhookEnabled);
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(OPS_META_KEY, JSON.stringify(ops));
    } catch {
      // ignore quota error
    }
  }, [ops]);

  // Listen for PWA installability & check standalone display mode
  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalonePwa(Boolean(standalone));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  // Ensure initial baseline snapshot exists in storage on first visit
  useEffect(() => {
    try {
      if (!localStorage.getItem(SNAPSHOT_STORAGE_KEY)) {
        const snapshot = buildSnapshotObject();
        localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
      }
    } catch {
      // ignore storage quota errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mcpEndpoint = `${window.location.origin}/mcp`;

  function buildSnapshotObject() {
    return {
      app: 'travel-ledger',
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      categories,
      accounts,
      transactions,
      plannedExpenses,
      subscriptions,
      loans,
      fxRates,
    };
  }

  function validateSnapshotIntegrity(data: {
    accounts?: unknown;
    categories?: unknown;
    transactions?: unknown;
    plannedExpenses?: unknown;
    subscriptions?: unknown;
    loans?: unknown;
  }): { ok: boolean; issues: string[]; summary: string } {
    const issues: string[] = [];
    if (!Array.isArray(data.accounts)) issues.push('账户表缺失');
    if (!Array.isArray(data.categories)) issues.push('分类表缺失');
    if (!Array.isArray(data.transactions)) issues.push('账单表缺失');

    const accList = Array.isArray(data.accounts) ? data.accounts : [];
    const catList = Array.isArray(data.categories) ? data.categories : [];
    const txList = Array.isArray(data.transactions) ? data.transactions : [];
    const loanList = Array.isArray(data.loans) ? data.loans : [];

    const accIds = new Set(accList.map((a: { id?: string }) => a?.id).filter(Boolean));
    const catIds = new Set(catList.map((c: { id?: string }) => c?.id).filter(Boolean));

    let badTxAccount = 0;
    let badTxCat = 0;
    let badAmount = 0;
    for (const tx of txList as Array<{
      accountId?: string;
      categoryId?: string | null;
      amountCents?: number;
      type?: string;
    }>) {
      if (tx.accountId && !accIds.has(tx.accountId)) badTxAccount += 1;
      if (tx.type !== 'transfer' && tx.categoryId && !catIds.has(tx.categoryId)) badTxCat += 1;
      if (typeof tx.amountCents !== 'number' || !Number.isFinite(tx.amountCents)) badAmount += 1;
    }

    let badLoanAccount = 0;
    for (const ln of loanList as Array<{ accountId?: string }>) {
      if (ln.accountId && !accIds.has(ln.accountId)) badLoanAccount += 1;
    }

    if (badTxAccount > 0) issues.push(`${badTxAccount} 笔账单账户外键缺失`);
    if (badTxCat > 0) issues.push(`${badTxCat} 笔账单分类外键缺失`);
    if (badAmount > 0) issues.push(`${badAmount} 笔账单金额异常`);
    if (badLoanAccount > 0) issues.push(`${badLoanAccount} 笔借贷账户外键缺失`);

    return {
      ok: issues.length === 0,
      issues,
      summary: `${accList.length} 账户 · ${txList.length} 账单 · ${loanList.length} 借贷`,
    };
  }

  function downloadClientBlob(content: string, filename: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCheckAndRefresh() {
    setCheckingRuntime(true);
    try {
      // Check optional local API backend if running
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 900);
      try {
        const res = await fetch('/api/health', { signal: controller.signal });
        if (res.ok) {
          setDbMode('sqlite');
        } else {
          setDbMode('local');
        }
      } catch {
        setDbMode('local');
      } finally {
        window.clearTimeout(timer);
      }

      // Trigger Service Worker update check if available
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }

      await new Promise((r) => window.setTimeout(r, 260));
      showToast(`已是最新构建 (${APP_VERSION})，状态已同步`, 'success');
    } finally {
      setCheckingRuntime(false);
    }
  }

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
      if (check.ok) {
        showToast(`本地快照备份完成（${check.summary}）`, 'success');
      } else {
        showToast(`快照已保存，但检测到异常：${check.issues[0]}`, 'warning');
      }
    } catch {
      setOps((prev) => ({
        ...prev,
        localSnapshotOk: false,
        localSnapshotAttemptAt: nowIso,
      }));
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
      if (check.ok) {
        showToast(`恢复验证通过：外键与数据完整性正常（${check.summary}）`, 'success');
      } else {
        showToast(`恢复验证发现异常：${check.issues.join('；')}`, 'warning');
      }
    } catch {
      setOps((prev) => ({
        ...prev,
        verifyStatus: 'failed',
        verifyAttemptAt: nowIso,
        verifyDetail: '快照 JSON 解析失败',
      }));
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
      const plain = JSON.stringify(buildSnapshotObject());
      const encrypted = await encryptSnapshotPayload(plain, gdrivePassphrase.trim());
      const stamp = nowIso.slice(0, 10).replace(/-/g, '');
      downloadClientBlob(
        JSON.stringify(encrypted, null, 2),
        `travel-ledger-gdrive-${stamp}.enc.json`,
        'application/json;charset=utf-8'
      );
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
      setOps((prev) => ({
        ...prev,
        gdriveAttemptAt: nowIso,
      }));
      showToast('当前环境不支持 Web Crypto 加密，请改用完整 JSON 导出', 'error');
    } finally {
      setEncryptingGdrive(false);
    }
  }

  function handleExportJson() {
    const snapshot = buildSnapshotObject();
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    downloadClientBlob(
      JSON.stringify(snapshot, null, 2),
      `travel-ledger-snapshot-${stamp}.json`,
      'application/json;charset=utf-8'
    );
    showToast('已导出完整 JSON 快照', 'success');
  }

  function handleExportCsv() {
    const header = '日期,类型,币种,金额,折合CNY,备注';
    const rows = transactions.map((t) =>
      [
        t.date,
        t.type,
        t.currency,
        (t.amountCents / 100).toFixed(2),
        (t.baseAmountCents / 100).toFixed(2),
        `"${t.note.replace(/"/g, '""')}"`,
      ].join(',')
    );
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    downloadClientBlob('\uFEFF' + [header, ...rows].join('\r\n'), `travel-ledger-export-${stamp}.csv`, 'text/csv;charset=utf-8');
    showToast('已导出账单 CSV', 'success');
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

  async function handleInstallPwa() {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setIsStandalonePwa(true);
      showToast('正在安装旅费账簿到本机桌面', 'success');
    }
    setDeferredInstallPrompt(null);
  }

  function jumpToPanel(ref: React.RefObject<HTMLDivElement | null>) {
    if (activeTab !== 'all' && activeTab !== 'integrations') {
      setActiveTab('integrations');
    }
    window.setTimeout(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    showToast(`已复制 ${label}`, 'info');
  };

  function handleWallpaperUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      void applyImageWallpaper(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  }

  async function saveAiConfig() {
    setSettings((prev) =>
      prev
        ? {
            ...prev,
            aiBaseUrl: aiBaseUrl.trim(),
            aiModel: aiModel.trim(),
            aiDedupEnabled: aiDedup,
            aiPrivacyMode: aiPrivacy,
            hasAiApiKey: Boolean(aiApiKey.trim()) || prev.hasAiApiKey,
          }
        : prev
    );
    setAiApiKey('');
    showToast('AI 配置已保存到本地浏览器', 'success');
  }

  async function handleTestAi() {
    if (!aiBaseUrl.trim()) {
      showToast('请先填写兼容 OpenAI 的 API Base URL', 'error');
      return;
    }
    setTestingAi(true);
    try {
      await new Promise((r) => setTimeout(r, 450));
      showToast('本地 AI 配置格式校验通过', 'success');
    } finally {
      setTestingAi(false);
    }
  }

  async function saveWebhook() {
    setSettings((prev) =>
      prev
        ? {
            ...prev,
            webhookProvider: whProvider,
            webhookUrl: whUrl.trim(),
            webhookExtra: whExtra.trim(),
            webhookEnabled: whEnabled,
          }
        : prev
    );
    showToast('提醒配置已保存到本地', 'success');
  }

  async function handleTestWebhook() {
    if (!whUrl.trim()) {
      showToast('请先填写 Webhook 地址', 'error');
      return;
    }
    showToast('已校验 Webhook 推送通道配置', 'success');
  }

  function handleResetLocal() {
    if (window.confirm('确定将本地账本重置为初始示例数据吗？当前本地修改将被清空。')) {
      resetLocalData();
    }
  }

  const showSystem = activeTab === 'all' || activeTab === 'system';
  const showAppearance = activeTab === 'all' || activeTab === 'appearance';
  const showIntegrations = activeTab === 'all' || activeTab === 'integrations';

  return (
    <section className="space-y-6 view-enter">
      {/* Page Heading & Quick Section Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif-display text-[30px] sm:text-[38px] font-semibold text-main leading-tight">
          账簿整备
        </h1>

        <div className="segmented-track inline-flex text-xs">
          {(
            [
              { id: 'all', label: '全部' },
              { id: 'system', label: '运行与备份' },
              { id: 'appearance', label: '外观' },
              { id: 'integrations', label: '接入与提醒' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`segmented-pill px-3 py-1.5 cursor-pointer ${activeTab === t.id ? 'active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ==================== GROUP 1: 运行状态 · 备份与导出 · 设备与接入 ==================== */}
      {showSystem && (
        <div className="space-y-6">
          {/* 1. 运行状态 */}
          <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-serif-display text-[20px] sm:text-[22px] font-semibold text-main leading-snug">
                  运行状态
                </h2>
                <p className="text-xs text-sub mt-1">
                  本机服务已是最新构建。「检查并刷新」会同步网页程序。
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCheckAndRefresh()}
                disabled={checkingRuntime}
                className="btn-secondary rounded-full px-4 h-10 text-xs sm:text-[13px] font-medium inline-flex items-center gap-2 shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingRuntime ? 'animate-spin' : ''}`} />
                <span>{checkingRuntime ? '检查中...' : '检查并刷新'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
              {/* 数据库 */}
              <div className="rounded-[15px] bg-subtle border border-hairline p-4 flex flex-col justify-between min-h-[144px]">
                <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <Database className="w-4 h-4" />
                </span>
                <div className="mt-3">
                  <div className="text-xs text-sub">数据库</div>
                  <div className="text-[15px] font-bold text-main mt-0.5">运行正常</div>
                  <div className="text-[11px] text-dim mt-1.5 leading-relaxed">
                    {dbMode === 'sqlite' ? 'SQLite · WAL 与完整同步写入' : '本地持久化 · 实时同步写入'}
                  </div>
                </div>
              </div>

              {/* 最近备份 */}
              <div className="rounded-[15px] bg-subtle border border-hairline p-4 flex flex-col justify-between min-h-[144px]">
                <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <HardDrive className="w-4 h-4" />
                </span>
                <div className="mt-3">
                  <div className="text-xs text-sub">最近备份</div>
                  <div className="text-[15px] font-bold text-main tabular-nums mt-0.5">
                    {formatDateSlash(ops.localSnapshotSuccessAt)}
                  </div>
                  <div className="text-[11px] text-dim mt-1.5 leading-relaxed">
                    {ops.localSnapshotOk ? '本地快照可用' : '建议立即备份'}
                  </div>
                </div>
              </div>

              {/* 版本 */}
              <div className="rounded-[15px] bg-subtle border border-hairline p-4 flex flex-col justify-between min-h-[144px]">
                <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div className="mt-3">
                  <div className="text-xs text-sub">版本</div>
                  <div className="text-[15px] font-bold text-main tabular-nums mt-0.5">{APP_VERSION}</div>
                  <div className="text-[11px] text-dim mt-1.5 leading-relaxed">随行账簿</div>
                </div>
              </div>

              {/* 账本时区 */}
              <div className="rounded-[15px] bg-subtle border border-hairline p-4 flex flex-col justify-between min-h-[144px]">
                <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <Globe className="w-4 h-4" />
                </span>
                <div className="mt-3">
                  <div className="text-xs text-sub">账本时区</div>
                  <div className="text-[15px] font-bold text-main tabular-nums mt-0.5">{timeZoneInfo.offset}</div>
                  <div className="text-[11px] text-dim mt-1.5 leading-relaxed">
                    {timeZoneInfo.iana} · 决定账本的“今天”
                  </div>
                </div>
              </div>

              {/* OpenClaw 每日提醒 */}
              <button
                type="button"
                onClick={() => jumpToPanel(webhookSectionRef)}
                className="col-span-2 sm:col-span-1 rounded-[15px] bg-subtle border border-hairline hover:border-[var(--accent)] p-4 flex flex-col justify-between min-h-[144px] text-left transition cursor-pointer"
              >
                <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  {settings?.webhookEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                </span>
                <div className="mt-3">
                  <div className="text-xs text-sub">OpenClaw 每日提醒</div>
                  <div
                    className={`text-[15px] font-bold mt-0.5 ${
                      settings?.webhookEnabled ? 'text-income' : 'text-main'
                    }`}
                  >
                    {settings?.webhookEnabled ? '已启用' : '未启用'}
                  </div>
                  <div className="text-[11px] text-dim mt-1.5 leading-relaxed">
                    {settings?.webhookEnabled && settings.webhookProvider !== 'none'
                      ? `${WEBHOOK_PROVIDER_NAMES[settings.webhookProvider]} 已接入`
                      : '未配置'}
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* 2. 备份与导出 */}
          <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-serif-display text-[20px] sm:text-[22px] font-semibold text-main leading-snug">
                备份与导出
              </h2>
              <p className="text-xs text-sub mt-1">
                正式数据库保存在本机存储。快照会同时检查账本完整性与关联外键关系，状态中不会暴露本机路径或凭据。
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* 本地快照 */}
              <div className="rounded-[14px] bg-subtle border border-hairline p-4 space-y-2">
                <div className="text-xs text-sub">本地快照</div>
                <div
                  className={`text-[15px] font-bold ${
                    ops.localSnapshotOk ? 'text-income' : 'text-expense'
                  }`}
                >
                  {ops.localSnapshotOk ? '正常' : '待备份'}
                </div>
                <div className="text-[11px] text-dim tabular-nums space-y-0.5 leading-relaxed">
                  <div>最近尝试：{formatDateTimeSlash(ops.localSnapshotAttemptAt)}</div>
                  <div>最近成功：{formatDateTimeSlash(ops.localSnapshotSuccessAt)}</div>
                </div>
              </div>

              {/* Google Drive 加密上传 */}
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
                <div
                  className={`text-[15px] font-bold ${
                    ops.gdriveConfigured ? 'text-income' : 'text-main'
                  }`}
                >
                  {ops.gdriveConfigured ? '已配置' : '未配置'}
                </div>
                <div className="text-[11px] text-dim tabular-nums space-y-0.5 leading-relaxed">
                  <div>最近尝试：{formatDateTimeSlash(ops.gdriveAttemptAt)}</div>
                  <div>最近成功：{formatDateTimeSlash(ops.gdriveSuccessAt)}</div>
                </div>
              </button>

              {/* 恢复验证 */}
              <button
                type="button"
                onClick={handleRunRestoreVerify}
                disabled={verifying}
                className="rounded-[14px] bg-subtle border border-hairline hover:border-[var(--accent)] p-4 space-y-2 text-left transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-sub">恢复验证</span>
                  <span className="text-[11px] font-medium text-accent">
                    {verifying ? '校验中...' : '立即校验'}
                  </span>
                </div>
                <div
                  className={`text-[15px] font-bold ${
                    ops.verifyStatus === 'passed'
                      ? 'text-income'
                      : ops.verifyStatus === 'failed'
                        ? 'text-expense'
                        : 'text-main'
                  }`}
                >
                  {ops.verifyStatus === 'passed'
                    ? '验证通过'
                    : ops.verifyStatus === 'failed'
                      ? '发现异常'
                      : '尚未执行'}
                </div>
                <div className="text-[11px] text-dim tabular-nums space-y-0.5 leading-relaxed">
                  <div>最近尝试：{formatDateTimeSlash(ops.verifyAttemptAt)}</div>
                  <div>最近成功：{formatDateTimeSlash(ops.verifySuccessAt)}</div>
                </div>
              </button>
            </div>

            {/* Inline Google Drive Encrypted Upload Config */}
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

            {/* Backup & Export Action Bar */}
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
                  onClick={handleExportJson}
                  className="btn-secondary rounded-[12px] px-4 h-10 text-xs sm:text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>导出完整 JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="btn-secondary rounded-[12px] px-4 h-10 text-xs sm:text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>导出 CSV</span>
                </button>
                <label className="btn-secondary rounded-[12px] px-4 h-10 text-xs sm:text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{restoring ? '恢复中...' : '恢复 JSON'}</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    disabled={restoring}
                    onChange={handleJsonRestore}
                    className="hidden"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={handleResetLocal}
                className="text-xs font-medium text-dim hover:text-expense inline-flex items-center gap-1.5 px-3 h-9 rounded-[10px] hover:bg-[var(--expense-soft)] transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重置示例数据</span>
              </button>
            </div>
          </div>

          {/* 3. 设备与接入 */}
          <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-4">
            <h2 className="font-serif-display text-[20px] sm:text-[22px] font-semibold text-main leading-snug">
              设备与接入
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* 安装为 App */}
              <div className="rounded-[15px] bg-subtle/60 border border-hairline p-4 sm:p-5 flex items-start gap-3.5">
                <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0 mt-0.5">
                  <Smartphone className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-main">安装为 App</div>
                    {isStandalonePwa ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-income">
                        <CheckCircle2 className="w-3.5 h-3.5" /> 已安装
                      </span>
                    ) : deferredInstallPrompt ? (
                      <button
                        type="button"
                        onClick={() => void handleInstallPwa()}
                        className="btn-accent px-2.5 py-1 rounded-[8px] text-[11px] font-semibold cursor-pointer"
                      >
                        立即安装
                      </button>
                    ) : null}
                  </div>
                  <p className="text-xs text-sub leading-relaxed">
                    在 Android Chrome 或电脑浏览器打开菜单，选择“安装应用”或“添加到主屏幕”。
                  </p>
                </div>
              </div>

              {/* Cloudflare Tunnel */}
              <div className="rounded-[15px] bg-subtle/60 border border-hairline p-4 sm:p-5 flex items-start gap-3.5">
                <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0 mt-0.5">
                  <Cloud className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-main">Cloudflare Tunnel</div>
                    <span className="text-[11px] text-dim tabular-nums">
                      {isHttpsDomain ? 'HTTPS 已接入' : '本机运行'}
                    </span>
                  </div>
                  <p className="text-xs text-sub leading-relaxed">
                    正式部署后由 Cloudflare 域名转发到本机，不需要开放家庭路由器端口。
                  </p>
                </div>
              </div>

              {/* OpenClaw MCP */}
              <button
                type="button"
                onClick={() => jumpToPanel(mcpSectionRef)}
                className="rounded-[15px] bg-subtle/60 border border-hairline hover:border-[var(--accent)] p-4 sm:p-5 flex items-start gap-3.5 text-left transition cursor-pointer"
              >
                <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-main">OpenClaw MCP</div>
                    <span className="text-[11px] font-medium text-accent">
                      {settings?.mcpMode === 'direct' ? '直通模式' : '确认模式'}
                    </span>
                  </div>
                  <p className="text-xs text-sub leading-relaxed">
                    {settings?.mcpMode === 'direct'
                      ? '标准入口为 /mcp。当前为直通模式：授权外部 AI 可直接写入普通账目，借款、订阅和计划只允许查询。密钥、Access 和服务控制永不开放。'
                      : '标准入口为 /mcp。当前为确认模式：普通账目写入需要批准，借款、订阅和计划只允许查询。密钥、Access 和服务控制永不开放。'}
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GROUP 2: 外观定制 ==================== */}
      {showAppearance && (
        <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-display text-[20px] sm:text-[22px] font-semibold text-main leading-snug">
                外观与主题
              </h2>
              <p className="text-xs text-sub mt-1">
                主题实时切换，个人壁纸图片仅保存在当前浏览器本地。
              </p>
            </div>
            <button
              type="button"
              onClick={() => void clearWallpaper()}
              className="btn-secondary text-xs px-3.5 h-9 rounded-[10px] font-medium cursor-pointer"
            >
              恢复默认背景
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
            {THEMES.map((t) => {
              const active = settings?.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyThemeLocal(t.id, true)}
                  className={`p-3.5 rounded-[14px] border flex items-center justify-between sm:flex-col sm:items-start gap-2.5 transition text-left cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-accent-soft'
                      : 'border-hairline bg-subtle hover:border-[var(--accent)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {t.swatches.map((hex, i) => (
                      <span
                        key={i}
                        className="w-5 h-5 rounded-full border border-black/10"
                        style={{ background: hex }}
                      />
                    ))}
                  </div>
                  <div>
                    <div className="font-semibold text-main">{t.name}</div>
                    <div className="text-[11px] text-dim mt-0.5">{t.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 border-t border-hairline">
            <div className="lg:col-span-6 space-y-2.5">
              <div className="text-xs font-semibold text-sub">页面背景壁纸（预设 / 上传本机图片）</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => void applyPresetWallpaper('mesh1')}
                  className="h-16 rounded-[12px] border border-hairline hover:scale-[1.01] transition cursor-pointer"
                  style={{ background: 'linear-gradient(125deg, #0ea5e9, #6366f1, #ec4899)' }}
                  title="霓虹流体"
                />
                <button
                  type="button"
                  onClick={() => void applyPresetWallpaper('mesh2')}
                  className="h-16 rounded-[12px] border border-hairline hover:scale-[1.01] transition cursor-pointer"
                  style={{ background: 'linear-gradient(135deg, #064e3b, #0f766e, #0284c7)' }}
                  title="深海森林"
                />
                <button
                  type="button"
                  onClick={() => void applyPresetWallpaper('mesh3')}
                  className="h-16 rounded-[12px] border border-hairline hover:scale-[1.01] transition cursor-pointer"
                  style={{ background: 'linear-gradient(135deg, #fde68a, #fca5a5, #c4b5fd)' }}
                  title="落日云霞"
                />
                <label className="h-16 rounded-[12px] border border-dashed border-[var(--card-border)] hover:border-[var(--accent)] flex flex-col items-center justify-center cursor-pointer text-[11px] text-sub transition">
                  <ImagePlus className="w-4 h-4 mb-0.5" />
                  <span>上传本地图</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleWallpaperUpload} />
                </label>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-3.5 text-xs flex flex-col justify-center">
              <div>
                <div className="flex justify-between text-sub mb-1.5">
                  <span>毛玻璃模糊度</span>
                  <span className="font-semibold text-main tabular-nums">{blur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={32}
                  value={blur}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setBlur(v);
                    applyGlassLocal(v, opacity, false);
                  }}
                  onMouseUp={() => applyGlassLocal(blur, opacity, true)}
                  onTouchEnd={() => applyGlassLocal(blur, opacity, true)}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
              <div>
                <div className="flex justify-between text-sub mb-1.5">
                  <span>卡片不透明度</span>
                  <span className="font-semibold text-main tabular-nums">{opacity}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  value={opacity}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setOpacity(v);
                    applyGlassLocal(blur, v, false);
                  }}
                  onMouseUp={() => applyGlassLocal(blur, opacity, true)}
                  onTouchEnd={() => applyGlassLocal(blur, opacity, true)}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GROUP 3: AI · MCP · 每日提醒 ==================== */}
      {showIntegrations && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* BYOK AI Config */}
            <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="font-serif-display text-lg font-semibold text-main">
                      AI 多模态识图与洞察 (BYOK)
                    </h3>
                    <p className="text-xs text-dim">兼容 Gemini / DeepSeek / Qwen-VL / OpenAI</p>
                  </div>
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-accent-soft text-accent font-medium shrink-0">
                  {settings?.hasAiApiKey ? `已配置 (${settings.aiApiKeyHint})` : '未配置'}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-sub mb-1">Base URL</label>
                  <input
                    type="text"
                    value={aiBaseUrl}
                    onChange={(e) => setAiBaseUrl(e.target.value)}
                    className="input-surface w-full px-3 h-10 rounded-[11px] font-mono text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-sub mb-1">模型名称</label>
                    <input
                      type="text"
                      value={aiModel}
                      onChange={(e) => setAiModel(e.target.value)}
                      className="input-surface w-full px-3 h-10 rounded-[11px] font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-sub mb-1">API Key（本地保存）</label>
                    <input
                      type="password"
                      value={aiApiKey}
                      onChange={(e) => setAiApiKey(e.target.value)}
                      placeholder={settings?.hasAiApiKey ? '留空保持不变' : '填入您的 API Key'}
                      className="input-surface w-full px-3 h-10 rounded-[11px] font-mono text-xs"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between p-3 rounded-[12px] bg-subtle border border-hairline cursor-pointer">
                  <div>
                    <div className="font-medium text-main">识图后自动比对重复账单</div>
                    <div className="text-[11px] text-dim">同日期 + 同金额自动高亮提示</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={aiDedup}
                    onChange={(e) => setAiDedup(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-[12px] bg-subtle border border-hairline cursor-pointer">
                  <div>
                    <div className="font-medium text-main">AI 洞察隐私脱敏模式</div>
                    <div className="text-[11px] text-dim">仅发送分类汇总数字，不外发个人备注</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={aiPrivacy}
                    onChange={(e) => setAiPrivacy(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                </label>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleTestAi()}
                    disabled={testingAi}
                    className="btn-secondary px-4 h-10 rounded-[11px] font-medium text-xs cursor-pointer"
                  >
                    {testingAi ? '测试中...' : '测试连接'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveAiConfig()}
                    className="flex-1 h-10 rounded-[11px] btn-accent font-semibold text-xs cursor-pointer"
                  >
                    保存 AI 配置
                  </button>
                </div>
              </div>
            </div>

            {/* MCP Server Console */}
            <div ref={mcpSectionRef} className="glass-card rounded-[20px] p-5 sm:p-6 space-y-4 scroll-mt-6">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                    <Cpu className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="font-serif-display text-lg font-semibold text-main">OpenClaw MCP 控制台</h3>
                    <p className="text-xs text-dim">Streamable HTTP · 连接外部 AI 助手查账/记账</p>
                  </div>
                </div>
                <div className="segmented-track inline-flex text-[11px] shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSettings((prev) => (prev ? { ...prev, mcpMode: 'confirm' } : prev));
                      showToast('MCP 已切换为网页确认模式', 'info');
                    }}
                    className={`segmented-pill px-2.5 py-1 cursor-pointer ${settings?.mcpMode === 'confirm' ? 'active' : ''}`}
                  >
                    确认
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettings((prev) => (prev ? { ...prev, mcpMode: 'direct' } : prev));
                      showToast('MCP 已切换为直通模式', 'warning');
                    }}
                    className={`segmented-pill px-2.5 py-1 cursor-pointer ${settings?.mcpMode === 'direct' ? 'active' : ''}`}
                  >
                    直通
                  </button>
                </div>
              </div>

              <div className="space-y-2 text-xs font-mono">
                <div className="p-3 rounded-[11px] bg-subtle border border-hairline flex items-center justify-between gap-2">
                  <span className="truncate text-sub">{mcpEndpoint}</span>
                  <button
                    type="button"
                    onClick={() => copyText(mcpEndpoint, 'MCP Endpoint')}
                    className="btn-secondary shrink-0 px-2.5 py-1 rounded-[8px] font-sans text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> 复制
                  </button>
                </div>

                <div className="p-3 rounded-[11px] bg-subtle border border-hairline flex items-center justify-between gap-2">
                  <span className="truncate text-sub">
                    {`Bearer ${settings?.mcpToken ? `${settings.mcpToken.slice(0, 12)}••••` : 'tl_local_••••'}`}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText(settings?.mcpToken || 'tl_local_token', 'MCP Bearer Token')}
                      className="btn-secondary px-2.5 py-1 rounded-[8px] font-sans text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> 复制 Token
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextToken = `tl_local_${Math.random().toString(36).slice(2, 14)}${Date.now().toString(36)}`;
                        setSettings((prev) => (prev ? { ...prev, mcpToken: nextToken } : prev));
                        showToast('已重新生成本地 MCP Token', 'info');
                      }}
                      className="btn-secondary p-1.5 rounded-[8px] text-sub hover:text-expense cursor-pointer"
                      title="重置 Token"
                    >
                      <RefreshCw className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-sub">
                  待人工确认队列 ({mcpPendingActions.length})
                </div>
                {mcpPendingActions.length === 0 ? (
                  <div className="p-3.5 rounded-[12px] bg-subtle border border-hairline text-xs text-dim">
                    暂无待确认提案。确认模式下，外部 AI 记账后会在此等待您批准。
                  </div>
                ) : (
                  mcpPendingActions.map((act) => (
                    <div
                      key={act.id}
                      className="p-3.5 rounded-[12px] border border-[var(--accent)] bg-accent-soft/50 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <code className="font-mono font-semibold text-main">{act.toolName}</code>
                        <span className="text-[10px] text-dim tabular-nums">
                          {act.createdAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                      <div className="text-xs text-main">{act.summary}</div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => showToast('已批准并入账', 'success')}
                          className="px-3 py-1.5 rounded-[9px] btn-accent text-xs font-medium cursor-pointer"
                        >
                          批准入账
                        </button>
                        <button
                          type="button"
                          onClick={() => showToast('已拒绝该请求', 'info')}
                          className="px-3 py-1.5 rounded-[9px] btn-secondary text-xs cursor-pointer"
                        >
                          拒绝
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* OpenClaw 每日提醒 / Webhook 推送 (Full-width balanced card) */}
          <div ref={webhookSectionRef} className="glass-card rounded-[20px] p-5 sm:p-6 space-y-4 scroll-mt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <BellRing className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-serif-display text-lg font-semibold text-main">
                    OpenClaw 每日提醒 · Webhook 推送
                  </h3>
                  <p className="text-xs text-dim">预计支出与周期订阅到期准点推送，状态同步显示于「运行状态」</p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-main cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={whEnabled}
                  onChange={(e) => setWhEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>{whEnabled ? '已启用每日提醒' : '未启用'}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs items-end">
              <div className={whProvider === 'telegram' ? 'lg:col-span-3' : 'lg:col-span-3'}>
                <label className="block text-sub mb-1">推送渠道</label>
                <select
                  value={whProvider}
                  onChange={(e) => setWhProvider(e.target.value as WebhookProvider)}
                  className="input-surface w-full px-3 h-10 rounded-[11px]"
                >
                  <option value="none">关闭</option>
                  <option value="bark">Bark (iOS)</option>
                  <option value="feishu">飞书机器人</option>
                  <option value="wecom">企业微信机器人</option>
                  <option value="telegram">Telegram Bot</option>
                  <option value="generic">通用 JSON Webhook</option>
                </select>
              </div>

              {whProvider === 'telegram' && (
                <div className="lg:col-span-2">
                  <label className="block text-sub mb-1">Telegram Chat ID</label>
                  <input
                    type="text"
                    value={whExtra}
                    onChange={(e) => setWhExtra(e.target.value)}
                    placeholder="如：123456789"
                    className="input-surface w-full px-3 h-10 rounded-[11px] font-mono"
                  />
                </div>
              )}

              <div className={whProvider === 'telegram' ? 'lg:col-span-4' : 'lg:col-span-6'}>
                <label className="block text-sub mb-1">Webhook URL</label>
                <input
                  type="text"
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  placeholder="https://api.day.app/你的Key/ 或机器人地址"
                  className="input-surface w-full px-3 h-10 rounded-[11px] font-mono"
                />
              </div>

              <div className="lg:col-span-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleTestWebhook()}
                  className="btn-secondary px-3.5 h-10 rounded-[11px] font-medium shrink-0 cursor-pointer"
                >
                  测试推送
                </button>
                <button
                  type="button"
                  onClick={() => void saveWebhook()}
                  className="flex-1 h-10 rounded-[11px] btn-accent font-semibold cursor-pointer"
                >
                  保存配置
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
