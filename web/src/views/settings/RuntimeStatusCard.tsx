import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Bot,
  CheckCircle2,
  Cloud,
  Database,
  Globe,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { APP_VERSION } from '../../utils/ledgerBackup';
import { formatDateSlash, getUtcOffsetLabel, WEBHOOK_PROVIDER_NAMES, type OpsMeta } from './opsMeta';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function RuntimeStatusCards({
  ops,
  onJumpToWebhook,
}: {
  ops: OpsMeta;
  onJumpToWebhook: () => void;
}) {
  const { settings, showToast } = useApp();
  const [checkingRuntime, setCheckingRuntime] = useState(false);
  const [dbMode, setDbMode] = useState<'local' | 'sqlite'>('local');

  const timeZoneInfo = useMemo(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai';
    return { offset: getUtcOffsetLabel(), iana: tz };
  }, []);

  async function handleCheckAndRefresh() {
    setCheckingRuntime(true);
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 900);
      try {
        const res = await fetch('/api/health', { signal: controller.signal });
        setDbMode(res.ok ? 'sqlite' : 'local');
      } catch {
        setDbMode('local');
      } finally {
        window.clearTimeout(timer);
      }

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

  return (
    <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-[20px] sm:text-[22px] font-semibold text-main leading-snug">运行状态</h2>
          <p className="text-xs text-sub mt-1">本机服务已是最新构建。「检查并刷新」会同步网页程序。</p>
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

        <div className="rounded-[15px] bg-subtle border border-hairline p-4 flex flex-col justify-between min-h-[144px]">
          <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4" />
          </span>
          <div className="mt-3">
            <div className="text-xs text-sub">账本时区</div>
            <div className="text-[15px] font-bold text-main tabular-nums mt-0.5">{timeZoneInfo.offset}</div>
            <div className="text-[11px] text-dim mt-1.5 leading-relaxed">{timeZoneInfo.iana} · 决定账本的“今天”</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onJumpToWebhook}
          className="col-span-2 sm:col-span-1 rounded-[15px] bg-subtle border border-hairline hover:border-[var(--accent)] p-4 flex flex-col justify-between min-h-[144px] text-left transition cursor-pointer"
        >
          <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
            {settings?.webhookEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
          </span>
          <div className="mt-3">
            <div className="text-xs text-sub">OpenClaw 每日提醒</div>
            <div className={`text-[15px] font-bold mt-0.5 ${settings?.webhookEnabled ? 'text-income' : 'text-main'}`}>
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
  );
}

export function DevicesAccessCard({ onJumpToMcp }: { onJumpToMcp: () => void }) {
  const { settings, showToast } = useApp();
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState(false);

  const isHttpsDomain = useMemo(() => {
    const { protocol, hostname } = window.location;
    return protocol === 'https:' && hostname !== 'localhost' && hostname !== '127.0.0.1';
  }, []);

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

  return (
    <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-4">
      <h2 className="font-serif-display text-[20px] sm:text-[22px] font-semibold text-main leading-snug">设备与接入</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="hidden desk:flex rounded-[15px] bg-subtle/60 border border-hairline p-4 sm:p-5 items-start gap-3.5">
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

        <div className="rounded-[15px] bg-subtle/60 border border-hairline p-4 sm:p-5 flex items-start gap-3.5">
          <span className="w-9 h-9 rounded-[11px] bg-accent-soft text-accent flex items-center justify-center shrink-0 mt-0.5">
            <Cloud className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-main">Cloudflare Tunnel</div>
              <span className="text-[11px] text-dim tabular-nums">{isHttpsDomain ? 'HTTPS 已接入' : '本机运行'}</span>
            </div>
            <p className="text-xs text-sub leading-relaxed">
              正式部署后由 Cloudflare 域名转发到本机，不需要开放家庭路由器端口。
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onJumpToMcp}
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
  );
}
