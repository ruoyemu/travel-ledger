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
import {
  CURRENCY_NAMES,
  DEFAULT_RATES_TO_CNY,
  type AccountItem,
  type CategoryItem,
  type CurrencyCode,
  type FxRateMap,
  type LoanItem,
  type McpPendingAction,
  type PlannedExpenseItem,
  type SubscriptionItem,
  type ThemeId,
  type TransactionItem,
  type UserSettings,
} from '../../../shared/types';
import { createCleanBundle, createDemoBundle, hasDemoSampleData } from '../data/demoData';
import { convertCents, loadLocalWallpaper, saveLocalWallpaper, todayIso } from '../utils/format';
import { applyWallpaperToDom, type LocalWallpaper } from '../utils/wallpaper';
import { readAndParseLedgerBackupFile } from '../utils/ledgerBackup';
import { clampDayInMonth, computeLocalHealthAlerts } from '../utils/ledgerMath';
import {
  applyThemeCssVars,
  LOCAL_STORAGE_KEY,
  loadInitialBundle,
  savePersistedLedgerState,
  type AppContextValue,
  type HealthCategory,
  type PeriodMode,
  type PersistedState,
  type TicketDetailTarget,
  type ToastItem,
  type ViewName,
} from './ledgerStateHelpers';

export type { HealthCategory, PeriodMode, TicketDetailTarget, ToastItem, ViewName };

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const now = new Date();
  const initialRef = useRef<PersistedState | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialBundle();
  }
  const init = initialRef.current;

  const [accounts, setAccounts] = useState<AccountItem[]>(init.accounts);
  const [categories, setCategories] = useState<CategoryItem[]>(init.categories);
  const [transactions, setTransactions] = useState<TransactionItem[]>(init.transactions);
  const [trashedTransactions, setTrashedTransactions] = useState<TransactionItem[]>(init.trashedTransactions);
  const [plannedExpenses, setPlannedExpenses] = useState<PlannedExpenseItem[]>(init.plannedExpenses);
  const [trashedPlans, setTrashedPlans] = useState<PlannedExpenseItem[]>(init.trashedPlans);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>(init.subscriptions);
  const [trashedSubscriptions, setTrashedSubscriptions] = useState<SubscriptionItem[]>(init.trashedSubscriptions);
  const [loans, setLoans] = useState<LoanItem[]>(init.loans);
  const [trashedLoans, setTrashedLoans] = useState<LoanItem[]>(init.trashedLoans);
  const [settings, setSettings] = useState<UserSettings | null>(init.settings);
  const [fxRates, setFxRates] = useState<FxRateMap>(() =>
    init.fxRates
      ? {
          ...init.fxRates,
          rates: { ...DEFAULT_RATES_TO_CNY, ...init.fxRates.rates },
        }
      : {
          rates: { ...DEFAULT_RATES_TO_CNY },
          updatedAt: now.toISOString(),
          source: 'default',
        }
  );
  const displayCurrency: CurrencyCode = settings?.baseCurrency || 'CNY';
  const [mcpPendingActions] = useState<McpPendingAction[]>([]);

  const [currentView, setCurrentView] = useState<ViewName>('dashboard');
  const [healthCategory, setHealthCategory] = useState<HealthCategory>('plan');
  const [healthNavNonce, setHealthNavNonce] = useState(0);
  const pendingHealthCategoryRef = useRef<HealthCategory | null>(null);
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [privacyMask, setPrivacyMask] = useState(false);
  const [activeWallpaper, setActiveWallpaper] = useState<LocalWallpaper | null>(null);

  const [entryModal, setEntryModal] = useState<{
    open: boolean;
    tab: 'manual' | 'vision' | 'chat';
    initialType?: 'expense' | 'income' | 'transfer';
    editTx?: TransactionItem | null;
    prefillTx?: Partial<TransactionItem> | null;
    returnToTicket?: TicketDetailTarget | null;
  }>({ open: false, tab: 'manual', editTx: null, prefillTx: null, returnToTicket: null });

  const [ticketDetail, setTicketDetail] = useState<TicketDetailTarget | null>(null);
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [calibrateAccountTarget, setCalibrateAccountTarget] = useState<AccountItem | null>(null);
  const [planModal, setPlanModal] = useState<{
    open: boolean;
    defaultDate?: string;
    editPlan?: PlannedExpenseItem | null;
    returnToTicket?: TicketDetailTarget | null;
  }>({ open: false });
  const [subModal, setSubModal] = useState<{
    open: boolean;
    defaultDate?: string;
    editSub?: SubscriptionItem | null;
    returnToTicket?: TicketDetailTarget | null;
  }>({ open: false });
  const [loanModal, setLoanModal] = useState<{
    open: boolean;
    defaultDate?: string;
    editLoan?: LoanItem | null;
    returnToTicket?: TicketDetailTarget | null;
  }>({ open: false });
  const [csvModal, setCsvModal] = useState<{ open: boolean; platform: 'wechat' | 'alipay' | 'generic' }>({
    open: false,
    platform: 'wechat',
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const isDemoMode = true;
  const hasDemoData = useMemo(
    () => hasDemoSampleData({ transactions, plannedExpenses, subscriptions, loans }),
    [transactions, plannedExpenses, subscriptions, loans]
  );
  const healthAlerts = useMemo(
    () => computeLocalHealthAlerts(transactions, subscriptions, todayIso()),
    [transactions, subscriptions]
  );

  const showToast = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const setDisplayCurrency = useCallback(
    (code: CurrencyCode) => {
      setSettings((prev) => (prev ? { ...prev, baseCurrency: code } : prev));
      showToast(`已切换显示货币为 ${CURRENCY_NAMES[code]} (${code})`, 'success');
    },
    [showToast]
  );

  const updateFxRate = useCallback((code: CurrencyCode, rateToCny: number) => {
    if (code === 'CNY' || !Number.isFinite(rateToCny) || rateToCny <= 0) return;
    setFxRates((prev) => ({
      rates: { ...DEFAULT_RATES_TO_CNY, ...prev.rates, [code]: rateToCny },
      updatedAt: new Date().toISOString(),
      source: 'custom',
    }));
  }, []);

  const resetFxRates = useCallback(() => {
    setFxRates({
      rates: { ...DEFAULT_RATES_TO_CNY },
      updatedAt: new Date().toISOString(),
      source: 'default',
    });
    showToast('已恢复默认参考汇率', 'info');
  }, [showToast]);

  const convertToDisplay = useCallback(
    (cents: number, fromCurrency: CurrencyCode) =>
      convertCents(cents, fromCurrency, displayCurrency, fxRates.rates),
    [displayCurrency, fxRates.rates]
  );

  const convertCnyToDisplay = useCallback(
    (cnyCents: number) => convertCents(cnyCents, 'CNY', displayCurrency, fxRates.rates),
    [displayCurrency, fxRates.rates]
  );

  const didHydrateRef = useRef(false);

  useEffect(() => {
    if (init.settings) applyThemeCssVars(init.settings);
    let mounted = true;
    const raf = window.requestAnimationFrame(() => {
      void loadLocalWallpaper().then((wp) => {
        if (!mounted) return;
        setActiveWallpaper(wp);
        applyWallpaperToDom(wp);
      });
    });
    return () => {
      mounted = false;
      window.cancelAnimationFrame(raf);
    };
  }, [init.settings]);

  useEffect(() => {
    if (!settings) return;
    if (!didHydrateRef.current) {
      didHydrateRef.current = true;
      return;
    }
    savePersistedLedgerState({
      accounts,
      categories,
      transactions,
      trashedTransactions,
      plannedExpenses,
      trashedPlans,
      subscriptions,
      trashedSubscriptions,
      loans,
      trashedLoans,
      healthAlerts,
      settings,
      fxRates,
    });
  }, [
    accounts,
    categories,
    transactions,
    trashedTransactions,
    plannedExpenses,
    trashedPlans,
    subscriptions,
    trashedSubscriptions,
    loans,
    trashedLoans,
    healthAlerts,
    settings,
    fxRates,
  ]);

  const applyThemeLocal = useCallback((theme: ThemeId) => {
    document.documentElement.setAttribute('data-theme', theme);
    setSettings((prev) => (prev ? { ...prev, theme } : prev));
  }, []);

  const applyGlassLocal = useCallback((blur: number, opacity: number) => {
    document.documentElement.style.setProperty('--glass-blur', `${blur}px`);
    document.documentElement.style.setProperty('--card-alpha', (opacity / 100).toFixed(2));
    setSettings((prev) => (prev ? { ...prev, glassBlur: blur, cardOpacity: opacity } : prev));
  }, []);

  const applyPresetWallpaper = useCallback(
    async (key: string) => {
      const wp: LocalWallpaper = { kind: 'preset', data: key };
      setActiveWallpaper(wp);
      applyWallpaperToDom(wp);
      if ((settings?.cardOpacity ?? 96) > 84) {
        document.documentElement.style.setProperty('--card-alpha', '0.82');
        setSettings((prev) => (prev ? { ...prev, cardOpacity: 82 } : prev));
      }
      const saved = await saveLocalWallpaper(wp);
      if (saved) showToast('已应用渐变背景壁纸', 'success');
      else showToast('渐变壁纸已生效，但本地持久存储受限，刷新后可能无法保留', 'warning');
    },
    [settings?.cardOpacity, showToast]
  );

  const applyImageWallpaper = useCallback(
    async (dataUrl: string) => {
      const wp: LocalWallpaper = { kind: 'image', data: dataUrl };
      setActiveWallpaper(wp);
      applyWallpaperToDom(wp);
      if ((settings?.cardOpacity ?? 96) > 84) {
        document.documentElement.style.setProperty('--card-alpha', '0.82');
        setSettings((prev) => (prev ? { ...prev, cardOpacity: 82 } : prev));
      }
      const saved = await saveLocalWallpaper(wp);
      if (saved) showToast('已应用自定义背景壁纸', 'success');
      else showToast('壁纸已生效，但本地存储空间受限，刷新后可能无法保留', 'warning');
    },
    [settings?.cardOpacity, showToast]
  );

  const clearWallpaper = useCallback(async () => {
    setActiveWallpaper(null);
    applyWallpaperToDom(null);
    const defaultBlur = settings?.theme === 'aurora' ? 16 : 14;
    const defaultOpacity = settings?.theme === 'aurora' ? 72 : 96;
    document.documentElement.style.setProperty('--glass-blur', `${defaultBlur}px`);
    document.documentElement.style.setProperty('--card-alpha', (defaultOpacity / 100).toFixed(2));
    setSettings((prev) =>
      prev ? { ...prev, glassBlur: defaultBlur, cardOpacity: defaultOpacity } : prev
    );
    await saveLocalWallpaper(null);
    showToast('已恢复主题默认背景', 'info');
  }, [settings?.theme, showToast]);

  const refreshAll = useCallback(async () => {
    // Local-first mode: state is already reactive and auto-persisted
  }, []);

  const resetLocalData = useCallback(() => {
    const fresh = createDemoBundle();
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    setAccounts(fresh.accounts);
    setCategories(fresh.categories);
    setTransactions(fresh.transactions);
    setTrashedTransactions(fresh.trashedTransactions);
    setPlannedExpenses(fresh.plannedExpenses);
    setTrashedPlans([]);
    setSubscriptions(fresh.subscriptions);
    setTrashedSubscriptions([]);
    setLoans(fresh.loans);
    setTrashedLoans([]);
    setSettings(fresh.settings);
    setFxRates(fresh.fxRates);
    setActiveWallpaper(null);
    applyWallpaperToDom(null);
    void saveLocalWallpaper(null);
    applyThemeCssVars(fresh.settings);
    showToast('已恢复为示例体验账簿', 'info');
  }, [showToast]);

  const clearToCleanLedger = useCallback(() => {
    const clean = createCleanBundle(settings, fxRates);
    setAccounts(clean.accounts);
    setCategories(clean.categories);
    setTransactions([]);
    setTrashedTransactions([]);
    setPlannedExpenses([]);
    setTrashedPlans([]);
    setSubscriptions([]);
    setTrashedSubscriptions([]);
    setLoans([]);
    setTrashedLoans([]);
    setSettings(clean.settings);
    setFxRates(clean.fxRates);
    showToast('已清空示例数据，你的专属空白账簿已就绪！', 'success');
  }, [settings, fxRates, showToast]);

  const restoreLedgerFromJsonFile = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const parsed = await readAndParseLedgerBackupFile(file, () =>
          window.prompt('检测到加密备份包，请输入备份口令以解密：')
        );
        if (!parsed) return false;
        if (!window.confirm('导入快照将会替换您当前的全部账单、账户和行程数据，确定继续吗？')) {
          return false;
        }
        setAccounts(parsed.accounts);
        if (parsed.categories) setCategories(parsed.categories);
        setTransactions(parsed.transactions);
        setPlannedExpenses(parsed.plannedExpenses ?? []);
        setSubscriptions(parsed.subscriptions ?? []);
        setLoans(parsed.loans ?? []);
        setTrashedTransactions([]);
        setTrashedPlans([]);
        setTrashedSubscriptions([]);
        setTrashedLoans([]);
        if (parsed.fxRates) {
          setFxRates({
            ...parsed.fxRates,
            rates: { ...DEFAULT_RATES_TO_CNY, ...parsed.fxRates.rates },
          });
        }
        showToast(`已成功恢复 ${parsed.accounts.length} 个账户、${parsed.transactions.length} 笔账单`, 'success');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : '恢复快照失败', 'error');
        return false;
      }
    },
    [showToast]
  );

  const setPeriod = useCallback(
    (next: { year?: number; month?: number; selectedDay?: number | null; periodMode?: PeriodMode }) => {
      if (next.year !== undefined) setYear(next.year);
      if (next.month !== undefined) setMonth(next.month);
      if (next.selectedDay !== undefined) setSelectedDay(next.selectedDay);
      if (next.periodMode !== undefined) setPeriodMode(next.periodMode);
    },
    []
  );

  const stepPeriod = useCallback(
    (delta: number) => {
      if (periodMode === 'year') {
        setYear((y) => y + delta);
      } else if (periodMode === 'week') {
        const curDay = clampDayInMonth(year, month, selectedDay || new Date().getDate());
        const d = new Date(year, month - 1, curDay + delta * 7);
        setYear(d.getFullYear());
        setMonth(d.getMonth() + 1);
        setSelectedDay(d.getDate());
      } else {
        const d = new Date(year, month - 1 + delta, 1);
        setYear(d.getFullYear());
        setMonth(d.getMonth() + 1);
      }
    },
    [periodMode, year, month, selectedDay]
  );

  const openHealthCategory = useCallback((cat: HealthCategory) => {
    pendingHealthCategoryRef.current = cat;
    setHealthCategory(cat);
    setHealthNavNonce((n) => n + 1);
    setCurrentView('health');
  }, []);

  const consumePendingHealthCategory = useCallback(() => {
    const pending = pendingHealthCategoryRef.current;
    pendingHealthCategoryRef.current = null;
    return pending;
  }, []);

  const togglePrivacy = useCallback(() => {
    setPrivacyMask((prev) => {
      const next = !prev;
      showToast(next ? '已开启全局防偷窥，金额已隐藏' : '已恢复显示全部金额', 'info');
      return next;
    });
  }, [showToast]);

  return (
    <AppContext.Provider
      value={{
        isDemoMode,
        hasDemoData,
        accounts,
        setAccounts,
        categories,
        setCategories,
        transactions,
        setTransactions,
        trashedTransactions,
        setTrashedTransactions,
        plannedExpenses,
        setPlannedExpenses,
        trashedPlans,
        setTrashedPlans,
        subscriptions,
        setSubscriptions,
        trashedSubscriptions,
        setTrashedSubscriptions,
        loans,
        setLoans,
        trashedLoans,
        setTrashedLoans,
        healthAlerts,
        settings,
        setSettings,
        fxRates,
        setFxRates,
        displayCurrency,
        setDisplayCurrency,
        updateFxRate,
        resetFxRates,
        convertToDisplay,
        convertCnyToDisplay,
        mcpPendingActions,
        refreshAll,
        resetLocalData,
        clearToCleanLedger,
        restoreLedgerFromJsonFile,
        currentView,
        setCurrentView,
        healthCategory,
        setHealthCategory,
        healthNavNonce,
        consumePendingHealthCategory,
        openHealthCategory,
        periodMode,
        setPeriodMode,
        year,
        month,
        selectedDay,
        setPeriod,
        stepPeriod,
        privacyMask,
        togglePrivacy,
        activeWallpaper,
        applyThemeLocal,
        applyGlassLocal,
        applyPresetWallpaper,
        applyImageWallpaper,
        clearWallpaper,
        entryModal,
        openEntryModal: (tab = 'manual', initialType, editTx = null, prefillTx = null, returnToTicket = null) =>
          setEntryModal({ open: true, tab, initialType, editTx, prefillTx, returnToTicket }),
        closeEntryModal: () => {
          const backTarget = entryModal.returnToTicket || null;
          setEntryModal((prev) => ({ ...prev, open: false, editTx: null, prefillTx: null, returnToTicket: null }));
          if (backTarget) setTicketDetail(backTarget);
        },
        ticketDetail,
        openTicketDetail: (target) => setTicketDetail(target),
        closeTicketDetail: () => setTicketDetail(null),
        addAccountOpen,
        setAddAccountOpen,
        calibrateAccountTarget,
        setCalibrateAccountTarget,
        planModal,
        openPlanModal: (defaultDate, editPlan = null, returnToTicket = null) =>
          setPlanModal({ open: true, defaultDate, editPlan, returnToTicket }),
        closePlanModal: () => {
          const backTarget = planModal.returnToTicket || null;
          setPlanModal({ open: false, editPlan: null, returnToTicket: null });
          if (backTarget) setTicketDetail(backTarget);
        },
        subModal,
        openSubModal: (defaultDate, editSub = null, returnToTicket = null) =>
          setSubModal({ open: true, defaultDate, editSub, returnToTicket }),
        closeSubModal: () => {
          const backTarget = subModal.returnToTicket || null;
          setSubModal({ open: false, editSub: null, returnToTicket: null });
          if (backTarget) setTicketDetail(backTarget);
        },
        loanModal,
        openLoanModal: (defaultDate, editLoan = null, returnToTicket = null) =>
          setLoanModal({ open: true, defaultDate, editLoan, returnToTicket }),
        closeLoanModal: () => {
          const backTarget = loanModal.returnToTicket || null;
          setLoanModal({ open: false, editLoan: null, returnToTicket: null });
          if (backTarget) setTicketDetail(backTarget);
        },
        csvModal,
        openCsvModal: (platform) => setCsvModal({ open: true, platform }),
        closeCsvModal: () => setCsvModal((prev) => ({ ...prev, open: false })),
        toasts,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
