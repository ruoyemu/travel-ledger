import { Hono } from 'hono';
import { getDb, withTransaction } from '../db/connection.js';
import { requireAuth, type AuthEnv } from '../utils/auth.js';
import {
  getUserAccounts,
  getUserCategories,
  mapLoanRow,
  mapPlanRow,
  mapSubRow,
  mapTransactionRow,
} from '../services/ledger.js';
import { parsePlatformCsv } from '../utils/csv-import.js';
import { generateId } from '../utils/crypto.js';
import { getRateToBase } from '../services/rates.js';
import { todayIsoDate } from '../utils/money.js';
import type { CurrencyCode } from '../../../shared/types.js';

export const dataRoutes = new Hono<AuthEnv>();
dataRoutes.use('*', requireAuth);

// Two-step CSV import preview (supports UTF-8 & GBK WeChat/Alipay CSV)
dataRoutes.post('/csv-preview', async (c) => {
  const user = c.get('user');
  const form = await c.req.formData().catch(() => null);
  if (!form) return c.json({ error: '请使用 multipart/form-data 上传 CSV 文件' }, 400);

  const file = form.get('file');
  const platformRaw = String(form.get('platform') || 'generic');
  const platform = platformRaw === 'wechat' || platformRaw === 'alipay' ? platformRaw : 'generic';

  if (!(file instanceof File)) {
    return c.json({ error: '请选择 CSV 文件' }, 400);
  }
  if (file.size > 10 * 1024 * 1024) {
    return c.json({ error: 'CSV 文件不能超过 10MB' }, 400);
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const db = getDb();
    const txRows = db
      .prepare('SELECT * FROM transactions WHERE user_id = ? AND deleted_at IS NULL')
      .all(user.id) as Array<Record<string, unknown>>;

    const result = parsePlatformCsv({
      platform,
      buffer,
      accounts: getUserAccounts(user.id),
      categories: getUserCategories(user.id),
      existingTransactions: txRows.map(mapTransactionRow),
    });

    return c.json(result);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '解析 CSV 失败' }, 400);
  }
});

// Export user's transactions as UTF-8 BOM CSV
dataRoutes.get('/export/csv', (c) => {
  const user = c.get('user');
  const db = getDb();
  const accounts = new Map(getUserAccounts(user.id).map((a) => [a.id, a]));
  const categories = new Map(getUserCategories(user.id).map((cat) => [cat.id, cat]));
  const rows = db
    .prepare('SELECT * FROM transactions WHERE user_id = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC')
    .all(user.id) as Array<Record<string, unknown>>;

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = [
    ['日期', '类型', '分类', '原币种', '原币种金额', '汇率快照', '折合CNY金额', '账户', '转入账户', '退款冲抵', '来源', '备注'].join(','),
  ];

  for (const r of rows) {
    const tx = mapTransactionRow(r);
    const accName = accounts.get(tx.accountId)?.name || tx.accountId;
    const toAccName = tx.toAccountId ? accounts.get(tx.toAccountId)?.name || tx.toAccountId : '';
    const catName = tx.type === 'transfer' ? '内部转账' : (tx.categoryId && categories.get(tx.categoryId)?.name) || '其他';
    const typeLabel = tx.type === 'expense' ? '支出' : tx.type === 'income' ? '收入' : '转账';
    lines.push(
      [
        tx.date,
        typeLabel,
        esc(catName),
        tx.currency,
        (tx.amountCents / 100).toFixed(2),
        tx.fxRateToBase.toFixed(4),
        (tx.baseAmountCents / 100).toFixed(2),
        esc(accName),
        esc(toAccName),
        tx.isRefund ? '是' : '否',
        tx.source,
        esc(tx.note),
      ].join(',')
    );
  }

  const csv = '\uFEFF' + lines.join('\r\n');
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="moneybook-export-${todayIsoDate()}.csv"`,
    },
  });
});

// Export user's complete personal JSON snapshot
dataRoutes.get('/export/json', (c) => {
  const user = c.get('user');
  const db = getDb();
  const transactions = (
    db.prepare('SELECT * FROM transactions WHERE user_id = ? AND deleted_at IS NULL ORDER BY date DESC').all(user.id) as Array<
      Record<string, unknown>
    >
  ).map(mapTransactionRow);
  const plans = (
    db.prepare('SELECT * FROM planned_expenses WHERE user_id = ? AND deleted_at IS NULL').all(user.id) as Array<Record<string, unknown>>
  ).map(mapPlanRow);
  const subscriptions = (
    db.prepare('SELECT * FROM subscriptions WHERE user_id = ? AND deleted_at IS NULL').all(user.id) as Array<Record<string, unknown>>
  ).map(mapSubRow);
  const loans = (
    db.prepare('SELECT * FROM loans WHERE user_id = ? AND deleted_at IS NULL').all(user.id) as Array<Record<string, unknown>>
  ).map(mapLoanRow);

  const snapshot = {
    version: 1,
    exportedAt: new Date().toISOString(),
    user: {
      email: user.email,
      displayName: user.displayName,
      baseCurrency: user.baseCurrency,
      monthlyBudgetCents: user.monthlyBudgetCents,
    },
    categories: getUserCategories(user.id),
    accounts: getUserAccounts(user.id),
    transactions,
    plannedExpenses: plans,
    subscriptions,
    loans,
  };

  return new Response(JSON.stringify(snapshot, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="moneybook-snapshot-${todayIsoDate()}.json"`,
    },
  });
});

// Restore personal JSON snapshot (replaces current user's ledger data safely inside a transaction)
dataRoutes.post('/import/json', async (c) => {
  const user = c.get('user');
  const snapshot = await c.req.json().catch(() => null);
  if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.accounts) || !Array.isArray(snapshot.transactions)) {
    return c.json({ error: '无效的 MoneyBook JSON 快照格式' }, 400);
  }

  try {
    const counts = withTransaction((db) => {
      const now = new Date().toISOString();

      // Clear user's current business records (preserve user & auth & AI/MCP settings)
      db.prepare('DELETE FROM transactions WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM planned_expenses WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM subscriptions WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM loans WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM accounts WHERE user_id = ?').run(user.id);

      if (Array.isArray(snapshot.categories) && snapshot.categories.length > 0) {
        db.prepare('DELETE FROM categories WHERE user_id = ?').run(user.id);
        const insCat = db.prepare(`
          INSERT INTO categories (id, user_id, type, name, icon, color, budget_cents, sort_order, is_default, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        snapshot.categories.forEach((cat: Record<string, unknown>, idx: number) => {
          insCat.run(
            String(cat.id || generateId('cat')),
            user.id,
            cat.type === 'income' ? 'income' : 'expense',
            String(cat.name || '分类'),
            String(cat.icon || 'tag'),
            String(cat.color || '#10b981'),
            Number(cat.budgetCents || 0),
            Number(cat.sortOrder ?? idx),
            cat.isDefault ? 1 : 0,
            now
          );
        });
      }

      const accIdMap = new Map<string, string>();
      const insAcc = db.prepare(`
        INSERT INTO accounts (id, user_id, name, type, currency, balance_cents, initial_balance_cents, color, icon, hidden, updated_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const acc of snapshot.accounts as Array<Record<string, unknown>>) {
        const newId = generateId('acc');
        accIdMap.set(String(acc.id), newId);
        insAcc.run(
          newId,
          user.id,
          String(acc.name || '账户'),
          String(acc.type || '电子钱包'),
          String(acc.currency || 'CNY'),
          Number(acc.balanceCents || 0),
          Number(acc.initialBalanceCents ?? acc.balanceCents ?? 0),
          String(acc.color || '#10b981'),
          String(acc.icon || 'wallet'),
          acc.hidden ? 1 : 0,
          now,
          now
        );
      }

      const fallbackAccId = Array.from(accIdMap.values())[0];
      const insTx = db.prepare(`
        INSERT INTO transactions (
          id, user_id, type, category_id, account_id, to_account_id,
          currency, amount_cents, fx_rate_to_base, base_amount_cents,
          to_currency, to_amount_cents, is_refund, date, note, source, flagged, deleted_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
      `);
      let txCount = 0;
      for (const tx of snapshot.transactions as Array<Record<string, unknown>>) {
        const mappedAcc = accIdMap.get(String(tx.accountId)) || fallbackAccId;
        if (!mappedAcc) continue;
        const mappedTo = tx.toAccountId ? accIdMap.get(String(tx.toAccountId)) || null : null;
        const currency = (String(tx.currency || 'CNY') as CurrencyCode);
        const amountCents = Number(tx.amountCents || 0);
        const fxRate = Number(tx.fxRateToBase || getRateToBase(currency));
        const baseCents = Number(tx.baseAmountCents ?? Math.round(amountCents * fxRate));
        insTx.run(
          generateId('tx'),
          user.id,
          tx.type === 'income' || tx.type === 'transfer' ? tx.type : 'expense',
          tx.categoryId ? String(tx.categoryId) : 'other',
          mappedAcc,
          mappedTo,
          currency,
          amountCents,
          fxRate,
          baseCents,
          tx.toCurrency ? String(tx.toCurrency) : null,
          tx.toAmountCents !== undefined && tx.toAmountCents !== null ? Number(tx.toAmountCents) : null,
          tx.isRefund ? 1 : 0,
          String(tx.date || todayIsoDate()),
          String(tx.note || ''),
          String(tx.source || 'manual'),
          tx.flagged ? String(tx.flagged) : null,
          now
        );
        txCount++;
      }

      if (Array.isArray(snapshot.plannedExpenses)) {
        const insPlan = db.prepare(`
          INSERT INTO planned_expenses (id, user_id, title, amount_cents, currency, target_date, remind_time, account_id, category_id, note, done, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const p of snapshot.plannedExpenses as Array<Record<string, unknown>>) {
          insPlan.run(
            generateId('pln'),
            user.id,
            String(p.title || '计划'),
            Number(p.amountCents || 0),
            String(p.currency || 'CNY'),
            String(p.targetDate || todayIsoDate()),
            String(p.remindTime || '10:00'),
            p.accountId ? accIdMap.get(String(p.accountId)) || null : null,
            p.categoryId ? String(p.categoryId) : 'other',
            String(p.note || ''),
            p.done ? 1 : 0,
            now
          );
        }
      }

      if (Array.isArray(snapshot.subscriptions)) {
        const insSub = db.prepare(`
          INSERT INTO subscriptions (id, user_id, name, amount_cents, currency, cycle, next_date, account_id, color, active, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        `);
        for (const s of snapshot.subscriptions as Array<Record<string, unknown>>) {
          insSub.run(
            generateId('sub'),
            user.id,
            String(s.name || '订阅'),
            Number(s.amountCents || 0),
            String(s.currency || 'CNY'),
            s.cycle === '每年' || s.cycle === '每季' ? s.cycle : '每月',
            String(s.nextDate || todayIsoDate()),
            s.accountId ? accIdMap.get(String(s.accountId)) || null : null,
            String(s.color || '#6366f1'),
            now
          );
        }
      }

      if (Array.isArray(snapshot.loans)) {
        const insLoan = db.prepare(`
          INSERT INTO loans (id, user_id, person, direction, amount_cents, currency, account_id, date, note, settled, settled_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const l of snapshot.loans as Array<Record<string, unknown>>) {
          const mappedAcc = accIdMap.get(String(l.accountId)) || fallbackAccId;
          if (!mappedAcc) continue;
          insLoan.run(
            generateId('ln'),
            user.id,
            String(l.person || '往来人'),
            l.direction === 'borrow' ? 'borrow' : 'lend',
            Number(l.amountCents || 0),
            String(l.currency || 'CNY'),
            mappedAcc,
            String(l.date || todayIsoDate()),
            String(l.note || ''),
            l.settled ? 1 : 0,
            l.settledAt ? String(l.settledAt) : null,
            now
          );
        }
      }

      if (snapshot.user?.monthlyBudgetCents) {
        db.prepare('UPDATE users SET monthly_budget_cents = ? WHERE id = ?').run(
          Number(snapshot.user.monthlyBudgetCents),
          user.id
        );
      }

      return { accounts: accIdMap.size, transactions: txCount };
    });

    return c.json({ ok: true, restored: counts });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '恢复快照失败' }, 400);
  }
});
