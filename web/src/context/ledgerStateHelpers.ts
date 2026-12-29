import type { Dispatch, SetStateAction } from 'react';
import {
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
import type { LocalWallpaper } from '../utils/wallpaper';

export type ViewName = 'dashboard' | 'transactions' | 'accounts' | 'health' | 'data-center' | 'settings';
export type PeriodMode = 'week' | 'month' | 'year';
export type HealthCategory = 'plan' | 'sub' | 'loan';
export type TicketDetailTarget =
  | { kind: 'tx'; id: string }
  | { kind: 'plan'; id: string }
  | { kind: 'sub'; id: string }
  | { kind: 'loan'; id: string };

export const LOCAL_STORAGE_KEY = 'moneybook_local_state_v1';

export function applyThemeCssVars(s: Pick<UserSettings, 'theme' | 'glassBlur' | 'cardOpacity'>): void {
  document.documentElement.setAttribute('data-theme', s.theme);
  document.documentElement.style.setProperty('--glass-blur', `${s.glassBlur}px`);
  document.documentElement.style.setProperty('--card-alpha', (s.cardOpacity / 100).toFixed(2));
}

export function savePersistedLedgerState(payload: PersistedState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

export interface PersistedState {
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

export function loadInitialBundle(): PersistedState {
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

export interface AppContextValue {
  isDemoMode: boolean;
  hasDemoData: boolean;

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
  clearToCleanLedger: () => void;
  restoreLedgerFromJsonFile: (file: File) => Promise<boolean>;

  currentView: ViewName;
  setCurrentView: (v: ViewName) => void;
  healthCategory: HealthCategory;
  setHealthCategory: (cat: HealthCategory) => void;
  healthNavNonce: number;
  consumePendingHealthCategory: () => HealthCategory | null;
  openHealthCategory: (cat: HealthCategory) => void;
  periodMode: PeriodMode;
  setPeriodMode: (m: PeriodMode) => void;
  year: number;
  month: number;
  selectedDay: number | null;
  setPeriod: (next: { year?: number; month?: number; selectedDay?: number | null; periodMode?: PeriodMode }) => void;
  stepPeriod: (delta: number) => void;

  privacyMask: boolean;
  togglePrivacy: () => void;
  activeWallpaper: LocalWallpaper | null;
  applyThemeLocal: (theme: ThemeId, persist?: boolean) => void;
  applyGlassLocal: (blur: number, opacity: number, persist?: boolean) => void;
  applyPresetWallpaper: (key: string) => Promise<void>;
  applyImageWallpaper: (dataUrl: string) => Promise<void>;
  clearWallpaper: () => Promise<void>;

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

  toasts: ToastItem[];
  showToast: (message: string, type?: ToastItem['type']) => void;
}
