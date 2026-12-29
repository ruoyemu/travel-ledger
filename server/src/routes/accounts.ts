import { Hono } from 'hono';
import { z } from 'zod';
import { getDb, withTransaction } from '../db/connection.js';
import { requireAuth, type AuthEnv } from '../utils/auth.js';
import { generateId } from '../utils/crypto.js';
import { getUserAccounts, mapAccountRow } from '../services/ledger.js';

export const accountRoutes = new Hono<AuthEnv>();
accountRoutes.use('*', requireAuth);

const createAccountSchema = z.object({
  name: z.string().min(1, '请输入账户名称').max(50),
  type: z.enum(['银行卡', '电子钱包', '现金', '外币账户', '数字资产']),
  currency: z.enum(['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP', 'KRW', 'USDT']).default('CNY'),
  balanceCents: z.number().int().min(0, '期初余额不能为负').default(0),
  color: z.string().max(20).optional(),
  icon: z.string().max(30).optional(),
});

const TYPE_STYLE: Record<string, { color: string; icon: string }> = {
  银行卡: { color: '#e11d48', icon: 'credit-card' },
  电子钱包: { color: '#10b981', icon: 'smartphone' },
  现金: { color: '#f59e0b', icon: 'banknote' },
  外币账户: { color: '#6366f1', icon: 'globe' },
  数字资产: { color: '#14b8a6', icon: 'coins' },
};

accountRoutes.get('/', (c) => {
  const user = c.get('user');
  return c.json({ accounts: getUserAccounts(user.id) });
});

accountRoutes.post('/', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const parsed = createAccountSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);
  }

  const style = TYPE_STYLE[parsed.data.type] || { color: '#10b981', icon: 'wallet' };
  const id = generateId('acc');
  const now = new Date().toISOString();
  const db = getDb();

  db.prepare(`
    INSERT INTO accounts (id, user_id, name, type, currency, balance_cents, initial_balance_cents, color, icon, hidden, updated_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    id,
    user.id,
    parsed.data.name.trim(),
    parsed.data.type,
    parsed.data.currency,
    parsed.data.balanceCents,
    parsed.data.balanceCents,
    parsed.data.color || style.color,
    parsed.data.icon || style.icon,
    now,
    now
  );

  const row = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as Record<string, unknown>;
  return c.json({ account: mapAccountRow(row) }, 201);
});

accountRoutes.patch('/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    name: z.string().min(1).max(50).optional(),
    hidden: z.boolean().optional(),
    color: z.string().max(20).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: '参数无效' }, 400);

  const db = getDb();
  const existing = db.prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?').get(id, user.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return c.json({ error: '账户不存在' }, 404);

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE accounts SET name = ?, hidden = ?, color = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    parsed.data.name?.trim() ?? String(existing.name),
    parsed.data.hidden !== undefined ? (parsed.data.hidden ? 1 : 0) : Number(existing.hidden),
    parsed.data.color ?? String(existing.color),
    now,
    id,
    user.id
  );

  const updated = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as Record<string, unknown>;
  return c.json({ account: mapAccountRow(updated) });
});

// Manual balance calibration (adjusts balance without polluting expense/income statistics)
accountRoutes.post('/:id/calibrate', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    targetBalanceCents: z.number().int(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: '请输入有效目标余额' }, 400);

  try {
    const account = withTransaction((db) => {
      const existing = db.prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?').get(id, user.id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) throw new Error('账户不存在');
      const now = new Date().toISOString();
      db.prepare('UPDATE accounts SET balance_cents = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        parsed.data.targetBalanceCents,
        now,
        id,
        user.id
      );
      const updated = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as Record<string, unknown>;
      return mapAccountRow(updated);
    });
    return c.json({ account });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '校准失败' }, 404);
  }
});

accountRoutes.post('/toggle-all-mask', async (c) => {
  const user = c.get('user');
  const db = getDb();
  const accounts = getUserAccounts(user.id);
  const anyVisible = accounts.some((a) => !a.hidden);
  db.prepare('UPDATE accounts SET hidden = ? WHERE user_id = ?').run(anyVisible ? 1 : 0, user.id);
  return c.json({ hidden: anyVisible, accounts: getUserAccounts(user.id) });
});

accountRoutes.delete('/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM accounts WHERE user_id = ?').get(user.id) as { cnt: number };
  if (countRow.cnt <= 1) {
    return c.json({ error: '至少保留一个资金账户' }, 400);
  }
  const txRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM transactions WHERE (account_id = ? OR to_account_id = ?) AND user_id = ?')
    .get(id, id, user.id) as { cnt: number };
  if (txRow.cnt > 0) {
    return c.json({ error: '该账户下存在关联账单，暂不可直接删除' }, 400);
  }
  const loanRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM loans WHERE account_id = ? AND user_id = ?')
    .get(id, user.id) as { cnt: number };
  if (loanRow.cnt > 0) {
    return c.json({ error: '该账户下存在关联借贷记录，暂不可直接删除' }, 400);
  }
  db.prepare('DELETE FROM accounts WHERE id = ? AND user_id = ?').run(id, user.id);
  return c.json({ ok: true });
});
