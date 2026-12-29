import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useUpdater } from '../context/UpdateContext';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { formatBytes } from '../utils/appUpdater';

function formatNotesLines(notes: string): string[] {
  const cleaned = notes
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^#{1,6}\s+/, '').replace(/^[-*•]\s+/, '').trim())
    .filter((line) => line.length > 0 && !line.startsWith('**Full Changelog**'));
  return cleaned.slice(0, 10);
}

export function UpdateOverlay() {
  const {
    plan,
    modalOpen,
    pwaBannerVisible,
    pwaWaitingSw,
    downloadState,
    progress,
    errorMessage,
    dismissModal,
    ignoreCurrentUpdate,
    startUpdate,
    applyPendingWebBundle,
    retryInstallApk,
    applyPwaRefresh,
    dismissPwaBanner,
  } = useUpdater();

  const busy =
    downloadState === 'downloading' ||
    downloadState === 'verifying' ||
    downloadState === 'extracting';

  const latest = plan?.latest;
  const isForce = Boolean(latest?.force);
  const dialogVisible = Boolean(modalOpen && plan && latest);
  useModalBehavior(dialogVisible, dismissModal, { closeOnEscape: !isForce && !busy });
  const noteLines = latest?.notes ? formatNotesLines(latest.notes) : [];
  const sizeLabel = plan?.asset?.size ? formatBytes(plan.asset.size) : '';
  const channelBadge =
    plan?.channel === 'web'
      ? `轻量热更新${sizeLabel ? ` · ${sizeLabel}` : ''}`
      : plan?.channel === 'apk'
        ? `安装包升级${sizeLabel ? ` · ${sizeLabel}` : ''}`
        : '网页版新构建';

  const stageText =
    downloadState === 'verifying'
      ? '正在校验完整性...'
      : downloadState === 'extracting'
        ? '正在准备热更新资源...'
        : progress.total > 0
          ? `正在下载 · ${formatBytes(progress.loaded)} / ${formatBytes(progress.total)}`
          : '正在下载更新包...';

  return (
    <>
      {/* Web / PWA non-blocking refresh toast bar */}
      {pwaBannerVisible && !modalOpen && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-[88px] desk:bottom-6 z-40 w-[calc(100%-24px)] max-w-[440px]">
          <div className="glass-card rounded-[18px] px-4 py-3 border border-[var(--accent)]/35 shadow-lg flex items-center gap-3">
            <span className="w-8 h-8 rounded-[10px] bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-main truncate">
                {latest ? `发现新版本 IS ${latest.version}` : '网页版已同步最新构建'}
              </div>
              <div className="text-[11px] text-sub truncate">
                {pwaWaitingSw ? '新版本已在后台就绪，刷新即可生效' : '点击立即刷新加载最新功能与优化'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void applyPwaRefresh()}
              className="btn-accent rounded-full px-3.5 h-8 text-xs font-semibold shrink-0 cursor-pointer"
            >
              立即刷新
            </button>
            <button
              type="button"
              onClick={dismissPwaBanner}
              aria-label="关闭更新提示"
              className="w-7 h-7 rounded-full flex items-center justify-center text-sub hover:text-main hover:bg-subtle shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Native / Manual Update Dialog */}
      {dialogVisible && plan && latest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
          onClick={dismissModal}
        >
          <div
            className="glass-card w-full max-w-[420px] max-h-[90dvh] overflow-y-auto rounded-[24px] p-5 sm:p-6 shadow-2xl border border-hairline space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft text-accent px-2.5 py-0.5 text-[11px] font-semibold">
                    <Sparkles className="w-3 h-3" />
                    {channelBadge}
                  </span>
                  {isForce && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--warning)_16%,transparent)] text-[var(--warning)] px-2 py-0.5 text-[11px] font-semibold">
                      重要更新
                    </span>
                  )}
                </div>
                <h2 className="font-serif-display text-[22px] font-semibold text-main leading-tight">
                  发现新版本 IS {latest.version}
                </h2>
                <p className="text-xs text-sub tabular-nums">
                  当前版本 IS {plan.currentVersion} → 最新版本 IS {latest.version}
                </p>
              </div>
              {!isForce && !busy && (
                <button
                  type="button"
                  onClick={dismissModal}
                  aria-label="关闭"
                  className="w-8 h-8 rounded-full bg-subtle flex items-center justify-center text-sub hover:text-main cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Channel explanation */}
            {plan.reason && (
              <div className="rounded-[12px] bg-subtle border border-hairline px-3 py-2 text-[12px] text-sub leading-relaxed">
                {plan.reason}
              </div>
            )}

            {/* Release notes */}
            <div className="rounded-[15px] bg-subtle/80 border border-hairline p-3.5 max-h-[190px] overflow-y-auto space-y-1.5">
              <div className="text-[11px] font-semibold text-dim tracking-wide">更新内容</div>
              {noteLines.length > 0 ? (
                <ul className="space-y-1.5 text-[13px] text-main leading-relaxed">
                  {noteLines.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] mt-2 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-sub leading-relaxed">
                  包含体验优化与问题修复，建议升级以获得更流畅的记账体验。
                </p>
              )}
            </div>

            {/* Progress bar */}
            {busy && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-sub">{stageText}</span>
                  <span className="font-semibold text-main tabular-nums">{progress.percent}%</span>
                </div>
                <div className="h-2 rounded-full bg-subtle overflow-hidden border border-hairline">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-150"
                    style={{ width: `${Math.max(4, progress.percent)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Ready to reload (OTA) */}
            {downloadState === 'ready_reload' && (
              <div className="rounded-[13px] bg-income-soft/60 border border-[var(--income)]/25 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-main">
                <CheckCircle2 className="w-4 h-4 text-income shrink-0" />
                <span>热更新资源已校验就绪，点击下方按钮即可原地重启生效（所有账本数据不受影响）。</span>
              </div>
            )}

            {/* Unknown sources permission guidance (APK) */}
            {downloadState === 'needs_permission' && (
              <div className="rounded-[13px] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] border border-[color-mix(in_srgb,var(--warning)_30%,transparent)] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-main leading-relaxed">
                <ShieldAlert className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
                <span>
                  安装包已下载并校验通过。请在刚打开的系统设置里开启「允许来自此来源的应用」，返回后点下方「继续安装」即可。
                </span>
              </div>
            )}

            {/* Error notice */}
            {downloadState === 'error' && errorMessage && (
              <div className="rounded-[13px] bg-expense-soft border border-[color-mix(in_srgb,var(--expense)_30%,transparent)] px-3.5 py-2.5 flex items-start gap-2 text-xs text-expense leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Action buttons */}
            <div className="space-y-2 pt-1">
              {downloadState === 'ready_reload' ? (
                <button
                  type="button"
                  onClick={() => void applyPendingWebBundle()}
                  className="btn-accent w-full h-11 rounded-[14px] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>立即重启生效</span>
                </button>
              ) : downloadState === 'needs_permission' || downloadState === 'installing' ? (
                <button
                  type="button"
                  onClick={() => void retryInstallApk()}
                  className="btn-accent w-full h-11 rounded-[14px] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{downloadState === 'needs_permission' ? '已授权，继续安装' : '重新调起安装界面'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void startUpdate()}
                  className="btn-accent w-full h-11 rounded-[14px] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {busy ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>更新中...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>
                        {plan.channel === 'pwa'
                          ? '立即刷新升级'
                          : downloadState === 'error'
                            ? '重试下载'
                            : '立即更新'}
                      </span>
                    </>
                  )}
                </button>
              )}

              {!isForce && !busy && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={ignoreCurrentUpdate}
                    className="flex-1 h-9 rounded-[11px] text-xs text-sub hover:text-main hover:bg-subtle transition cursor-pointer"
                  >
                    忽略此版本
                  </button>
                  <button
                    type="button"
                    onClick={dismissModal}
                    className="flex-1 h-9 rounded-[11px] text-xs font-medium text-sub hover:text-main hover:bg-subtle transition cursor-pointer"
                  >
                    稍后再说
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
