import { Hono } from 'hono';
import { z } from 'zod';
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
import { advanceSubscriptionDate, formatMoney, todayIsoDate } from '../utils/money.js';
import { buildIcsEvent } from '../utils/ics.js';
import type { CurrencyCode } from '../../../shared/types.js';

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
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    title: z.string().min(1, '请输入计划名称').max(80),
    amountCents: z.number().int().positive('金额必须大于 0'),
    currency: z.enum(['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP', 'KRW', 'USDT']).default('CNY'),
    targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    remindTime: z.string().regex(/^\d{2}:\d{2}$/).default('10:00'),
    accountId: z.string().nullable().optional(),
    categoryId: z.string().nullable().optional(),
    note: z.string().max(240).optional(),
  });
  const parsed = schema.safeParse(body);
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

scheduleRoutes.post('/plans/:id/execute', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const db = getDb();
  const row = db.prepare('SELECT * FROM planned_expenses WHERE id = ? AND user_id = ?').get(id, user.id) as
    | Record<string, unknown>
    | undefined;
  if (!row) return c.json({ error: '计划不存在' }, 404);
  if (row.done) return c.json({ error: '该计划已完成' }, 400);

  const plan = mapPlanRow(row);
  let accountId = plan.accountId;
  if (!accountId) {
    const firstAcc = db.prepare('SELECT id FROM accounts WHERE user_id = ? LIMIT 1').get(user.id) as
      | { id: string }
      | undefined;
    accountId = firstAcc?.id || null;
  }
  if (!accountId) return c.json({ error: '请先创建资金账户' }, 400);

  const tx = createTransactionRecord(user.id, {
    type: 'expense',
    accountId,
    categoryId: plan.categoryId || 'other',
    amountCents: plan.amountCents,
    date: todayIsoDate(),
    note: `${plan.title}${plan.note ? `（${plan.note}）` : ''}`,
    source: 'manual',
  });

  db.prepare('UPDATE planned_expenses SET done = 1 WHERE id = ? AND user_id = ?').run(id, user.id);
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
         WHERE user_id = ? AND type = 'expense' AND amount_cents = ? AND note = ? AND deleted_at IS NULL
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(user.id, plan.amountCents, expectedNote) as { id: string } | undefined;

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
    .run(new Date().toISOString(), id, user.id);
  return c.json({ ok: true });
});

// --- Subscriptions ---
scheduleRoutes.post('/subscriptions', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    name: z.string().min(1, '请输入订阅名称').max(80),
    amountCents: z.number().int().positive('金额必须大于 0'),
    currency: z.enum(['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP', 'KRW', 'USDT']).default('CNY'),
    cycle: z.enum(['每月', '每季', '每年']).default('每月'),
    nextDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    accountId: z.string().nullable().optional(),
    color: z.string().max(20).default('#6366f1'),
  });
  const parsed = schema.safeParse(body);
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

scheduleRoutes.post('/subscriptions/:id/record', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const db = getDb();
  const row = db.prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ?').get(id, user.id) as
    | Record<string, unknown>
    | undefined;
  if (!row) return c.json({ error: '订阅不存在' }, 404);
  const sub = mapSubRow(row);

  let accountId = sub.accountId;
  if (!accountId) {
    const firstAcc = db.prepare('SELECT id FROM accounts WHERE user_id = ? LIMIT 1').get(user.id) as
      | { id: string }
      | undefined;
    accountId = firstAcc?.id || null;
  }
  if (!accountId) return c.json({ error: '请先创建资金账户' }, 400);

  const tx = createTransactionRecord(user.id, {
    type: 'expense',
    accountId,
    categoryId: 'sub',
    amountCents: sub.amountCents,
    date: todayIsoDate(),
    note: `${sub.name}（周期订阅扣款）`,
    source: 'manual',
  });

  const nextDate = advanceSubscriptionDate(sub.nextDate, sub.cycle);
  db.prepare('UPDATE subscriptions SET next_date = ? WHERE id = ? AND user_id = ?').run(nextDate, id, user.id);
  const updated = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id) as Record<string, unknown>;
  return c.json({ subscription: mapSubRow(updated), transaction: tx });
});

scheduleRoutes.delete('/subscriptions/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  getDb()
    .prepare('UPDATE subscriptions SET deleted_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .run(new Date().toISOString(), id, user.id);
  return c.json({ ok: true });
});

// --- Loans (linked to account balances WITHOUT polluting expense/income reports) ---
scheduleRoutes.post('/loans', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    person: z.string().min(1, '请输入往来对象').max(50),
    direction: z.enum(['lend', 'borrow']),
    amountCents: z.number().int().positive('金额必须大于 0'),
    accountId: z.string().min(1, '请选择关联资金账户'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    note: z.string().max(240).optional(),
  });
  const parsed = schema.safeParse(body);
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

      // Balance linkage: lend deducts from account (receivable increases), borrow adds to account (payable increases)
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

scheduleRoutes.post('/loans/:id/settle', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  try {
    const loan = withTransaction((db) => {
      const row = db.prepare('SELECT * FROM loans WHERE id = ? AND user_id = ?').get(id, user.id) as
        | Record<string, unknown>
        | undefined;
      if (!row) throw new Error('借贷记录不存在');
      const item = mapLoanRow(row);
      const nextSettled = !item.settled;
      const now = new Date().toISOString();

      // Settling a lend adds money back; settling a borrow deducts money; un-settling reverses it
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
    // If unsettled, revert balance when moving to recycle bin
    if (!item.settled) {
      const revert = item.direction === 'lend' ? item.amountCents : -item.amountCents;
      db.prepare('UPDATE accounts SET balance_cents = balance_cents + ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        revert,
        now,
        item.accountId,
        user.id
      );
    }
    db.prepare('UPDATE loans SET deleted_at = ? WHERE id = ? AND user_id = ?').run(now, id, user.id);
  });
  return c.json({ ok: true });
});

// --- Recycle Bin Operations for Plans / Subscriptions / Loans ---
const TABLE_MAP: Record<string, string> = {
  plans: 'planned_expenses',
  subscriptions: 'subscriptions',
  loans: 'loans',
};

scheduleRoutes.post('/:kind/:id/restore', (c) => {
  const user = c.get('user');
  const kind = c.req.param('kind');
  const id = c.req.param('id');
  const table = TABLE_MAP[kind];
  if (!table) return c.json({ error: '无效类型' }, 400);

  withTransaction((db) => {
    const row = db
      .prepare(`SELECT * FROM ${table} WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL`)
      .get(id, user.id) as Record<string, unknown> | undefined;
    if (!row) return;
    if (kind === 'loans') {
      const item = mapLoanRow(row);
      if (!item.settled) {
        const delta = item.direction === 'lend' ? -item.amountCents : item.amountCents;
        db.prepare('UPDATE accounts SET balance_cents = balance_cents + ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
          delta,
          new Date().toISOString(),
          item.accountId,
          user.id
        );
      }
    }
    db.prepare(`UPDATE ${table} SET deleted_at = NULL WHERE id = ? AND user_id = ?`).run(id, user.id);
  });
  return c.json({ ok: true });
});

scheduleRoutes.delete('/:kind/:id/permanent', (c) => {
  const user = c.get('user');
  const kind = c.req.param('kind');
  const id = c.req.param('id');
  const table = TABLE_MAP[kind];
  if (!table) return c.json({ error: '无效类型' }, 400);

  getDb().prepare(`DELETE FROM ${table} WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL`).run(id, user.id);
  return c.json({ ok: true });
});

scheduleRoutes.post('/:kind/trash/restore-all', (c) => {
  const user = c.get('user');
  const kind = c.req.param('kind');
  const table = TABLE_MAP[kind];
  if (!table) return c.json({ error: '无效类型' }, 400);

  let count = 0;
  withTransaction((db) => {
    const rows = db
      .prepare(`SELECT * FROM ${table} WHERE user_id = ? AND deleted_at IS NOT NULL`)
      .all(user.id) as Array<Record<string, unknown>>;
    count = rows.length;
    const now = new Date().toISOString();
    if (kind === 'loans') {
      for (const r of rows) {
        const item = mapLoanRow(r);
        if (!item.settled) {
          const delta = item.direction === 'lend' ? -item.amountCents : item.amountCents;
          db.prepare('UPDATE accounts SET balance_cents = balance_cents + ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
            delta,
            now,
            item.accountId,
            user.id
          );
        }
      }
    }
    db.prepare(`UPDATE ${table} SET deleted_at = NULL WHERE user_id = ? AND deleted_at IS NOT NULL`).run(user.id);
  });
  return c.json({ restored: count });
});

scheduleRoutes.delete('/:kind/trash/empty', (c) => {
  const user = c.get('user');
  const kind = c.req.param('kind');
  const table = TABLE_MAP[kind];
  if (!table) return c.json({ error: '无效类型' }, 400);

  const info = getDb()
    .prepare(`DELETE FROM ${table} WHERE user_id = ? AND deleted_at IS NOT NULL`)
    .run(user.id);
  return c.json({ deleted: Number(info.changes) });
});

// --- .ics Calendar Export for Plans & Subscriptions ---
scheduleRoutes.get('/ics/:kind/:id', (c) => {
  const user = c.get('user');
  const kind = c.req.param('kind');
  const id = c.req.param('id');
  const db = getDb();

  if (kind === 'plan') {
    const row = db.prepare('SELECT * FROM planned_expenses WHERE id = ? AND user_id = ?').get(id, user.id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return c.json({ error: '未找到计划' }, 404);
    const p = mapPlanRow(row);
    const ics = buildIcsEvent({
      uid: p.id,
      title: `[MoneyBook] ${p.title} (${formatMoney(p.amountCents, p.currency)})`,
      description: p.note || 'MoneyBook 预计支出提醒',
      date: p.targetDate,
      time: p.remindTime,
      alarmMinutesBefore: 10,
    });
    return new Response(ics, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="moneybook-plan-${p.id}.ics"`,
      },
    });
  }

  if (kind === 'sub') {
    const row = db.prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ?').get(id, user.id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return c.json({ error: '未找到订阅' }, 404);
    const s = mapSubRow(row);
    const recurrence = s.cycle === '每年' ? 'YEARLY' : s.cycle === '每季' ? 'QUARTERLY' : 'MONTHLY';
    const ics = buildIcsEvent({
      uid: s.id,
      title: `[MoneyBook 订阅] ${s.name} (${formatMoney(s.amountCents, s.currency)})`,
      description: `周期扣款：${s.cycle}，扣款金额 ${formatMoney(s.amountCents, s.currency)}`,
      date: s.nextDate,
      time: '09:00',
      alarmMinutesBefore: 60,
      recurrence,
    });
    return new Response(ics, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="moneybook-sub-${s.id}.ics"`,
      },
    });
  }

  return c.json({ error: '无效类型' }, 400);
});
