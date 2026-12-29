import type {
  AccountItem,
  CurrencyCode,
  FxRateMap,
  LoanItem,
  PlannedExpenseItem,
  SubscriptionItem,
  TransactionItem,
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
  // Accounts
  createAccount: (payload: {
    name: string;
    type: AccountItem['type'];
    currency: AccountItem['currency'];
    balanceCents: number;
  }) => request<{ account: AccountItem }>('/api/accounts', { method: 'POST', body: JSON.stringify(payload) }),
  calibrateAccount: (id: string, targetBalanceCents: number) =>
    request<{ account: AccountItem }>(`/api/accounts/${id}/calibrate`, {
      method: 'POST',
      body: JSON.stringify({ targetBalanceCents }),
    }),

  // Transactions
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
  emptyTrash: () => request<{ deleted: number }>('/api/transactions/trash/empty', { method: 'DELETE' }),

  // Schedules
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

  // Settings & Rates
  updateSettings: (payload: Record<string, unknown>) =>
    request<{ settings: UserSettings }>('/api/settings', { method: 'PATCH', body: JSON.stringify(payload) }),
  refreshFxRates: () => request<{ ok: boolean; fxRates: FxRateMap }>('/api/settings/rates/refresh', { method: 'POST' }),
};
