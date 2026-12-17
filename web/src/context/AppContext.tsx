import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import {
  CURRENCY_NAMES,
  DEFAULT_RATES_TO_CNY,
  type AccountItem,
  type CategoryItem,
  type CurrencyCode,
  type FxRateMap,
  type HealthAlert,
  type LoanItem,
  type McpPendingAction,
  type PlannedExpenseItem,
  type SubscriptionItem,
  type ThemeId,
  type TransactionItem,
  type UserSettings,
} from '../../../shared/types';
import { createDemoBundle } from '../data/demoData';
import { convertCents, loadLocalWallpaper, PRESET_WALLPAPERS, saveLocalWallpaper } from '../utils/format';

export type ViewName = 'dashboard' | 'transactions' | 'accounts' | 'health' | 'data-center' | 'settings';
export type PeriodMode = 'week' | 'month' | 'year';
export type HealthCategory = 'plan' | 'sub' | 'loan';
export type TicketDetailTarget =
  | { kind: 'tx'; id: string }
  | { kind: 'plan'; id: string }
  | { kind: 'sub'; id: string }
  | { kind: 'loan'; id: string };

const LOCAL_STORAGE_KEY = 'moneybook_local_state_v1';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

interface PersistedState {
  accounts: AccountItem[];
  categories: CategoryItem[];
  transactions: TransactionItem[];
  trashedTransactions: TransactionItem[];
  plannedExpenses: PlannedExpenseItem[];
  trashedPlans: PlannedExpenseItem[];
  subscriptions: SubscriptionItem[];
  trashedSubscriptions: SubscriptionItem[];
  loans: LoanItem[];
  trashedLoans: LoanItem[];
  healthAlerts: HealthAlert[];
  settings: UserSettings;
  fxRates: FxRateMap;
}

function loadInitialBundle(): PersistedState {
  const fallback = createDemoBundle();
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.accounts) && Array.isArray(parsed.categories) && Array.isArray(parsed.transactions)) {
        return {
          accounts: parsed.accounts,
          categories: parsed.categories,
          transactions: parsed.transactions,
          trashedTransactions: Array.isArray(parsed.trashedTransactions) ? parsed.trashedTransactions : [],
          plannedExpenses: Array.isArray(parsed.plannedExpenses) ? parsed.plannedExpenses : fallback.plannedExpenses,
          trashedPlans: Array.isArray(parsed.trashedPlans) ? parsed.trashedPlans : [],
          subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : fallback.subscriptions,
          trashedSubscriptions: Array.isArray(parsed.trashedSubscriptions) ? parsed.trashedSubscriptions : [],
          loans: Array.isArray(parsed.loans) ? parsed.loans : fallback.loans,
          trashedLoans: Array.isArray(parsed.trashedLoans) ? parsed.trashedLoans : [],
          healthAlerts: Array.isArray(parsed.healthAlerts) ? parsed.healthAlerts : fallback.healthAlerts,
          settings: parsed.settings ? { ...fallback.settings, ...parsed.settings } : fallback.settings,
          fxRates: parsed.fxRates
            ? {
                ...parsed.fxRates,
                rates: { ...DEFAULT_RATES_TO_CNY, ...parsed.fxRates.rates },
              }
            : fallback.fxRates,
        };
      }
    }
  } catch {
    // fallback to default local seed
  }
  return {
    accounts: fallback.accounts,
    categories: fallback.categories,
    transactions: fallback.transactions,
    trashedTransactions: fallback.trashedTransactions,
    plannedExpenses: fallback.plannedExpenses,
    trashedPlans: [],
    subscriptions: fallback.subscriptions,
    trashedSubscriptions: [],
    loans: fallback.loans,
    trashedLoans: [],
    healthAlerts: fallback.healthAlerts,
    settings: fallback.settings,
    fxRates: fallback.fxRates,
  };
}

interface AppContextValue {
  // Always local-first mode (no login required)
  isDemoMode: boolean;

  // Core data
  accounts: AccountItem[];
  setAccounts: Dispatch<SetStateAction<AccountItem[]>>;
  categories: CategoryItem[];
  setCategories: Dispatch<SetStateAction<CategoryItem[]>>;
  transactions: TransactionItem[];
  setTransactions: Dispatch<SetStateAction<TransactionItem[]>>;
  trashedTransactions: TransactionItem[];
  setTrashedTransactions: Dispatch<SetStateAction<TransactionItem[]>>;
  plannedExpenses: PlannedExpenseItem[];
  setPlannedExpenses: Dispatch<SetStateAction<PlannedExpenseItem[]>>;
  trashedPlans: PlannedExpenseItem[];
  setTrashedPlans: Dispatch<SetStateAction<PlannedExpenseItem[]>>;
  subscriptions: SubscriptionItem[];
  setSubscriptions: Dispatch<SetStateAction<SubscriptionItem[]>>;
  trashedSubscriptions: SubscriptionItem[];
  setTrashedSubscriptions: Dispatch<SetStateAction<SubscriptionItem[]>>;
  loans: LoanItem[];
  setLoans: Dispatch<SetStateAction<LoanItem[]>>;
  trashedLoans: LoanItem[];
  setTrashedLoans: Dispatch<SetStateAction<LoanItem[]>>;
  healthAlerts: HealthAlert[];
  settings: UserSettings | null;
  setSettings: Dispatch<SetStateAction<UserSettings | null>>;
  fxRates: FxRateMap;
  setFxRates: Dispatch<SetStateAction<FxRateMap>>;
  displayCurrency: CurrencyCode;
  setDisplayCurrency: (code: CurrencyCode) => void;
  updateFxRate: (code: CurrencyCode, rateToCny: number) => void;
  resetFxRates: () => void;
  convertToDisplay: (cents: number, fromCurrency: CurrencyCode) => number;
  convertCnyToDisplay: (cnyCents: number) => number;
  mcpPendingActions: McpPendingAction[];
  refreshAll: () => Promise<void>;
  resetLocalData: () => void;

  // Navigation & period
  currentView: ViewName;
  setCurrentView: (v: ViewName) => void;
  healthCategory: HealthCategory;
  setHealthCategory: (cat: HealthCategory) => void;
  openHealthCategory: (cat: HealthCategory) => void;
  periodMode: PeriodMode;
  setPeriodMode: (m: PeriodMode) => void;
  year: number;
  month: number;
  selectedDay: number | null;
  setPeriod: (next: { year?: number; month?: number; selectedDay?: number | null; periodMode?: PeriodMode }) => void;
  stepPeriod: (delta: number) => void;

  // Appearance & privacy
  privacyMask: boolean;
  togglePrivacy: () => void;
  applyThemeLocal: (theme: ThemeId, persist?: boolean) => void;
  applyGlassLocal: (blur: number, opacity: number, persist?: boolean) => void;
  applyPresetWallpaper: (key: string) => Promise<void>;
  applyImageWallpaper: (dataUrl: string) => Promise<void>;
  clearWallpaper: () => Promise<void>;

  // Modals
  entryModal: {
    open: boolean;
    tab: 'manual' | 'vision' | 'chat';
    initialType?: 'expense' | 'income' | 'transfer';
    editTx?: TransactionItem | null;
    prefillTx?: Partial<TransactionItem> | null;
    returnToTicket?: TicketDetailTarget | null;
  };
  openEntryModal: (
    tab?: 'manual' | 'vision' | 'chat',
    initialType?: 'expense' | 'income' | 'transfer',
    editTx?: TransactionItem | null,
    prefillTx?: Partial<TransactionItem> | null,
    returnToTicket?: TicketDetailTarget | null
  ) => void;
  closeEntryModal: () => void;

  ticketDetail: TicketDetailTarget | null;
  openTicketDetail: (target: TicketDetailTarget) => void;
  closeTicketDetail: () => void;

  addAccountOpen: boolean;
  setAddAccountOpen: (open: boolean) => void;
  calibrateAccountTarget: AccountItem | null;
  setCalibrateAccountTarget: (acc: AccountItem | null) => void;

  planModal: {
    open: boolean;
    defaultDate?: string;
    editPlan?: PlannedExpenseItem | null;
    returnToTicket?: TicketDetailTarget | null;
  };
  openPlanModal: (
    defaultDate?: string,
    editPlan?: PlannedExpenseItem | null,
    returnToTicket?: TicketDetailTarget | null
  ) => void;
  closePlanModal: () => void;

  subModal: {
    open: boolean;
    defaultDate?: string;
    editSub?: SubscriptionItem | null;
    returnToTicket?: TicketDetailTarget | null;
  };
  openSubModal: (
    defaultDate?: string,
    editSub?: SubscriptionItem | null,
    returnToTicket?: TicketDetailTarget | null
  ) => void;
  closeSubModal: () => void;

  loanModal: {
    open: boolean;
    defaultDate?: string;
    editLoan?: LoanItem | null;
    returnToTicket?: TicketDetailTarget | null;
  };
  openLoanModal: (
    defaultDate?: string,
    editLoan?: LoanItem | null,
    returnToTicket?: TicketDetailTarget | null
  ) => void;
  closeLoanModal: () => void;

  csvModal: { open: boolean; platform: 'wechat' | 'alipay' | 'generic' };
  openCsvModal: (platform: 'wechat' | 'alipay' | 'generic') => void;
  closeCsvModal: () => void;

  // Toasts
  toasts: ToastItem[];
  showToast: (message: string, type?: ToastItem['type']) => void;
}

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
  const [healthAlerts, setHealthAlerts] = useState<HealthAlert[]>(init.healthAlerts);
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
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [privacyMask, setPrivacyMask] = useState(false);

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

  const applyWallpaperDom = useCallback((wp: { kind: 'preset' | 'image'; data: string } | null) => {
    const wall = document.getElementById('app-wallpaper');
    const overlay = document.getElementById('app-wallpaper-overlay');
    if (!wall || !overlay) return;
    if (!wp) {
      wall.style.backgroundImage = '';
      overlay.style.background = 'transparent';
    } else if (wp.kind === 'preset') {
      wall.style.backgroundImage = PRESET_WALLPAPERS[wp.data] || '';
      overlay.style.background = 'rgba(15, 23, 42, 0.08)';
    } else {
      wall.style.backgroundImage = `url(${wp.data})`;
      overlay.style.background = 'rgba(15, 23, 42, 0.22)';
    }
  }, []);

  // Apply initial theme & wallpaper
  useEffect(() => {
    void loadLocalWallpaper().then(applyWallpaperDom);
    if (init.settings) {
      document.documentElement.setAttribute('data-theme', init.settings.theme);
      document.documentElement.style.setProperty('--glass-blur', `${init.settings.glassBlur}px`);
      document.documentElement.style.setProperty('--card-alpha', (init.settings.cardOpacity / 100).toFixed(2));
    }
  }, [applyWallpaperDom, init.settings]);

  // Auto-persist all local ledger data to localStorage
  useEffect(() => {
    if (!settings) return;
    try {
      const payload: PersistedState = {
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
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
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
      const wp = { kind: 'preset' as const, data: key };
      applyWallpaperDom(wp);
      await saveLocalWallpaper(wp);
      showToast('已应用渐变背景壁纸', 'success');
    },
    [applyWallpaperDom, showToast]
  );

  const applyImageWallpaper = useCallback(
    async (dataUrl: string) => {
      const wp = { kind: 'image' as const, data: dataUrl };
      applyWallpaperDom(wp);
      await saveLocalWallpaper(wp);
      showToast('已保存本地壁纸（仅存于当前浏览器）', 'success');
    },
    [applyWallpaperDom, showToast]
  );

  const clearWallpaper = useCallback(async () => {
    applyWallpaperDom(null);
    await saveLocalWallpaper(null);
    showToast('已恢复主题默认背景', 'info');
  }, [applyWallpaperDom, showToast]);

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
    setHealthAlerts(fresh.healthAlerts);
    setSettings(fresh.settings);
    setFxRates(fresh.fxRates);
    document.documentElement.setAttribute('data-theme', fresh.settings.theme);
    document.documentElement.style.setProperty('--glass-blur', `${fresh.settings.glassBlur}px`);
    document.documentElement.style.setProperty('--card-alpha', (fresh.settings.cardOpacity / 100).toFixed(2));
    showToast('已重置为初始示例账本', 'info');
  }, [showToast]);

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
        const curDay = selectedDay || new Date().getDate();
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
    setHealthCategory(cat);
    setCurrentView('health');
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
        currentView,
        setCurrentView,
        healthCategory,
        setHealthCategory,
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
