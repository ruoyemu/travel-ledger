import { Hono } from 'hono';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { requireAuth, type AuthEnv } from '../utils/auth.js';
import {
  createTransactionRecord,
  mapTransactionRow,
  restoreTransaction,
  softDeleteTransaction,
  updateTransactionRecord,
} from '../services/ledger.js';
import { computeLedgerHealth } from '../services/health.js';

export const transactionRoutes = new Hono<AuthEnv>();
transactionRoutes.use('*', requireAuth);

const txSchema = z.object({
  type: z.enum(['expense', 'income', 'transfer']),
  categoryId: z.string().nullable().optional(),
  accountId: z.string().min(1),
  toAccountId: z.string().nullable().optional(),
  amountCents: z.number().int().refine((v) => v !== 0, '金额不能为 0'),
  toAmountCents: z.number().int().positive().nullable().optional(),
  fxRateToBase: z.number().positive().nullable().optional(),
  isRefund: z.boolean().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().max(240).optional(),
  source: z.enum(['manual', 'ai_vision', 'ai_chat', 'csv_import', 'mcp', 'calibration']).optional(),
});

transactionRoutes.get('/', (c) => {
  const user = c.get('user');
  const db = getDb();
  const activeRows = db
    .prepare(`SELECT * FROM transactions WHERE user_id = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC`)
    .all(user.id) as Array<Record<string, unknown>>;
  const trashRows = db
    .prepare(`SELECT * FROM transactions WHERE user_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC, created_at DESC`)
    .all(user.id) as Array<Record<string, unknown>>;

  return c.json({
    transactions: activeRows.map(mapTransactionRow),
    trashedTransactions: trashRows.map(mapTransactionRow),
  });
});

transactionRoutes.get('/health', (c) => {
  const user = c.get('user');
  return c.json({ alerts: computeLedgerHealth(user.id) });
});

transactionRoutes.post('/', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const parsed = txSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);
  }
  try {
    const tx = createTransactionRecord(user.id, parsed.data);
    return c.json({ transaction: tx }, 201);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '创建失败' }, 400);
  }
});

transactionRoutes.post('/batch', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    items: z.array(txSchema).min(1).max(300),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || '批量导入参数无效' }, 400);
  }
  const created = [];
  for (const item of parsed.data.items) {
    try {
      created.push(createTransactionRecord(user.id, item));
    } catch {
      // skip invalid row inside batch
    }
  }
  return c.json({ count: created.length, transactions: created }, 201);
});

transactionRoutes.patch('/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = txSchema.partial().safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);
  }
  try {
    const tx = updateTransactionRecord(user.id, id, parsed.data);
    return c.json({ transaction: tx });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '更新失败' }, 400);
  }
});

transactionRoutes.delete('/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  try {
    softDeleteTransaction(user.id, id);
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '删除失败' }, 404);
  }
});

transactionRoutes.post('/:id/restore', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  try {
    const tx = restoreTransaction(user.id, id);
    return c.json({ transaction: tx });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '恢复失败' }, 404);
  }
});

transactionRoutes.post('/trash/restore-all', (c) => {
  const user = c.get('user');
  const db = getDb();
  const rows = db
    .prepare('SELECT id FROM transactions WHERE user_id = ? AND deleted_at IS NOT NULL')
    .all(user.id) as Array<{ id: string }>;
  let restored = 0;
  for (const r of rows) {
    try {
      restoreTransaction(user.id, r.id);
      restored++;
    } catch {
      // skip
    }
  }
  return c.json({ restored });
});

transactionRoutes.delete('/:id/permanent', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const db = getDb();
  db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL').run(id, user.id);
  return c.json({ ok: true });
});

transactionRoutes.delete('/trash/empty', (c) => {
  const user = c.get('user');
  const db = getDb();
  const res = db.prepare('DELETE FROM transactions WHERE user_id = ? AND deleted_at IS NOT NULL').run(user.id);
  return c.json({ deleted: Number(res.changes || 0) });
});
