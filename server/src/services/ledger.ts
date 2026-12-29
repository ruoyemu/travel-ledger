import type { DatabaseSync } from 'node:sqlite';
import { getDb, withTransaction } from '../db/connection.js';
import { generateId } from '../utils/crypto.js';
import { getRateToBase } from './rates.js';
import { toBaseCents, todayIsoDate } from '../utils/money.js';
import type {
  AccountItem,
  CategoryItem,
  CurrencyCode,
  LoanItem,
  PlannedExpenseItem,
  SubscriptionItem,
  TransactionItem,
  TransactionSource,
  TransactionType,
} from '../../../shared/types.js';

export function mapAccountRow(r: Record<string, unknown>): AccountItem {
  return {
    id: String(r.id),
    name: String(r.name),
    type: String(r.type) as AccountItem['type'],
    currency: String(r.currency) as CurrencyCode,
    balanceCents: Number(r.balance_cents),
    initialBalanceCents: Number(r.initial_balance_cents),
    color: String(r.color),
    icon: String(r.icon),
    hidden: Boolean(r.hidden),
    updatedAt: String(r.updated_at),
  };
}

export function mapCategoryRow(r: Record<string, unknown>): CategoryItem {
  return {
    id: String(r.id),
    type: String(r.type) as CategoryItem['type'],
    name: String(r.name),
    icon: String(r.icon),
    color: String(r.color),
    budgetCents: Number(r.budget_cents || 0),
    sortOrder: Number(r.sort_order || 0),
    isDefault: Boolean(r.is_default),
  };
}

export function mapTransactionRow(r: Record<string, unknown>): TransactionItem {
  return {
    id: String(r.id),
    type: String(r.type) as TransactionType,
    categoryId: r.category_id ? String(r.category_id) : null,
    accountId: String(r.account_id),
    toAccountId: r.to_account_id ? String(r.to_account_id) : null,
    currency: String(r.currency) as CurrencyCode,
    amountCents: Number(r.amount_cents),
    fxRateToBase: Number(r.fx_rate_to_base),
    baseAmountCents: Number(r.base_amount_cents),
    toCurrency: r.to_currency ? (String(r.to_currency) as CurrencyCode) : null,
    toAmountCents: r.to_amount_cents !== null && r.to_amount_cents !== undefined ? Number(r.to_amount_cents) : null,
    isRefund: Boolean(r.is_refund),
    date: String(r.date),
    note: String(r.note || ''),
    source: String(r.source || 'manual') as TransactionSource,
    flagged: r.flagged ? String(r.flagged) : null,
    deletedAt: r.deleted_at ? String(r.deleted_at) : null,
    createdAt: String(r.created_at),
  };
}

export function mapPlanRow(r: Record<string, unknown>): PlannedExpenseItem {
  return {
    id: String(r.id),
    title: String(r.title),
    amountCents: Number(r.amount_cents),
    currency: String(r.currency) as CurrencyCode,
    targetDate: String(r.target_date),
    remindTime: String(r.remind_time || '10:00'),
    accountId: r.account_id ? String(r.account_id) : null,
    categoryId: r.category_id ? String(r.category_id) : null,
    note: String(r.note || ''),
    done: Boolean(r.done),
    notifiedAt: r.notified_at ? String(r.notified_at) : null,
    deletedAt: r.deleted_at ? String(r.deleted_at) : null,
  };
}

export function mapSubRow(r: Record<string, unknown>): SubscriptionItem {
  return {
    id: String(r.id),
    name: String(r.name),
    amountCents: Number(r.amount_cents),
    currency: String(r.currency) as CurrencyCode,
    cycle: String(r.cycle) as SubscriptionItem['cycle'],
    nextDate: String(r.next_date),
    accountId: r.account_id ? String(r.account_id) : null,
    color: String(r.color || '#6366f1'),
    active: Boolean(r.active),
    lastNotifiedDate: r.last_notified_date ? String(r.last_notified_date) : null,
    deletedAt: r.deleted_at ? String(r.deleted_at) : null,
  };
}

export function mapLoanRow(r: Record<string, unknown>): LoanItem {
  return {
    id: String(r.id),
    person: String(r.person),
    direction: String(r.direction) as LoanItem['direction'],
    amountCents: Number(r.amount_cents),
    currency: String(r.currency) as CurrencyCode,
    accountId: String(r.account_id),
    date: String(r.date),
    note: String(r.note || ''),
    settled: Boolean(r.settled),
    settledAt: r.settled_at ? String(r.settled_at) : null,
    deletedAt: r.deleted_at ? String(r.deleted_at) : null,
  };
}

function applyTransactionToBalances(
  db: DatabaseSync,
  userId: string,
  tx: {
    type: TransactionType;
    accountId: string;
    toAccountId?: string | null;
    amountCents: number;
    toAmountCents?: number | null;
  },
  direction: 1 | -1
): void {
  const now = new Date().toISOString();
  const updateBal = db.prepare(
    `UPDATE accounts SET balance_cents = balance_cents + ?, updated_at = ? WHERE id = ? AND user_id = ?`
  );

  if (tx.type === 'expense') {
    // Normal expense has positive amountCents (deducts); refund offset has negative amountCents (adds back!)
    updateBal.run(-tx.amountCents * direction, now, tx.accountId, userId);
  } else if (tx.type === 'income') {
    updateBal.run(tx.amountCents * direction, now, tx.accountId, userId);
  } else if (tx.type === 'transfer') {
    updateBal.run(-Math.abs(tx.amountCents) * direction, now, tx.accountId, userId);
    if (tx.toAccountId) {
      const creditCents = tx.toAmountCents !== null && tx.toAmountCents !== undefined
        ? Math.abs(tx.toAmountCents)
        : Math.abs(tx.amountCents);
      updateBal.run(creditCents * direction, now, tx.toAccountId, userId);
    }
  }
}

export interface CreateTxInput {
  type: TransactionType;
  categoryId?: string | null;
  accountId: string;
  toAccountId?: string | null;
  amountCents: number; // Always positive from UI unless refund; if isRefund=true on expense, stored as negative
  toAmountCents?: number | null;
  fxRateToBase?: number | null;
  isRefund?: boolean;
  date?: string;
  note?: string;
  source?: TransactionSource;
  flagged?: string | null;
}

export function createTransactionRecord(userId: string, input: CreateTxInput): TransactionItem {
  return withTransaction((db) => {
    const accRow = db.prepare(`SELECT * FROM accounts WHERE id = ? AND user_id = ?`).get(input.accountId, userId) as
      | Record<string, unknown>
      | undefined;
    if (!accRow) {
      throw new Error('所选资金账户不存在');
    }

    const currency = String(accRow.currency) as CurrencyCode;
    let toCurrency: CurrencyCode | null = null;
    let toAmountCents: number | null = null;

    if (input.type === 'transfer') {
      if (!input.toAccountId || input.toAccountId === input.accountId) {
        throw new Error('转账必须选择不同的转入账户');
      }
      const toAccRow = db
        .prepare(`SELECT * FROM accounts WHERE id = ? AND user_id = ?`)
        .get(input.toAccountId, userId) as Record<string, unknown> | undefined;
      if (!toAccRow) {
        throw new Error('所选转入账户不存在');
      }
      toCurrency = String(toAccRow.currency) as CurrencyCode;
      if (input.toAmountCents && input.toAmountCents > 0) {
        toAmountCents = Math.round(input.toAmountCents);
      } else if (toCurrency === currency) {
        toAmountCents = Math.abs(Math.round(input.amountCents));
      } else {
        // Auto-convert via cached rates if caller didn't supply explicit target amount
        const fromBase = toBaseCents(Math.abs(Math.round(input.amountCents)), getRateToBase(currency));
        const toRate = getRateToBase(toCurrency);
        toAmountCents = Math.round(fromBase / toRate);
      }
    }

    const isRefund = input.type === 'expense' && Boolean(input.isRefund);
    const signedAmountCents = isRefund
      ? -Math.abs(Math.round(input.amountCents))
      : Math.abs(Math.round(input.amountCents));

    const fxRate = input.fxRateToBase && input.fxRateToBase > 0 ? input.fxRateToBase : getRateToBase(currency);
    const baseAmountCents = toBaseCents(signedAmountCents, fxRate);
    const id = generateId('tx');
    const date = input.date || todayIsoDate();
    const now = new Date().toISOString();
    const categoryId = input.type === 'transfer' ? 'transfer' : input.categoryId || (input.type === 'income' ? 'salary' : 'other');

    db.prepare(`
      INSERT INTO transactions (
        id, user_id, type, category_id, account_id, to_account_id,
        currency, amount_cents, fx_rate_to_base, base_amount_cents,
        to_currency, to_amount_cents, is_refund, date, note, source, flagged, deleted_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `).run(
      id,
      userId,
      input.type,
      categoryId,
      input.accountId,
      input.type === 'transfer' ? input.toAccountId || null : null,
      currency,
      signedAmountCents,
      fxRate,
      baseAmountCents,
      toCurrency,
      toAmountCents,
      isRefund ? 1 : 0,
      date,
      (input.note || '').trim(),
      input.source || 'manual',
      input.flagged || null,
      now
    );

    applyTransactionToBalances(
      db,
      userId,
      {
        type: input.type,
        accountId: input.accountId,
        toAccountId: input.type === 'transfer' ? input.toAccountId : null,
        amountCents: signedAmountCents,
        toAmountCents,
      },
      1
    );

    const created = db.prepare(`SELECT * FROM transactions WHERE id = ?`).get(id) as Record<string, unknown>;
    return mapTransactionRow(created);
  });
}

export function updateTransactionRecord(
  userId: string,
  txId: string,
  patch: Partial<CreateTxInput>
): TransactionItem {
  return withTransaction((db) => {
    const oldRow = db
      .prepare(`SELECT * FROM transactions WHERE id = ? AND user_id = ? AND deleted_at IS NULL`)
      .get(txId, userId) as Record<string, unknown> | undefined;
    if (!oldRow) {
      throw new Error('账单不存在或已在回收站中');
    }
    const oldTx = mapTransactionRow(oldRow);

    // Reverse old balance effect
    applyTransactionToBalances(
      db,
      userId,
      {
        type: oldTx.type,
        accountId: oldTx.accountId,
        toAccountId: oldTx.toAccountId,
        amountCents: oldTx.amountCents,
        toAmountCents: oldTx.toAmountCents,
      },
      -1
    );

    const nextType = patch.type ?? oldTx.type;
    const nextAccId = patch.accountId ?? oldTx.accountId;
    const nextToAccId = nextType === 'transfer' ? (patch.toAccountId ?? oldTx.toAccountId) : null;

    const accRow = db.prepare(`SELECT * FROM accounts WHERE id = ? AND user_id = ?`).get(nextAccId, userId) as
      | Record<string, unknown>
      | undefined;
    if (!accRow) throw new Error('账户不存在');
    const currency = String(accRow.currency) as CurrencyCode;

    let toCurrency: CurrencyCode | null = null;
    let toAmountCents: number | null = null;
    if (nextType === 'transfer') {
      if (!nextToAccId || nextToAccId === nextAccId) throw new Error('转账账户不能相同');
      const toAcc = db.prepare(`SELECT * FROM accounts WHERE id = ? AND user_id = ?`).get(nextToAccId, userId) as
        | Record<string, unknown>
        | undefined;
      if (!toAcc) throw new Error('转入账户不存在');
      toCurrency = String(toAcc.currency) as CurrencyCode;
      const rawAmt = patch.amountCents !== undefined ? Math.abs(Math.round(patch.amountCents)) : Math.abs(oldTx.amountCents);
      if (patch.toAmountCents !== undefined && patch.toAmountCents !== null && patch.toAmountCents > 0) {
        toAmountCents = Math.round(patch.toAmountCents);
      } else if (toCurrency === currency) {
        toAmountCents = rawAmt;
      } else if (
        patch.amountCents !== undefined ||
        nextAccId !== oldTx.accountId ||
        nextToAccId !== oldTx.toAccountId ||
        oldTx.toAmountCents === null
      ) {
        const fromBase = toBaseCents(rawAmt, getRateToBase(currency));
        const toRate = getRateToBase(toCurrency);
        toAmountCents = Math.round(fromBase / toRate);
      } else {
        toAmountCents = oldTx.toAmountCents;
      }
    }

    const isRefund = nextType === 'expense' && (patch.isRefund !== undefined ? patch.isRefund : oldTx.isRefund);
    const absAmt = patch.amountCents !== undefined ? Math.abs(Math.round(patch.amountCents)) : Math.abs(oldTx.amountCents);
    const signedAmt = isRefund ? -absAmt : absAmt;
    const fxRate = patch.fxRateToBase ?? (currency === oldTx.currency ? oldTx.fxRateToBase : getRateToBase(currency));
    const baseAmountCents = toBaseCents(signedAmt, fxRate);

    db.prepare(`
      UPDATE transactions
      SET type = ?, category_id = ?, account_id = ?, to_account_id = ?,
          currency = ?, amount_cents = ?, fx_rate_to_base = ?, base_amount_cents = ?,
          to_currency = ?, to_amount_cents = ?, is_refund = ?, date = ?, note = ?
      WHERE id = ? AND user_id = ?
    `).run(
      nextType,
      nextType === 'transfer' ? 'transfer' : (patch.categoryId ?? oldTx.categoryId),
      nextAccId,
      nextToAccId,
      currency,
      signedAmt,
      fxRate,
      baseAmountCents,
      toCurrency,
      toAmountCents,
      isRefund ? 1 : 0,
      patch.date ?? oldTx.date,
      patch.note !== undefined ? patch.note.trim() : oldTx.note,
      txId,
      userId
    );

    applyTransactionToBalances(
      db,
      userId,
      {
        type: nextType,
        accountId: nextAccId,
        toAccountId: nextToAccId,
        amountCents: signedAmt,
        toAmountCents,
      },
      1
    );

    const updated = db.prepare(`SELECT * FROM transactions WHERE id = ?`).get(txId) as Record<string, unknown>;
    return mapTransactionRow(updated);
  });
}

export function softDeleteTransaction(userId: string, txId: string): void {
  withTransaction((db) => {
    const row = db
      .prepare(`SELECT * FROM transactions WHERE id = ? AND user_id = ? AND deleted_at IS NULL`)
      .get(txId, userId) as Record<string, unknown> | undefined;
    if (!row) throw new Error('账单不存在');

    const tx = mapTransactionRow(row);
    applyTransactionToBalances(
      db,
      userId,
      {
        type: tx.type,
        accountId: tx.accountId,
        toAccountId: tx.toAccountId,
        amountCents: tx.amountCents,
        toAmountCents: tx.toAmountCents,
      },
      -1
    );

    db.prepare(`UPDATE transactions SET deleted_at = ? WHERE id = ? AND user_id = ?`).run(todayIsoDate(), txId, userId);
  });
}

export function restoreTransaction(userId: string, txId: string): TransactionItem {
  return withTransaction((db) => {
    const row = db
      .prepare(`SELECT * FROM transactions WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL`)
      .get(txId, userId) as Record<string, unknown> | undefined;
    if (!row) throw new Error('回收站中未找到该账单');

    const tx = mapTransactionRow(row);
    applyTransactionToBalances(
      db,
      userId,
      {
        type: tx.type,
        accountId: tx.accountId,
        toAccountId: tx.toAccountId,
        amountCents: tx.amountCents,
        toAmountCents: tx.toAmountCents,
      },
      1
    );

    db.prepare(`UPDATE transactions SET deleted_at = NULL WHERE id = ? AND user_id = ?`).run(txId, userId);
    const updated = db.prepare(`SELECT * FROM transactions WHERE id = ?`).get(txId) as Record<string, unknown>;
    return mapTransactionRow(updated);
  });
}

export function getUserAccounts(userId: string): AccountItem[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM accounts WHERE user_id = ? ORDER BY created_at ASC`)
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map(mapAccountRow);
}

export function getUserCategories(userId: string): CategoryItem[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM categories WHERE user_id = ? ORDER BY type ASC, sort_order ASC, created_at ASC`)
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map(mapCategoryRow);
}
