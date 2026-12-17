import { Hono } from 'hono';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { requireAuth, type AuthEnv } from '../utils/auth.js';
import { getUserAccounts, getUserCategories, mapTransactionRow } from '../services/ledger.js';
import {
  analyzeVisionImageInMemory,
  classifyCsvRowsWithAi,
  generateFinancialInsight,
  getUserAiConfig,
  parseNaturalLanguageBills,
  testUserAiConnection,
} from '../services/ai.js';
import { todayIsoDate } from '../utils/money.js';

export const aiRoutes = new Hono<AuthEnv>();
aiRoutes.use('*', requireAuth);

aiRoutes.post('/test', async (c) => {
  const user = c.get('user');
  const result = await testUserAiConnection(user.id);
  return c.json(result, result.ok ? 200 : 400);
});

// Memory-only Vision OCR & batch bill extraction (image is NEVER saved to disk)
aiRoutes.post('/vision', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    imageDataUrl: z.string().min(30, '请上传有效图片').max(12_000_000, '图片体积过大，请压缩至 8MB 以内'),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || '图片参数无效' }, 400);
  }

  try {
    const accounts = getUserAccounts(user.id);
    const categories = getUserCategories(user.id);
    const items = await analyzeVisionImageInMemory({
      userId: user.id,
      imageDataUrl: parsed.data.imageDataUrl,
      accounts,
      categories,
      today: todayIsoDate(),
    });

    // Dedup check against existing active transactions
    const cfg = getUserAiConfig(user.id);
    const db = getDb();
    const existingRows = db
      .prepare(`SELECT * FROM transactions WHERE user_id = ? AND deleted_at IS NULL ORDER BY date DESC LIMIT 400`)
      .all(user.id) as Array<Record<string, unknown>>;
    const existingKeys = new Set(
      existingRows.map((r) => {
        const tx = mapTransactionRow(r);
        return `${tx.date}|${Math.abs(tx.amountCents)}`;
      })
    );

    const accIds = new Set(accounts.map((a) => a.id));
    const catIds = new Set(categories.map((cat) => cat.id));
    const defaultAccId = accounts[0]?.id || '';

    const normalized = items.map((it, idx) => {
      const amountCents = Math.round(Math.abs(Number(it.amount || 0)) * 100);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(it.date) ? it.date : todayIsoDate();
      const type = it.type === 'income' || it.type === 'transfer' ? it.type : 'expense';
      const isDuplicate = cfg.dedupEnabled && existingKeys.has(`${date}|${amountCents}`);
      return {
        tempId: `vis_${Date.now()}_${idx}`,
        type,
        date,
        amountCents,
        currency: it.currency || 'CNY',
        accountId: accIds.has(it.accountId) ? it.accountId : defaultAccId,
        categoryId: type === 'transfer' ? 'transfer' : catIds.has(it.categoryId) ? it.categoryId : type === 'income' ? 'salary' : 'other',
        note: (it.note || 'AI 识图账单').slice(0, 120),
        isDuplicate,
        selected: !isDuplicate && amountCents > 0,
      };
    });

    return c.json({ candidates: normalized });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'AI 识图失败' }, 400);
  }
});

aiRoutes.post('/chat-parse', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({ text: z.string().min(2).max(1000) });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: '请输入自然语言账单描述' }, 400);

  try {
    const accounts = getUserAccounts(user.id);
    const categories = getUserCategories(user.id);
    const items = await parseNaturalLanguageBills({
      userId: user.id,
      text: parsed.data.text,
      accounts,
      categories,
      today: todayIsoDate(),
    });
    const accIds = new Set(accounts.map((a) => a.id));
    const catIds = new Set(categories.map((cat) => cat.id));
    const defaultAccId = accounts[0]?.id || '';

    return c.json({
      candidates: items.map((it, idx) => {
        const type = it.type === 'income' || it.type === 'transfer' ? it.type : 'expense';
        return {
          tempId: `chat_${Date.now()}_${idx}`,
          type,
          date: /^\d{4}-\d{2}-\d{2}$/.test(it.date) ? it.date : todayIsoDate(),
          amountCents: Math.round(Math.abs(Number(it.amount || 0)) * 100),
          accountId: accIds.has(it.accountId) ? it.accountId : defaultAccId,
          categoryId: type === 'transfer' ? 'transfer' : catIds.has(it.categoryId) ? it.categoryId : type === 'income' ? 'salary' : 'other',
          note: (it.note || '').slice(0, 120),
        };
      }),
    });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '解析失败' }, 400);
  }
});

aiRoutes.post('/insights', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => ({}));
  const schema = z.object({
    periodKey: z.string().min(4).max(20),
    periodLabel: z.string().min(2).max(40),
    expenseCents: z.number(),
    incomeCents: z.number(),
    budgetCents: z.number(),
    topCategories: z.array(z.object({ name: z.string(), cents: z.number(), pct: z.number() })).default([]),
    sampleNotes: z.array(z.string()).optional(),
    forceRefresh: z.boolean().optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: '参数无效' }, 400);

  const db = getDb();
  if (!parsed.data.forceRefresh) {
    const cached = db
      .prepare('SELECT insight_text, updated_at FROM ai_insights_cache WHERE user_id = ? AND period_key = ?')
      .get(user.id, parsed.data.periodKey) as { insight_text: string; updated_at: string } | undefined;
    if (cached) {
      return c.json({ insight: cached.insight_text, cached: true, updatedAt: cached.updated_at });
    }
  }

  try {
    const insight = await generateFinancialInsight({
      userId: user.id,
      periodLabel: parsed.data.periodLabel,
      expenseYuan: parsed.data.expenseCents / 100,
      incomeYuan: parsed.data.incomeCents / 100,
      budgetYuan: parsed.data.budgetCents / 100,
      topCategories: parsed.data.topCategories.map((c) => ({ name: c.name, yuan: c.cents / 100, pct: c.pct })),
      sampleNotes: parsed.data.sampleNotes,
    });

    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO ai_insights_cache (user_id, period_key, insight_text, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id, period_key) DO UPDATE SET insight_text = excluded.insight_text, updated_at = excluded.updated_at
    `).run(user.id, parsed.data.periodKey, insight, now);

    return c.json({ insight, cached: false, updatedAt: now });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '生成洞察失败' }, 400);
  }
});

aiRoutes.post('/csv-classify', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    rows: z.array(
      z.object({
        tempId: z.string(),
        type: z.enum(['expense', 'income']),
        merchant: z.string(),
        note: z.string(),
      })
    ).min(1).max(60),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return c.json({ error: '参数无效' }, 400);

  try {
    const categories = getUserCategories(user.id);
    const mapping = await classifyCsvRowsWithAi({
      userId: user.id,
      rows: parsed.data.rows,
      categories,
    });
    return c.json({ mapping });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'AI 分类失败' }, 400);
  }
});
