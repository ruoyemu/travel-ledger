import type {
  AccountItem,
  CategoryItem,
  CsvImportCandidate,
  CurrencyCode,
  FxRateMap,
  HealthAlert,
  LoanItem,
  McpPendingAction,
  PlannedExpenseItem,
  SubscriptionItem,
  TransactionItem,
  UserProfile,
  UserSettings,
} from '../../../shared/types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const isFormData = init?.body instanceof FormData;
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  authStatus: () =>
    request<{ authenticated: boolean; allowRegistration: boolean; hasUsers?: boolean; user: UserProfile | null }>('/api/auth/status'),
  register: (payload: { email: string; password: string; displayName?: string }) =>
    request<{ user: UserProfile }>('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    request<{ user: UserProfile }>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/password', { method: 'POST', body: JSON.stringify(payload) }),

  // Accounts
  getAccounts: () => request<{ accounts: AccountItem[] }>('/api/accounts'),
  createAccount: (payload: {
    name: string;
    type: AccountItem['type'];
    currency: AccountItem['currency'];
    balanceCents: number;
  }) => request<{ account: AccountItem }>('/api/accounts', { method: 'POST', body: JSON.stringify(payload) }),
  updateAccount: (id: string, payload: { name?: string; hidden?: boolean; color?: string }) =>
    request<{ account: AccountItem }>(`/api/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  calibrateAccount: (id: string, targetBalanceCents: number) =>
    request<{ account: AccountItem }>(`/api/accounts/${id}/calibrate`, {
      method: 'POST',
      body: JSON.stringify({ targetBalanceCents }),
    }),
  toggleAllAccountsMask: () =>
    request<{ hidden: boolean; accounts: AccountItem[] }>('/api/accounts/toggle-all-mask', { method: 'POST' }),
  deleteAccount: (id: string) => request<{ ok: boolean }>(`/api/accounts/${id}`, { method: 'DELETE' }),

  // Categories
  getCategories: () => request<{ categories: CategoryItem[] }>('/api/categories'),
  createCategory: (payload: { type: 'expense' | 'income'; name: string; icon: string; color: string; budgetCents?: number }) =>
    request<{ category: CategoryItem }>('/api/categories', { method: 'POST', body: JSON.stringify(payload) }),
  updateCategory: (id: string, payload: { name?: string; icon?: string; color?: string; budgetCents?: number }) =>
    request<{ category: CategoryItem }>(`/api/categories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteCategory: (id: string) => request<{ ok: boolean }>(`/api/categories/${id}`, { method: 'DELETE' }),

  // Transactions
  getTransactions: () =>
    request<{ transactions: TransactionItem[]; trashedTransactions: TransactionItem[] }>('/api/transactions'),
  getHealthAlerts: () => request<{ alerts: HealthAlert[] }>('/api/transactions/health'),
  createTransaction: (payload: Record<string, unknown>) =>
    request<{ transaction: TransactionItem }>('/api/transactions', { method: 'POST', body: JSON.stringify(payload) }),
  batchCreateTransactions: (items: Array<Record<string, unknown>>) =>
    request<{ count: number; transactions: TransactionItem[] }>('/api/transactions/batch', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
  updateTransaction: (id: string, payload: Record<string, unknown>) =>
    request<{ transaction: TransactionItem }>(`/api/transactions/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  softDeleteTransaction: (id: string) => request<{ ok: boolean }>(`/api/transactions/${id}`, { method: 'DELETE' }),
  restoreTransaction: (id: string) =>
    request<{ transaction: TransactionItem }>(`/api/transactions/${id}/restore`, { method: 'POST' }),
  restoreAllTrash: () => request<{ restored: number }>('/api/transactions/trash/restore-all', { method: 'POST' }),
  permanentDeleteTransaction: (id: string) =>
    request<{ ok: boolean }>(`/api/transactions/${id}/permanent`, { method: 'DELETE' }),
  emptyTrash: () => request<{ deleted: number }>('/api/transactions/trash/empty', { method: 'DELETE' }),

  // Schedules
  getSchedules: () =>
    request<{
      plannedExpenses: PlannedExpenseItem[];
      subscriptions: SubscriptionItem[];
      loans: LoanItem[];
      trashedPlans?: PlannedExpenseItem[];
      trashedSubscriptions?: SubscriptionItem[];
      trashedLoans?: LoanItem[];
    }>('/api/schedules/all'),
  createPlan: (payload: Record<string, unknown>) =>
    request<{ plan: PlannedExpenseItem }>('/api/schedules/plans', { method: 'POST', body: JSON.stringify(payload) }),
  updatePlan: (id: string, payload: Record<string, unknown>) =>
    request<{ plan: PlannedExpenseItem }>(`/api/schedules/plans/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  executePlan: (id: string) =>
    request<{ ok: boolean; transaction: TransactionItem }>(`/api/schedules/plans/${id}/execute`, { method: 'POST' }),
  undoPlan: (id: string) =>
    request<{ ok: boolean }>(`/api/schedules/plans/${id}/undo`, { method: 'POST' }),
  deletePlan: (id: string) => request<{ ok: boolean }>(`/api/schedules/plans/${id}`, { method: 'DELETE' }),
  createSubscription: (payload: Record<string, unknown>) =>
    request<{ subscription: SubscriptionItem }>('/api/schedules/subscriptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSubscription: (id: string, payload: Record<string, unknown>) =>
    request<{ subscription: SubscriptionItem }>(`/api/schedules/subscriptions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  recordSubscription: (id: string) =>
    request<{ subscription: SubscriptionItem; transaction: TransactionItem }>(
      `/api/schedules/subscriptions/${id}/record`,
      { method: 'POST' }
    ),
  deleteSubscription: (id: string) =>
    request<{ ok: boolean }>(`/api/schedules/subscriptions/${id}`, { method: 'DELETE' }),
  createLoan: (payload: Record<string, unknown>) =>
    request<{ loan: LoanItem }>('/api/schedules/loans', { method: 'POST', body: JSON.stringify(payload) }),
  updateLoan: (id: string, payload: Record<string, unknown>) =>
    request<{ loan: LoanItem }>(`/api/schedules/loans/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  toggleSettleLoan: (id: string) =>
    request<{ loan: LoanItem }>(`/api/schedules/loans/${id}/settle`, { method: 'POST' }),
  deleteLoan: (id: string) => request<{ ok: boolean }>(`/api/schedules/loans/${id}`, { method: 'DELETE' }),
  restoreScheduleItem: (kind: 'plans' | 'subscriptions' | 'loans', id: string) =>
    request<{ ok: boolean }>(`/api/schedules/${kind}/${id}/restore`, { method: 'POST' }),
  permanentDeleteScheduleItem: (kind: 'plans' | 'subscriptions' | 'loans', id: string) =>
    request<{ ok: boolean }>(`/api/schedules/${kind}/${id}/permanent`, { method: 'DELETE' }),
  restoreAllScheduleTrash: (kind: 'plans' | 'subscriptions' | 'loans') =>
    request<{ restored: number }>(`/api/schedules/${kind}/trash/restore-all`, { method: 'POST' }),
  emptyScheduleTrash: (kind: 'plans' | 'subscriptions' | 'loans') =>
    request<{ deleted: number }>(`/api/schedules/${kind}/trash/empty`, { method: 'DELETE' }),

  // AI
  testAi: () => request<{ ok: boolean; latencyMs: number; error?: string }>('/api/ai/test', { method: 'POST' }),
  visionAnalyze: (imageDataUrl: string) =>
    request<{
      candidates: Array<{
        tempId: string;
        type: 'expense' | 'income' | 'transfer';
        date: string;
        amountCents: number;
        currency: CurrencyCode;
        accountId: string;
        categoryId: string;
        note: string;
        isDuplicate: boolean;
        selected: boolean;
      }>;
    }>('/api/ai/vision', { method: 'POST', body: JSON.stringify({ imageDataUrl }) }),
  chatParse: (text: string) =>
    request<{
      candidates: Array<{
        tempId: string;
        type: 'expense' | 'income' | 'transfer';
        date: string;
        amountCents: number;
        accountId: string;
        categoryId: string;
        note: string;
      }>;
    }>('/api/ai/chat-parse', { method: 'POST', body: JSON.stringify({ text }) }),
  getInsights: (payload: {
    periodKey: string;
    periodLabel: string;
    expenseCents: number;
    incomeCents: number;
    budgetCents: number;
    topCategories: Array<{ name: string; cents: number; pct: number }>;
    sampleNotes?: string[];
    forceRefresh?: boolean;
  }) => request<{ insight: string; cached: boolean; updatedAt: string }>('/api/ai/insights', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  csvClassifyAi: (rows: Array<{ tempId: string; type: 'expense' | 'income'; merchant: string; note: string }>) =>
    request<{ mapping: Record<string, string> }>('/api/ai/csv-classify', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    }),

  // Data Center
  previewCsvImport: (file: File, platform: 'wechat' | 'alipay' | 'generic') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('platform', platform);
    return request<{ platformDetected: string; candidates: CsvImportCandidate[]; skippedRows: number }>(
      '/api/data/csv-preview',
      { method: 'POST', body: fd }
    );
  },
  importJsonSnapshot: (snapshot: unknown) =>
    request<{ ok: boolean; restored: { accounts: number; transactions: number } }>('/api/data/import/json', {
      method: 'POST',
      body: JSON.stringify(snapshot),
    }),

  // Settings & MCP
  getSettings: () =>
    request<{ settings: UserSettings; fxRates: FxRateMap; mcpPendingActions: McpPendingAction[] }>('/api/settings'),
  updateSettings: (payload: Record<string, unknown>) =>
    request<{ settings: UserSettings }>('/api/settings', { method: 'PATCH', body: JSON.stringify(payload) }),
  rotateMcpToken: () => request<{ mcpToken: string }>('/api/settings/mcp-token/rotate', { method: 'POST' }),
  approveMcpPending: (id: string) =>
    request<{ ok: boolean }>(`/api/settings/mcp-pending/${id}/approve`, { method: 'POST' }),
  rejectMcpPending: (id: string) =>
    request<{ ok: boolean }>(`/api/settings/mcp-pending/${id}/reject`, { method: 'POST' }),
  testWebhook: () => request<{ ok: boolean; error?: string }>('/api/settings/webhook/test', { method: 'POST' }),
  refreshFxRates: () => request<{ ok: boolean; fxRates: FxRateMap }>('/api/settings/rates/refresh', { method: 'POST' }),
};
