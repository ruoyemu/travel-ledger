import type {
  AccountItem,
  CategoryItem,
  FxRateMap,
  LoanItem,
  PlannedExpenseItem,
  SubscriptionItem,
  TransactionItem,
} from '../../../shared/types';

const rawAppVersion = (import.meta.env.VITE_APP_VERSION as string | undefined)?.trim() || '2.4.1';
export const APP_VERSION = rawAppVersion.startsWith('IS ') ? rawAppVersion : `IS ${rawAppVersion}`;

export interface LedgerSnapshotPayload {
  app: 'travel-ledger';
  version: string;
  exportedAt: string;
  categories: CategoryItem[];
  accounts: AccountItem[];
  transactions: TransactionItem[];
  plannedExpenses: PlannedExpenseItem[];
  subscriptions: SubscriptionItem[];
  loans: LoanItem[];
  fxRates?: FxRateMap;
}

export interface SnapshotIntegrityResult {
  ok: boolean;
  issues: string[];
  summary: string;
}

export function buildLedgerSnapshot(input: {
  categories: CategoryItem[];
  accounts: AccountItem[];
  transactions: TransactionItem[];
  plannedExpenses: PlannedExpenseItem[];
  subscriptions: SubscriptionItem[];
  loans: LoanItem[];
  fxRates?: FxRateMap;
}): LedgerSnapshotPayload {
  return {
    app: 'travel-ledger',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    categories: input.categories,
    accounts: input.accounts,
    transactions: input.transactions,
    plannedExpenses: input.plannedExpenses,
    subscriptions: input.subscriptions,
    loans: input.loans,
    ...(input.fxRates ? { fxRates: input.fxRates } : {}),
  };
}

export function validateSnapshotIntegrity(data: {
  accounts?: unknown;
  categories?: unknown;
  transactions?: unknown;
  plannedExpenses?: unknown;
  subscriptions?: unknown;
  loans?: unknown;
}): SnapshotIntegrityResult {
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

export function downloadClientBlob(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportLedgerJson(snapshot: LedgerSnapshotPayload): void {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  downloadClientBlob(
    JSON.stringify(snapshot, null, 2),
    `travel-ledger-snapshot-${stamp}.json`,
    'application/json;charset=utf-8'
  );
}

export function exportLedgerCsv(transactions: TransactionItem[]): void {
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
  downloadClientBlob(
    '\uFEFF' + [header, ...rows].join('\r\n'),
    `travel-ledger-export-${stamp}.csv`,
    'text/csv;charset=utf-8'
  );
}

export function parseLedgerSnapshotText(text: string): {
  accounts: AccountItem[];
  categories?: CategoryItem[];
  transactions: TransactionItem[];
  plannedExpenses?: PlannedExpenseItem[];
  subscriptions?: SubscriptionItem[];
  loans?: LoanItem[];
} {
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
    throw new Error('快照文件格式不正确');
  }
  return {
    accounts: parsed.accounts,
    categories: Array.isArray(parsed.categories) ? parsed.categories : undefined,
    transactions: parsed.transactions,
    plannedExpenses: Array.isArray(parsed.plannedExpenses) ? parsed.plannedExpenses : undefined,
    subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : undefined,
    loans: Array.isArray(parsed.loans) ? parsed.loans : undefined,
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function encryptSnapshotPayload(plainJson: string, passphrase: string) {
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
