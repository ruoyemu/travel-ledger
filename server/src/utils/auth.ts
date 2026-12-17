import type { Context, Next } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { getDb } from '../db/connection.js';
import { config } from '../config.js';
import { generateId, generateToken, sha256 } from './crypto.js';
import type { UserProfile } from '../../../shared/types.js';

export const SESSION_COOKIE = 'mb_session';

export interface AuthEnv {
  Variables: {
    user: UserProfile;
    sessionId: string;
  };
}

// In-memory rate limiter for auth endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxAttempts: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function getClientIp(c: Context): string {
  return (
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1'
  );
}

export function createSession(c: Context, userId: string): void {
  const db = getDb();
  const rawToken = generateToken(32);
  const tokenHash = sha256(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + config.sessionTtlDays * 86400 * 1000);

  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(generateId('ses'), userId, tokenHash, expires.toISOString(), now.toISOString());

  setCookie(c, SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.nodeEnv === 'production' && c.req.header('x-forwarded-proto') === 'https',
    path: '/',
    maxAge: config.sessionTtlDays * 86400,
  });
}

export function destroySession(c: Context): void {
  const rawToken = getCookie(c, SESSION_COOKIE);
  if (rawToken) {
    const db = getDb();
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(rawToken));
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

export function getUserBySessionToken(rawToken: string | undefined): { user: UserProfile; sessionId: string } | null {
  if (!rawToken) return null;
  const db = getDb();
  const row = db.prepare(`
    SELECT s.id AS session_id, s.expires_at,
           u.id, u.email, u.display_name, u.base_currency, u.monthly_budget_cents, u.created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `).get(sha256(rawToken)) as Record<string, unknown> | undefined;

  if (!row) return null;
  if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(String(row.session_id));
    return null;
  }

  return {
    sessionId: String(row.session_id),
    user: {
      id: String(row.id),
      email: String(row.email),
      displayName: String(row.display_name),
      baseCurrency: (String(row.base_currency) as UserProfile['baseCurrency']) || 'CNY',
      monthlyBudgetCents: Number(row.monthly_budget_cents || 800000),
      createdAt: String(row.created_at),
    },
  };
}

export async function requireAuth(c: Context<AuthEnv>, next: Next) {
  const rawToken = getCookie(c, SESSION_COOKIE);
  const resolved = getUserBySessionToken(rawToken);
  if (!resolved) {
    return c.json({ error: '未登录或会话已过期' }, 401);
  }
  c.set('user', resolved.user);
  c.set('sessionId', resolved.sessionId);
  await next();
}

export function resolveUserByMcpToken(bearerToken: string): { user: UserProfile; mcpMode: 'confirm' | 'direct' } | null {
  if (!bearerToken) return null;
  const db = getDb();
  const row = db.prepare(`
    SELECT u.id, u.email, u.display_name, u.base_currency, u.monthly_budget_cents, u.created_at,
           us.mcp_mode
    FROM user_settings us
    JOIN users u ON u.id = us.user_id
    WHERE us.mcp_token = ?
  `).get(bearerToken.trim()) as Record<string, unknown> | undefined;

  if (!row) return null;
  return {
    mcpMode: row.mcp_mode === 'direct' ? 'direct' : 'confirm',
    user: {
      id: String(row.id),
      email: String(row.email),
      displayName: String(row.display_name),
      baseCurrency: (String(row.base_currency) as UserProfile['baseCurrency']) || 'CNY',
      monthlyBudgetCents: Number(row.monthly_budget_cents || 800000),
      createdAt: String(row.created_at),
    },
  };
}
