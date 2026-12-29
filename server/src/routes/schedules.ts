import { Hono } from 'hono';
import { getDb, withTransaction } from '../db/connection.js';
import { requireAuth, type AuthEnv } from '../utils/auth.js';
import { generateId } from '../utils/crypto.js';
import {
  createTransactionRecord,
  mapLoanRow,
  mapPlanRow,
  mapSubRow,
  softDeleteTransaction,
} from '../services/ledger.js';
import { advanceSubscriptionDate, todayIsoDate } from '../utils/money.js';
import type { CurrencyCode } from '../../../shared/types.js';
import {
  convertToAccountCurrencyCents,
  loanBodySchema,
  planBodySchema,
  resolveUserAccount,
  subBodySchema,
} from './scheduleHelpers.js';
import { registerScheduleTrashAndIcsRoutes } from './scheduleTrashAndIcs.js';

export const scheduleRoutes = new Hono<AuthEnv>();
scheduleRoutes.use('*', requireAuth);

// --- Overview bundle for HealthView ---
scheduleRoutes.get('/all', (c) => {
  const user = c.get('user');
  const db = getDb();
  const plans = db
    .prepare('SELECT * FROM planned_expenses WHERE user_id = ? AND deleted_at IS NULL ORDER BY done ASC, target_date ASC')
    .all(user.id) as Array<Record<string, unknown>>;
  const trashedPlans = db
    .prepare('SELECT * FROM planned_expenses WHERE user_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC')
    .all(user.id) as Array<Record<string, unknown>>;
  const subscriptions = db
    .prepare('SELECT * FROM subscriptions WHERE user_id = ? AND active = 1 AND deleted_at IS NULL ORDER BY next_date ASC')
    .all(user.id) as Array<Record<string, unknown>>;
  const trashedSubscriptions = db
    .prepare('SELECT * FROM subscriptions WHERE user_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC')
    .all(user.id) as Array<Record<string, unknown>>;
  const loans = db
    .prepare('SELECT * FROM loans WHERE user_id = ? AND deleted_at IS NULL ORDER BY settled ASC, date DESC')
    .all(user.id) as Array<Record<string, unknown>>;
  const trashedLoans = db
    .prepare('SELECT * FROM loans WHERE user_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC')
    .all(user.id) as Array<Record<string, unknown>>;

  return c.json({
    plannedExpenses: plans.map(mapPlanRow),
    subscriptions: subscriptions.map(mapSubRow),
    loans: loans.map(mapLoanRow),
    trashedPlans: trashedPlans.map(mapPlanRow),
    trashedSubscriptions: trashedSubscriptions.map(mapSubRow),
    trashedLoans: trashedLoans.map(mapLoanRow),
  });
});

// --- Planned Expenses ---
scheduleRoutes.post('/plans', async (c) => {
  const user = c.get('user');
  const parsed = planBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);

  const id = generateId('pln');
  const now = new Date().toISOString();
  const db = getDb();
  db.prepare(`
    INSERT INTO planned_expenses (id, user_id, title, amount_cents, currency, target_date, remind_time, account_id, category_id, note, done, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id,
    user.id,
    parsed.data.title.trim(),
    parsed.data.amountCents,
    parsed.data.currency,
    parsed.data.targetDate,
    parsed.data.remindTime,
    parsed.data.accountId || null,
    parsed.data.categoryId || 'other',
    (parsed.data.note || '').trim(),
    now
  );
  const row = db.prepare('SELECT * FROM planned_expenses WHERE id = ?').get(id) as Record<string, unknown>;
  return c.json({ plan: mapPlanRow(row) }, 201);
});

scheduleRoutes.put('/plans/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const parsed = planBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);

  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM planned_expenses WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .get(id, user.id);
  if (!existing) return c.json({ error: '计划不存在' }, 404);

  db.prepare(`
    UPDATE planned_expenses
    SET title = ?, amount_cents = ?, currency = ?, target_date = ?, remind_time = ?, account_id = ?, category_id = ?, note = ?
    WHERE id = ? AND user_id = ?
  `).run(
    parsed.data.title.trim(),
    parsed.data.amountCents,
    parsed.data.currency,
    parsed.data.targetDate,
    parsed.data.remindTime,
    parsed.data.accountId || null,
    parsed.data.categoryId || 'other',
    (parsed.data.note || '').trim(),
    id,
    user.id
  );
  const row = db.prepare('SELECT * FROM planned_expenses WHERE id = ?').get(id) as Record<string, unknown>;
  return c.json({ plan: mapPlanRow(row) });
});

scheduleRoutes.post('/plans/:id/execute', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM planned_expenses WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .get(id, user.id) as Record<string, unknown> | undefined;
  if (!row) return c.json({ error: '计划不存在' }, 404);
  if (row.done) return c.json({ error: '该计划已完成' }, 400);

  const plan = mapPlanRow(row);
  const acc = resolveUserAccount(user.id, plan.accountId);
  if (!acc) return c.json({ error: '请先创建资金账户' }, 400);

  const accountAmountCents = convertToAccountCurrencyCents(plan.amountCents, plan.currency, acc.currency);
  const tx = withTransaction(() => {
    const created = createTransactionRecord(user.id, {
      type: 'expense',
      accountId: acc.id,
      categoryId: plan.categoryId || 'other',
      amountCents: accountAmountCents,
      date: todayIsoDate(),
      note: `${plan.title}${plan.note ? `（${plan.note}）` : ''}`,
      source: 'manual',
    });
    db.prepare('UPDATE planned_expenses SET done = 1 WHERE id = ? AND user_id = ?').run(id, user.id);
    return created;
  });

  return c.json({ ok: true, transaction: tx });
});

scheduleRoutes.post('/plans/:id/undo', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM planned_expenses WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .get(id, user.id) as Record<string, unknown> | undefined;
  if (!row) return c.json({ error: '计划不存在' }, 404);
  if (!row.done) return c.json({ error: '该计划尚未完成' }, 400);

  const plan = mapPlanRow(row);
  const expectedNote = `${plan.title}${plan.note ? `（${plan.note}）` : ''}`;

  withTransaction(() => {
    const matchedTx = db
      .prepare(
        `SELECT id FROM transactions
         WHERE user_id = ? AND type = 'expense' AND note = ? AND deleted_at IS NULL
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(user.id, expectedNote) as { id: string } | undefined;

    if (matchedTx) {
      softDeleteTransaction(user.id, matchedTx.id);
    }
    db.prepare('UPDATE planned_expenses SET done = 0 WHERE id = ? AND user_id = ?').run(id, user.id);
  });

  return c.json({ ok: true });
});

scheduleRoutes.delete('/plans/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  getDb()
    .prepare('UPDATE planned_expenses SET deleted_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .run(todayIsoDate(), id, user.id);
  return c.json({ ok: true });
});

// --- Subscriptions ---
scheduleRoutes.post('/subscriptions', async (c) => {
  const user = c.get('user');
  const parsed = subBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);

  const id = generateId('sub');
  const now = new Date().toISOString();
  const db = getDb();
  db.prepare(`
    INSERT INTO subscriptions (id, user_id, name, amount_cents, currency, cycle, next_date, account_id, color, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    id,
    user.id,
    parsed.data.name.trim(),
    parsed.data.amountCents,
    parsed.data.currency,
    parsed.data.cycle,
    parsed.data.nextDate,
    parsed.data.accountId || null,
    parsed.data.color,
    now
  );
  const row = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id) as Record<string, unknown>;
  return c.json({ subscription: mapSubRow(row) }, 201);
});

scheduleRoutes.put('/subscriptions/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const parsed = subBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);

  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM subscriptions WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .get(id, user.id);
  if (!existing) return c.json({ error: '订阅不存在' }, 404);

  db.prepare(`
    UPDATE subscriptions
    SET name = ?, amount_cents = ?, currency = ?, cycle = ?, next_date = ?, account_id = ?, color = ?
    WHERE id = ? AND user_id = ?
  `).run(
    parsed.data.name.trim(),
    parsed.data.amountCents,
    parsed.data.currency,
    parsed.data.cycle,
    parsed.data.nextDate,
    parsed.data.accountId || null,
    parsed.data.color,
    id,
    user.id
  );
  const row = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id) as Record<string, unknown>;
  return c.json({ subscription: mapSubRow(row) });
});

scheduleRoutes.post('/subscriptions/:id/record', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .get(id, user.id) as Record<string, unknown> | undefined;
  if (!row) return c.json({ error: '订阅不存在' }, 404);
  const sub = mapSubRow(row);

  const acc = resolveUserAccount(user.id, sub.accountId);
  if (!acc) return c.json({ error: '请先创建资金账户' }, 400);

  const accountAmountCents = convertToAccountCurrencyCents(sub.amountCents, sub.currency, acc.currency);
  const { tx, updated } = withTransaction(() => {
    const created = createTransactionRecord(user.id, {
      type: 'expense',
      accountId: acc.id,
      categoryId: 'sub',
      amountCents: accountAmountCents,
      date: todayIsoDate(),
      note: `${sub.name}（周期订阅扣款）`,
      source: 'manual',
    });
    const nextDate = advanceSubscriptionDate(sub.nextDate, sub.cycle);
    db.prepare('UPDATE subscriptions SET next_date = ? WHERE id = ? AND user_id = ?').run(nextDate, id, user.id);
    const nextRow = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id) as Record<string, unknown>;
    return { tx: created, updated: mapSubRow(nextRow) };
  });

  return c.json({ subscription: updated, transaction: tx });
});

scheduleRoutes.delete('/subscriptions/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  getDb()
    .prepare('UPDATE subscriptions SET deleted_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .run(todayIsoDate(), id, user.id);
  return c.json({ ok: true });
});

// --- Loans (linked to account balances WITHOUT polluting expense/income reports) ---
scheduleRoutes.post('/loans', async (c) => {
  const user = c.get('user');
  const parsed = loanBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);

  try {
    const loan = withTransaction((db) => {
      const acc = db
        .prepare('SELECT id, currency FROM accounts WHERE id = ? AND user_id = ?')
        .get(parsed.data.accountId, user.id) as { id: string; currency: CurrencyCode } | undefined;
      if (!acc) throw new Error('关联资金账户不存在');

      const id = generateId('ln');
      const now = new Date().toISOString();
      const date = parsed.data.date || todayIsoDate();

      db.prepare(`
        INSERT INTO loans (id, user_id, person, direction, amount_cents, currency, account_id, date, note, settled, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
      `).run(
        id,
        user.id,
        parsed.data.person.trim(),
        parsed.data.direction,
        parsed.data.amountCents,
        acc.currency,
        acc.id,
        date,
        (parsed.data.note || '').trim(),
        now
      );

      const delta = parsed.data.direction === 'lend' ? -parsed.data.amountCents : parsed.data.amountCents;
      db.prepare('UPDATE accounts SET balance_cents = balance_cents + ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        delta,
        now,
        acc.id,
        user.id
      );

      const row = db.prepare('SELECT * FROM loans WHERE id = ?').get(id) as Record<string, unknown>;
      return mapLoanRow(row);
    });
    return c.json({ loan }, 201);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '创建借贷失败' }, 400);
  }
});

scheduleRoutes.put('/loans/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const parsed = loanBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);

  try {
    const loan = withTransaction((db) => {
      const oldRow = db
        .prepare('SELECT * FROM loans WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(id, user.id) as Record<string, unknown> | undefined;
      if (!oldRow) throw new Error('借贷记录不存在');
      const old = mapLoanRow(oldRow);

      const acc = db
        .prepare('SELECT id, currency FROM accounts WHERE id = ? AND user_id = ?')
        .get(parsed.data.accountId, user.id) as { id: string; currency: CurrencyCode } | undefined;
      if (!acc) throw new Error('关联资金账户不存在');

      const now = new Date().toISOString();
      if (!old.settled) {
        const oldEffect = old.direction === 'lend' ? -old.amountCents : old.amountCents;
        const newEffect = parsed.data.direction === 'lend' ? -parsed.data.amountCents : parsed.data.amountCents;
        db.prepare('UPDATE accounts SET balance_cents = balance_cents - ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
          oldEffect,
          now,
          old.accountId,
          user.id
        );
        db.prepare('UPDATE accounts SET balance_cents = balance_cents + ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
          newEffect,
          now,
          acc.id,
          user.id
        );
      }

      db.prepare(`
        UPDATE loans
        SET person = ?, direction = ?, amount_cents = ?, currency = ?, account_id = ?, date = ?, note = ?
        WHERE id = ? AND user_id = ?
      `).run(
        parsed.data.person.trim(),
        parsed.data.direction,
        parsed.data.amountCents,
        acc.currency,
        acc.id,
        parsed.data.date || old.date,
        (parsed.data.note || '').trim(),
        id,
        user.id
      );

      const updated = db.prepare('SELECT * FROM loans WHERE id = ?').get(id) as Record<string, unknown>;
      return mapLoanRow(updated);
    });
    return c.json({ loan });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '更新借贷失败' }, 400);
  }
});

scheduleRoutes.post('/loans/:id/settle', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  try {
    const loan = withTransaction((db) => {
      const row = db
        .prepare('SELECT * FROM loans WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(id, user.id) as Record<string, unknown> | undefined;
      if (!row) throw new Error('借贷记录不存在');
      const item = mapLoanRow(row);
      const nextSettled = !item.settled;
      const now = new Date().toISOString();

      const sign = nextSettled ? 1 : -1;
      const delta = (item.direction === 'lend' ? item.amountCents : -item.amountCents) * sign;

      db.prepare('UPDATE accounts SET balance_cents = balance_cents + ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        delta,
        now,
        item.accountId,
        user.id
      );
      db.prepare('UPDATE loans SET settled = ?, settled_at = ? WHERE id = ? AND user_id = ?').run(
        nextSettled ? 1 : 0,
        nextSettled ? now : null,
        id,
        user.id
      );

      const updated = db.prepare('SELECT * FROM loans WHERE id = ?').get(id) as Record<string, unknown>;
      return mapLoanRow(updated);
    });
    return c.json({ loan });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '操作失败' }, 404);
  }
});

scheduleRoutes.delete('/loans/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  withTransaction((db) => {
    const row = db
      .prepare('SELECT * FROM loans WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
      .get(id, user.id) as Record<string, unknown> | undefined;
    if (!row) return;
    const item = mapLoanRow(row);
    const now = new Date().toISOString();
    if (!item.settled) {
      const revert = item.direction === 'lend' ? item.amountCents : -item.amountCents;
      db.prepare('UPDATE accounts SET balance_cents = balance_cents + ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        revert,
        now,
        item.accountId,
        user.id
      );
    }
    db.prepare('UPDATE loans SET deleted_at = ? WHERE id = ? AND user_id = ?').run(todayIsoDate(), id, user.id);
  });
  return c.json({ ok: true });
});

registerScheduleTrashAndIcsRoutes(scheduleRoutes);
