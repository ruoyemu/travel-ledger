import type { Hono } from 'hono';
import { getDb, withTransaction } from '../db/connection.js';
import type { AuthEnv } from '../utils/auth.js';
import { mapLoanRow, mapPlanRow, mapSubRow } from '../services/ledger.js';
import { formatMoney } from '../utils/money.js';
import { buildIcsEvent } from '../utils/ics.js';
import { SCHEDULE_TABLE_MAP } from './scheduleHelpers.js';

export function registerScheduleTrashAndIcsRoutes(scheduleRoutes: Hono<AuthEnv>): void {
  // --- Recycle Bin Operations for Plans / Subscriptions / Loans ---
  scheduleRoutes.post('/:kind/:id/restore', (c) => {
    const user = c.get('user');
    const kind = c.req.param('kind');
    const id = c.req.param('id');
    const table = SCHEDULE_TABLE_MAP[kind];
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
    const table = SCHEDULE_TABLE_MAP[kind];
    if (!table) return c.json({ error: '无效类型' }, 400);

    getDb().prepare(`DELETE FROM ${table} WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL`).run(id, user.id);
    return c.json({ ok: true });
  });

  scheduleRoutes.post('/:kind/trash/restore-all', (c) => {
    const user = c.get('user');
    const kind = c.req.param('kind');
    const table = SCHEDULE_TABLE_MAP[kind];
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
    const table = SCHEDULE_TABLE_MAP[kind];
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
      const row = db
        .prepare('SELECT * FROM planned_expenses WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(id, user.id) as Record<string, unknown> | undefined;
      if (!row) return c.json({ error: '未找到计划' }, 404);
      const p = mapPlanRow(row);
      const ics = buildIcsEvent({
        uid: p.id,
        title: `[旅费账簿] ${p.title} (${formatMoney(p.amountCents, p.currency)})`,
        description: p.note || '旅费账簿预计支出提醒',
        date: p.targetDate,
        time: p.remindTime,
        alarmMinutesBefore: 10,
      });
      return new Response(ics, {
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': `attachment; filename="travel-ledger-plan-${p.id}.ics"`,
        },
      });
    }

    if (kind === 'sub') {
      const row = db
        .prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(id, user.id) as Record<string, unknown> | undefined;
      if (!row) return c.json({ error: '未找到订阅' }, 404);
      const s = mapSubRow(row);
      const recurrence = s.cycle === '每年' ? 'YEARLY' : s.cycle === '每季' ? 'QUARTERLY' : 'MONTHLY';
      const ics = buildIcsEvent({
        uid: s.id,
        title: `[旅费账簿 订阅] ${s.name} (${formatMoney(s.amountCents, s.currency)})`,
        description: `周期扣款：${s.cycle}，扣款金额 ${formatMoney(s.amountCents, s.currency)}`,
        date: s.nextDate,
        time: '09:00',
        alarmMinutesBefore: 60,
        recurrence,
      });
      return new Response(ics, {
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': `attachment; filename="travel-ledger-sub-${s.id}.ics"`,
        },
      });
    }

    return c.json({ error: '无效类型' }, 400);
  });
}
