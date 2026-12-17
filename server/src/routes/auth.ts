import { Hono } from 'hono';
import { z } from 'zod';
import { getDb, withTransaction } from '../db/connection.js';
import { seedNewUser } from '../db/seed.js';
import { config } from '../config.js';
import { generateId, hashPassword, verifyPassword } from '../utils/crypto.js';
import {
  checkRateLimit,
  createSession,
  destroySession,
  getClientIp,
  getUserBySessionToken,
  requireAuth,
  SESSION_COOKIE,
  type AuthEnv,
} from '../utils/auth.js';
import { getCookie } from 'hono/cookie';

export const authRoutes = new Hono<AuthEnv>();

const registerSchema = z.object({
  email: z.string().email('请输入有效邮箱地址').max(120),
  password: z.string().min(6, '密码长度至少为 6 位').max(100),
  displayName: z.string().min(1).max(40).optional(),
});

const loginSchema = z.object({
  email: z.string().email('请输入有效邮箱地址'),
  password: z.string().min(1, '请输入密码'),
});

authRoutes.get('/status', (c) => {
  const resolved = getUserBySessionToken(getCookie(c, SESSION_COOKIE));
  const countRow = getDb().prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  return c.json({
    authenticated: Boolean(resolved),
    allowRegistration: config.allowRegistration,
    hasUsers: countRow.cnt > 0,
    user: resolved?.user || null,
  });
});

authRoutes.post('/register', async (c) => {
  if (!config.allowRegistration) {
    return c.json({ error: '当前站点已关闭公开注册，请联系部署者开启 ALLOW_REGISTRATION' }, 403);
  }
  const ip = getClientIp(c);
  if (!checkRateLimit(`reg:${ip}`, 10, 15 * 60 * 1000)) {
    return c.json({ error: '注册请求过于频繁，请 15 分钟后再试' }, 429);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  const displayName = (parsed.data.displayName || email.split('@')[0] || '用户').trim();
  const db = getDb();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) {
    return c.json({ error: '该邮箱已被注册，请直接登录' }, 409);
  }

  const userId = generateId('usr');
  const now = new Date().toISOString();

  withTransaction((txDb) => {
    txDb.prepare(`
      INSERT INTO users (id, email, password_hash, display_name, base_currency, monthly_budget_cents, created_at)
      VALUES (?, ?, ?, ?, 'CNY', 800000, ?)
    `).run(userId, email, hashPassword(parsed.data.password), displayName, now);

    seedNewUser(txDb, userId);
  });

  createSession(c, userId);

  return c.json({
    user: {
      id: userId,
      email,
      displayName,
      baseCurrency: 'CNY',
      monthlyBudgetCents: 800000,
      createdAt: now,
    },
  }, 201);
});

authRoutes.post('/login', async (c) => {
  const ip = getClientIp(c);
  if (!checkRateLimit(`login:${ip}`, 20, 15 * 60 * 1000)) {
    return c.json({ error: '登录尝试次数过多，请稍后再试' }, 429);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as Record<string, unknown> | undefined;
  if (!row || !verifyPassword(parsed.data.password, String(row.password_hash))) {
    return c.json({ error: '邮箱或密码错误' }, 401);
  }

  createSession(c, String(row.id));

  return c.json({
    user: {
      id: String(row.id),
      email: String(row.email),
      displayName: String(row.display_name),
      baseCurrency: String(row.base_currency),
      monthlyBudgetCents: Number(row.monthly_budget_cents),
      createdAt: String(row.created_at),
    },
  });
});

authRoutes.post('/logout', (c) => {
  destroySession(c);
  return c.json({ ok: true });
});

authRoutes.post('/password', requireAuth, async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6, '新密码至少 6 位').max(100),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);
  }

  const db = getDb();
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as { password_hash: string } | undefined;
  if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    return c.json({ error: '当前密码不正确' }, 400);
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(parsed.data.newPassword), user.id);
  return c.json({ ok: true });
});
