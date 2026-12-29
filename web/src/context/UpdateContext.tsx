import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useApp } from './AppContext';
import { isCapacitorNative } from '../utils/format';
import {
  fetchLatestUpdateManifest,
  getIgnoredUpdateVersion,
  getNativeUpdaterPlugin,
  notifyNativeAppReady,
  readNativeAppInfo,
  resolveUpdatePlan,
  setIgnoredUpdateVersion,
  subscribeNativeDownloadProgress,
  type NativeAppInfo,
  type ResolvedUpdatePlan,
  type UpdateManifest,
} from '../utils/appUpdater';

export type UpdateDownloadState =
  | 'idle'
  | 'downloading'
  | 'verifying'
  | 'extracting'
  | 'ready_reload'
  | 'needs_permission'
  | 'installing'
  | 'error';

interface UpdateContextValue {
  checking: boolean;
  nativeInfo: NativeAppInfo | null;
  latestManifest: UpdateManifest | null;
  plan: ResolvedUpdatePlan | null;
  hasUpdate: boolean;
  modalOpen: boolean;
  pwaBannerVisible: boolean;
  pwaWaitingSw: boolean;
  downloadState: UpdateDownloadState;
  progress: { percent: number; loaded: number; total: number };
  errorMessage: string | null;
  checkForUpdates: (opts?: { manual?: boolean }) => Promise<ResolvedUpdatePlan | null>;
  openUpdateModal: () => void;
  dismissModal: () => void;
  ignoreCurrentUpdate: () => void;
  startUpdate: () => Promise<void>;
  applyPendingWebBundle: () => Promise<void>;
  retryInstallApk: () => Promise<void>;
  applyPwaRefresh: () => Promise<void>;
  dismissPwaBanner: () => void;
}

const UpdateContext = createContext<UpdateContextValue | null>(null);

declare global {
  interface Window {
    __travelLedgerCloseUpdateModal?: () => boolean;
  }
}

export function UpdateProvider({ children }: { children: ReactNode }) {
  const { showToast } = useApp();
  const [checking, setChecking] = useState(false);
  const [nativeInfo, setNativeInfo] = useState<NativeAppInfo | null>(null);
  const [latestManifest, setLatestManifest] = useState<UpdateManifest | null>(null);
  const [plan, setPlan] = useState<ResolvedUpdatePlan | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pwaBannerVisible, setPwaBannerVisible] = useState(false);
  const [pwaWaitingSw, setPwaWaitingSw] = useState(false);
  const [downloadState, setDownloadState] = useState<UpdateDownloadState>('idle');
  const [progress, setProgress] = useState({ percent: 0, loaded: 0, total: 0 });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const downloadedApkPathRef = useRef<string | undefined>(undefined);
  const lastManifestVersionRef = useRef<string | null>(null);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const userTriggeredPwaReloadRef = useRef(false);

  // Confirm OTA boot health immediately on mount and read native runtime info
  useEffect(() => {
    let active = true;
    if (!isCapacitorNative()) return;

    void notifyNativeAppReady();
    void readNativeAppInfo().then((info) => {
      if (active && info) setNativeInfo(info);
    });

    const unsubscribe = subscribeNativeDownloadProgress((ev) => {
      setProgress({
        percent: ev.percent >= 0 ? ev.percent : 0,
        loaded: ev.loaded || 0,
        total: ev.total || 0,
      });
      if (ev.stage === 'verifying') {
        setDownloadState('verifying');
      } else if (ev.stage === 'extracting') {
        setDownloadState('extracting');
      } else {
        setDownloadState('downloading');
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Watch Service Worker updates on web / PWA
  useEffect(() => {
    if (isCapacitorNative() || !('serviceWorker' in navigator)) return;
    let mounted = true;
    const onControllerChange = () => {
      if (userTriggeredPwaReloadRef.current) {
        window.location.reload();
      }
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    const attachRegistration = (reg: ServiceWorkerRegistration | undefined) => {
      if (!mounted || !reg || swRegRef.current === reg) return;
      swRegRef.current = reg;
      if (reg.waiting) {
        setPwaWaitingSw(true);
        setPwaBannerVisible(true);
      }
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            setPwaWaitingSw(true);
            setPwaBannerVisible(true);
          }
        });
      });
    };

    void navigator.serviceWorker.getRegistration().then(attachRegistration);
    void navigator.serviceWorker.ready.then(attachRegistration).catch(() => {});

    return () => {
      mounted = false;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  const checkForUpdates = useCallback(
    async (opts?: { manual?: boolean }): Promise<ResolvedUpdatePlan | null> => {
      const manual = Boolean(opts?.manual);
      setChecking(true);
      try {
        // Trigger SW check on web / PWA alongside manifest fetch
        if (!isCapacitorNative() && 'serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
          await Promise.all(regs.map((r) => r.update().catch(() => {})));
          if (regs[0]) swRegRef.current = regs[0];
        }

        const [manifest, info] = await Promise.all([
          fetchLatestUpdateManifest(),
          isCapacitorNative() ? readNativeAppInfo() : Promise.resolve(null),
        ]);
        if (info) setNativeInfo(info);
        if (lastManifestVersionRef.current && lastManifestVersionRef.current !== manifest.version) {
          setDownloadState('idle');
          setProgress({ percent: 0, loaded: 0, total: 0 });
          setErrorMessage(null);
          downloadedApkPathRef.current = undefined;
        }
        lastManifestVersionRef.current = manifest.version;
        setLatestManifest(manifest);

        const resolved = resolveUpdatePlan(manifest, info);
        setPlan(resolved);

        if (resolved.hasUpdate) {
          const ignored = getIgnoredUpdateVersion();
          const shouldPrompt = manual || manifest.force || ignored !== manifest.version;
          if (shouldPrompt) {
            if (resolved.channel === 'pwa' && !manifest.force && !manual) {
              setPwaBannerVisible(true);
            } else {
              setErrorMessage(null);
              setModalOpen(true);
            }
          }
        } else if (manual) {
          showToast(`已是最新版本 (IS ${resolved.currentVersion})`, 'success');
        }
        return resolved;
      } catch (err) {
        if (manual) {
          const msg = err instanceof Error ? err.message : '网络异常';
          showToast(`检查更新失败：${msg}`, 'error');
        }
        return null;
      } finally {
        setChecking(false);
      }
    },
    [showToast]
  );

  // Silent startup check after first paint so cold start is never delayed
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkForUpdates({ manual: false });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [checkForUpdates]);

  const dismissModal = useCallback(() => {
    if (plan?.latest.force) return;
    if (downloadState === 'downloading' || downloadState === 'extracting' || downloadState === 'verifying') {
      return;
    }
    setModalOpen(false);
  }, [plan, downloadState]);

  // Integrate with Android Back button hook
  useEffect(() => {
    window.__travelLedgerCloseUpdateModal = () => {
      if (!modalOpen) return false;
      if (plan?.latest.force) return true;
      if (downloadState === 'downloading' || downloadState === 'extracting' || downloadState === 'verifying') {
        return true;
      }
      setModalOpen(false);
      return true;
    };
    return () => {
      delete window.__travelLedgerCloseUpdateModal;
    };
  }, [modalOpen, plan, downloadState]);

  const ignoreCurrentUpdate = useCallback(() => {
    if (!plan || plan.latest.force) return;
    setIgnoredUpdateVersion(plan.latest.version);
    setModalOpen(false);
    showToast(`已忽略 IS ${plan.latest.version}，可在「账簿整备」手动检查`, 'info');
  }, [plan, showToast]);

  const applyPwaRefresh = useCallback(async () => {
    try {
      const reg = swRegRef.current || (await navigator.serviceWorker?.getRegistration?.());
      if (reg?.waiting) {
        userTriggeredPwaReloadRef.current = true;
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        window.setTimeout(() => window.location.reload(), 600);
        return;
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // fall back to direct reload
    }
    window.location.reload();
  }, []);

  const startUpdate = useCallback(async () => {
    if (!plan || !plan.hasUpdate) return;
    setErrorMessage(null);

    if (plan.channel === 'pwa') {
      await applyPwaRefresh();
      return;
    }

    const plugin = getNativeUpdaterPlugin();
    const asset = plan.asset;
    if (!plugin || !asset) {
      if (plan.latest.releaseUrl) {
        window.open(plan.latest.releaseUrl, '_blank', 'noopener,noreferrer');
      }
      return;
    }

    setDownloadState('downloading');
    setProgress({ percent: 0, loaded: 0, total: asset.size || 0 });

    try {
      if (plan.channel === 'web') {
        await plugin.downloadAndApplyWebBundle({
          version: plan.latest.version,
          url: asset.url,
          fallbackUrl: asset.fallbackUrl,
          sha256: asset.sha256,
        });
        setProgress({ percent: 100, loaded: asset.size || 0, total: asset.size || 0 });
        setDownloadState('ready_reload');
      } else {
        const res = await plugin.downloadAndInstallApk({
          version: plan.latest.version,
          url: asset.url,
          fallbackUrl: asset.fallbackUrl,
          sha256: asset.sha256,
          fileName: asset.fileName,
        });
        downloadedApkPathRef.current = res.filePath;
        setProgress({ percent: 100, loaded: asset.size || 0, total: asset.size || 0 });
        setDownloadState(res.status === 'needs_permission' ? 'needs_permission' : 'installing');
      }
    } catch (err) {
      setDownloadState('error');
      setErrorMessage(err instanceof Error ? err.message : '下载失败，请检查网络后重试');
    }
  }, [plan, applyPwaRefresh]);

  const applyPendingWebBundle = useCallback(async () => {
    const plugin = getNativeUpdaterPlugin();
    if (!plugin) return;
    try {
      await plugin.reloadToPendingBundle();
    } catch (err) {
      setDownloadState('error');
      setErrorMessage(err instanceof Error ? err.message : '重启切换失败，请手动重新打开应用');
    }
  }, []);

  const retryInstallApk = useCallback(async () => {
    const plugin = getNativeUpdaterPlugin();
    if (!plugin) return;
    setErrorMessage(null);
    try {
      const res = await plugin.installDownloadedApk({ filePath: downloadedApkPathRef.current });
      setDownloadState(res.status === 'needs_permission' ? 'needs_permission' : 'installing');
    } catch (err) {
      setDownloadState('error');
      setErrorMessage(err instanceof Error ? err.message : '无法调起系统安装器');
    }
  }, []);

  const value = useMemo<UpdateContextValue>(
    () => ({
      checking,
      nativeInfo,
      latestManifest,
      plan,
      hasUpdate: Boolean(plan?.hasUpdate),
      modalOpen,
      pwaBannerVisible,
      pwaWaitingSw,
      downloadState,
      progress,
      errorMessage,
      checkForUpdates,
      openUpdateModal: () => {
        setErrorMessage(null);
        setModalOpen(true);
      },
      dismissModal,
      ignoreCurrentUpdate,
      startUpdate,
      applyPendingWebBundle,
      retryInstallApk,
      applyPwaRefresh,
      dismissPwaBanner: () => setPwaBannerVisible(false),
    }),
    [
      checking,
      nativeInfo,
      latestManifest,
      plan,
      modalOpen,
      pwaBannerVisible,
      pwaWaitingSw,
      downloadState,
      progress,
      errorMessage,
      checkForUpdates,
      dismissModal,
      ignoreCurrentUpdate,
      startUpdate,
      applyPendingWebBundle,
      retryInstallApk,
      applyPwaRefresh,
    ]
  );

  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export function useUpdater(): UpdateContextValue {
  const ctx = useContext(UpdateContext);
  if (!ctx) throw new Error('useUpdater must be used inside UpdateProvider');
  return ctx;
}
