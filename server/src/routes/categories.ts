import { Hono } from 'hono';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { requireAuth, type AuthEnv } from '../utils/auth.js';
import { generateId } from '../utils/crypto.js';
import { getUserCategories, mapCategoryRow } from '../services/ledger.js';

export const categoryRoutes = new Hono<AuthEnv>();
categoryRoutes.use('*', requireAuth);

const createCategorySchema = z.object({
  type: z.enum(['expense', 'income']),
  name: z.string().min(1, '请输入分类名称').max(20),
  icon: z.string().min(1).max(30).default('tag'),
  color: z.string().min(4).max(20).default('#10b981'),
  budgetCents: z.number().int().min(0).default(0),
});

categoryRoutes.get('/', (c) => {
  const user = c.get('user');
  return c.json({ categories: getUserCategories(user.id) });
});

categoryRoutes.post('/', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);
  }

  const db = getDb();
  const id = generateId('cat');
  const now = new Date().toISOString();
  const maxOrder = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories WHERE user_id = ? AND type = ?')
    .get(user.id, parsed.data.type) as { m: number };

  db.prepare(`
    INSERT INTO categories (id, user_id, type, name, icon, color, budget_cents, sort_order, is_default, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id,
    user.id,
    parsed.data.type,
    parsed.data.name.trim(),
    parsed.data.icon,
    parsed.data.color,
    parsed.data.budgetCents,
    maxOrder.m + 1,
    now
  );

  const row = db.prepare('SELECT * FROM categories WHERE user_id = ? AND id = ?').get(user.id, id) as Record<
    string,
    unknown
  >;
  return c.json({ category: mapCategoryRow(row) }, 201);
});

categoryRoutes.patch('/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    name: z.string().min(1).max(20).optional(),
    icon: z.string().min(1).max(30).optional(),
    color: z.string().min(4).max(20).optional(),
    budgetCents: z.number().int().min(0).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: '参数无效' }, 400);

  const db = getDb();
  const existing = db.prepare('SELECT * FROM categories WHERE user_id = ? AND id = ?').get(user.id, id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return c.json({ error: '分类不存在' }, 404);

  db.prepare(`
    UPDATE categories SET name = ?, icon = ?, color = ?, budget_cents = ?
    WHERE user_id = ? AND id = ?
  `).run(
    parsed.data.name?.trim() ?? String(existing.name),
    parsed.data.icon ?? String(existing.icon),
    parsed.data.color ?? String(existing.color),
    parsed.data.budgetCents ?? Number(existing.budget_cents),
    user.id,
    id
  );

  const row = db.prepare('SELECT * FROM categories WHERE user_id = ? AND id = ?').get(user.id, id) as Record<
    string,
    unknown
  >;
  return c.json({ category: mapCategoryRow(row) });
});

categoryRoutes.delete('/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  if (id === 'other' || id === 'salary') {
    return c.json({ error: '基础兜底分类不可删除' }, 400);
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM categories WHERE user_id = ? AND id = ?').get(user.id, id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return c.json({ error: '分类不存在' }, 404);

  const fallbackId = existing.type === 'income' ? 'salary' : 'other';
  db.prepare('UPDATE transactions SET category_id = ? WHERE user_id = ? AND category_id = ?').run(fallbackId, user.id, id);
  db.prepare('DELETE FROM categories WHERE user_id = ? AND id = ?').run(user.id, id);
  return c.json({ ok: true });
});
