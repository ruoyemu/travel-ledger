export type CurrencyCode = 'CNY' | 'USD' | 'EUR' | 'JPY' | 'HKD' | 'GBP' | 'KRW' | 'USDT';

export type TransactionType = 'expense' | 'income' | 'transfer';
export type TransactionSource = 'manual' | 'ai_vision' | 'ai_chat' | 'csv_import' | 'mcp' | 'calibration';
export type AccountType = '银行卡' | '电子钱包' | '现金' | '外币账户' | '数字资产';
export type SubscriptionCycle = '每月' | '每季' | '每年';
export type LoanDirection = 'lend' | 'borrow';
export type ThemeId = 'mist' | 'obsidian' | 'latte' | 'aurora' | 'sakura';
export type McpMode = 'confirm' | 'direct';
export type WebhookProvider = 'none' | 'bark' | 'feishu' | 'wecom' | 'telegram' | 'generic';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  baseCurrency: CurrencyCode;
  monthlyBudgetCents: number;
  createdAt: string;
}

export interface CategoryItem {
  id: string;
  type: 'expense' | 'income';
  name: string;
  icon: string;
  color: string;
  budgetCents: number;
  sortOrder: number;
  isDefault: boolean;
}

export interface AccountItem {
  id: string;
  name: string;
  type: AccountType;
  currency: CurrencyCode;
  balanceCents: number;
  initialBalanceCents: number;
  color: string;
  icon: string;
  hidden: boolean;
  updatedAt: string;
}

export interface TransactionItem {
  id: string;
  type: TransactionType;
  categoryId: string | null;
  accountId: string;
  toAccountId: string | null;
  currency: CurrencyCode;
  amountCents: number; // Original currency cents; negative if expense refund offset
  fxRateToBase: number;
  baseAmountCents: number; // Snapshot in base currency (CNY) cents
  toCurrency: CurrencyCode | null;
  toAmountCents: number | null;
  isRefund: boolean;
  date: string; // YYYY-MM-DD
  note: string;
  source: TransactionSource;
  flagged: string | null;
  deletedAt: string | null;
  createdAt: string;
}

export interface PlannedExpenseItem {
  id: string;
  title: string;
  amountCents: number;
  currency: CurrencyCode;
  targetDate: string; // YYYY-MM-DD
  remindTime: string; // HH:mm
  accountId: string | null;
  categoryId: string | null;
  note: string;
  done: boolean;
  notifiedAt: string | null;
  linkedTxId?: string | null;
  deletedAt?: string | null;
}

export interface SubscriptionItem {
  id: string;
  name: string;
  amountCents: number;
  currency: CurrencyCode;
  cycle: SubscriptionCycle;
  nextDate: string; // YYYY-MM-DD
  accountId: string | null;
  color: string;
  active: boolean;
  lastNotifiedDate: string | null;
  paidCycleDate?: string | null;
  linkedTxId?: string | null;
  deletedAt?: string | null;
}

export interface LoanItem {
  id: string;
  person: string;
  direction: LoanDirection;
  amountCents: number;
  currency: CurrencyCode;
  accountId: string;
  date: string; // YYYY-MM-DD
  note: string;
  settled: boolean;
  settledAt: string | null;
  deletedAt?: string | null;
}

export interface UserSettings {
  theme: ThemeId;
  glassBlur: number;
  cardOpacity: number;
  baseCurrency?: CurrencyCode;
  monthlyBudgetCents: number;
  aiBaseUrl: string;
  aiModel: string;
  hasAiApiKey: boolean;
  aiApiKeyHint: string;
  aiDedupEnabled: boolean;
  aiPrivacyMode: boolean;
  mcpMode: McpMode;
  mcpToken: string;
  webhookProvider: WebhookProvider;
  webhookUrl: string;
  webhookExtra: string; // e.g. Telegram chat_id
  webhookEnabled: boolean;
}

export interface McpPendingAction {
  id: string;
  toolName: string;
  summary: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface HealthAlert {
  id: string;
  kind: 'duplicate' | 'large_expense' | 'sub_due';
  severity: 'amber' | 'rose' | 'indigo';
  title: string;
  detail: string;
  targetView: 'transactions' | 'health';
}

export interface FxRateMap {
  rates: Record<CurrencyCode, number>;
  updatedAt: string;
  source: string;
}

export interface CsvImportCandidate {
  tempId: string;
  date: string;
  type: TransactionType;
  amountCents: number;
  currency: CurrencyCode;
  categoryId: string;
  accountId: string;
  toAccountId?: string | null;
  merchant: string;
  note: string;
  isDuplicate: boolean;
  isInternalTransfer: boolean;
  isNeutral: boolean;
  selected: boolean;
  needsAiCategory: boolean;
}

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  CNY: '¥',
  USD: '$',
  EUR: '€',
  JPY: 'JP¥',
  HKD: 'HK$',
  GBP: '£',
  KRW: '₩',
  USDT: '₮',
};

export const CURRENCY_NAMES: Record<CurrencyCode, string> = {
  CNY: '人民币',
  USD: '美元',
  EUR: '欧元',
  JPY: '日元',
  HKD: '港币',
  GBP: '英镑',
  KRW: '韩元',
  USDT: '泰达币',
};

export const CURRENCY_LIST: Array<{ code: CurrencyCode; name: string; symbol: string }> = [
  { code: 'CNY', name: '人民币', symbol: '¥' },
  { code: 'USD', name: '美元', symbol: '$' },
  { code: 'EUR', name: '欧元', symbol: '€' },
  { code: 'JPY', name: '日元', symbol: 'JP¥' },
  { code: 'HKD', name: '港币', symbol: 'HK$' },
  { code: 'GBP', name: '英镑', symbol: '£' },
  { code: 'KRW', name: '韩元', symbol: '₩' },
  { code: 'USDT', name: '泰达币', symbol: '₮' },
];

export const DEFAULT_RATES_TO_CNY: Record<CurrencyCode, number> = {
  CNY: 1,
  USD: 7.24,
  EUR: 7.85,
  JPY: 0.048,
  HKD: 0.93,
  GBP: 9.18,
  KRW: 0.0052,
  USDT: 7.25,
};
