import { Hono } from 'hono';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { requireAuth, type AuthEnv } from '../utils/auth.js';
import { encryptSecret, generateToken, maskApiKey } from '../utils/crypto.js';
import { getCachedFxRates, refreshFxRatesFromPublicApi } from '../services/rates.js';
import { sendUserWebhook } from '../utils/webhook.js';
import { executeApprovedMcpPayload } from './mcp.js';
import type { McpPendingAction, UserSettings, WebhookProvider } from '../../../shared/types.js';

export const settingsRoutes = new Hono<AuthEnv>();
settingsRoutes.use('*', requireAuth);

function getUserSettingsRecord(userId: string): UserSettings {
  const db = getDb();
  const userRow = db.prepare('SELECT monthly_budget_cents FROM users WHERE id = ?').get(userId) as
    | { monthly_budget_cents: number }
    | undefined;
  const row = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId) as Record<string, unknown>;

  return {
    theme: (String(row?.theme || 'mist') as UserSettings['theme']),
    glassBlur: Number(row?.glass_blur ?? 16),
    cardOpacity: Number(row?.card_opacity ?? 78),
    monthlyBudgetCents: Number(userRow?.monthly_budget_cents ?? 800000),
    aiBaseUrl: String(row?.ai_base_url || 'https://generativelanguage.googleapis.com/v1beta/openai'),
    aiModel: String(row?.ai_model || 'gemini-2.5-flash'),
    hasAiApiKey: Boolean(row?.ai_api_key_enc),
    aiApiKeyHint: String(row?.ai_api_key_hint || ''),
    aiDedupEnabled: Boolean(row?.ai_dedup_enabled ?? 1),
    aiPrivacyMode: Boolean(row?.ai_privacy_mode ?? 1),
    mcpMode: row?.mcp_mode === 'direct' ? 'direct' : 'confirm',
    mcpToken: String(row?.mcp_token || ''),
    webhookProvider: (String(row?.webhook_provider || 'none') as WebhookProvider),
    webhookUrl: String(row?.webhook_url || ''),
    webhookExtra: String(row?.webhook_extra || ''),
    webhookEnabled: Boolean(row?.webhook_enabled),
  };
}

settingsRoutes.get('/', (c) => {
  const user = c.get('user');
  const db = getDb();
  const pendingRows = db
    .prepare(`SELECT * FROM mcp_pending_actions WHERE user_id = ? AND status = 'pending' ORDER BY created_at DESC`)
    .all(user.id) as Array<Record<string, unknown>>;

  const pendingActions: McpPendingAction[] = pendingRows.map((r) => ({
    id: String(r.id),
    toolName: String(r.tool_name),
    summary: String(r.summary),
    payload: JSON.parse(String(r.payload_json || '{}')),
    status: String(r.status) as McpPendingAction['status'],
    createdAt: String(r.created_at),
  }));

  return c.json({
    settings: getUserSettingsRecord(user.id),
    fxRates: getCachedFxRates(),
    mcpPendingActions: pendingActions,
  });
});

settingsRoutes.patch('/', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    theme: z.enum(['mist', 'obsidian', 'latte', 'aurora', 'sakura']).optional(),
    glassBlur: z.number().int().min(0).max(32).optional(),
    cardOpacity: z.number().int().min(35).max(100).optional(),
    monthlyBudgetCents: z.number().int().min(10000).optional(),
    aiBaseUrl: z.string().url().max(300).optional(),
    aiModel: z.string().min(1).max(120).optional(),
    aiApiKey: z.string().max(300).optional(), // Pass '' to clear, omit to keep unchanged
    aiDedupEnabled: z.boolean().optional(),
    aiPrivacyMode: z.boolean().optional(),
    mcpMode: z.enum(['confirm', 'direct']).optional(),
    webhookProvider: z.enum(['none', 'bark', 'feishu', 'wecom', 'telegram', 'generic']).optional(),
    webhookUrl: z.string().max(500).optional(),
    webhookExtra: z.string().max(200).optional(),
    webhookEnabled: z.boolean().optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || '参数无效' }, 400);
  }

  const db = getDb();
  const cur = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(user.id) as Record<string, unknown>;
  const now = new Date().toISOString();

  let encKey = String(cur.ai_api_key_enc || '');
  let keyHint = String(cur.ai_api_key_hint || '');
  if (parsed.data.aiApiKey !== undefined) {
    const trimmed = parsed.data.aiApiKey.trim();
    if (trimmed === '') {
      encKey = '';
      keyHint = '';
    } else {
      encKey = encryptSecret(trimmed);
      keyHint = maskApiKey(trimmed);
    }
  }

  if (parsed.data.monthlyBudgetCents !== undefined) {
    db.prepare('UPDATE users SET monthly_budget_cents = ? WHERE id = ?').run(parsed.data.monthlyBudgetCents, user.id);
  }

  db.prepare(`
    UPDATE user_settings
    SET theme = ?, glass_blur = ?, card_opacity = ?,
        ai_base_url = ?, ai_model = ?, ai_api_key_enc = ?, ai_api_key_hint = ?,
        ai_dedup_enabled = ?, ai_privacy_mode = ?,
        mcp_mode = ?,
        webhook_provider = ?, webhook_url = ?, webhook_extra = ?, webhook_enabled = ?,
        updated_at = ?
    WHERE user_id = ?
  `).run(
    parsed.data.theme ?? String(cur.theme),
    parsed.data.glassBlur ?? Number(cur.glass_blur),
    parsed.data.cardOpacity ?? Number(cur.card_opacity),
    parsed.data.aiBaseUrl ?? String(cur.ai_base_url),
    parsed.data.aiModel ?? String(cur.ai_model),
    encKey,
    keyHint,
    parsed.data.aiDedupEnabled !== undefined ? (parsed.data.aiDedupEnabled ? 1 : 0) : Number(cur.ai_dedup_enabled),
    parsed.data.aiPrivacyMode !== undefined ? (parsed.data.aiPrivacyMode ? 1 : 0) : Number(cur.ai_privacy_mode),
    parsed.data.mcpMode ?? String(cur.mcp_mode),
    parsed.data.webhookProvider ?? String(cur.webhook_provider),
    parsed.data.webhookUrl !== undefined ? parsed.data.webhookUrl.trim() : String(cur.webhook_url),
    parsed.data.webhookExtra !== undefined ? parsed.data.webhookExtra.trim() : String(cur.webhook_extra),
    parsed.data.webhookEnabled !== undefined ? (parsed.data.webhookEnabled ? 1 : 0) : Number(cur.webhook_enabled),
    now,
    user.id
  );

  return c.json({ settings: getUserSettingsRecord(user.id) });
});

settingsRoutes.post('/mcp-token/rotate', (c) => {
  const user = c.get('user');
  const nextToken = `mb_${generateToken(24)}`;
  getDb()
    .prepare('UPDATE user_settings SET mcp_token = ?, updated_at = ? WHERE user_id = ?')
    .run(nextToken, new Date().toISOString(), user.id);
  return c.json({ mcpToken: nextToken });
});

settingsRoutes.post('/mcp-pending/:id/approve', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM mcp_pending_actions WHERE id = ? AND user_id = ? AND status = 'pending'`)
    .get(id, user.id) as Record<string, unknown> | undefined;
  if (!row) return c.json({ error: '待确认请求不存在或已处理' }, 404);

  try {
    const payload = JSON.parse(String(row.payload_json || '{}'));
    const result = executeApprovedMcpPayload(user.id, String(row.tool_name), payload);
    db.prepare(`UPDATE mcp_pending_actions SET status = 'approved', resolved_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      id
    );
    return c.json({ ok: true, result });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '执行失败' }, 400);
  }
});

settingsRoutes.post('/mcp-pending/:id/reject', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const res = getDb()
    .prepare(`UPDATE mcp_pending_actions SET status = 'rejected', resolved_at = ? WHERE id = ? AND user_id = ? AND status = 'pending'`)
    .run(new Date().toISOString(), id, user.id);
  if (!res.changes) return c.json({ error: '待确认请求不存在或已处理' }, 404);
  return c.json({ ok: true });
});

settingsRoutes.post('/webhook/test', async (c) => {
  const user = c.get('user');
  const settings = getUserSettingsRecord(user.id);
  const res = await sendUserWebhook({
    provider: settings.webhookProvider,
    url: settings.webhookUrl,
    extra: settings.webhookExtra,
    title: 'MoneyBook 提醒通道测试',
    body: `恭喜！您的 ${settings.webhookProvider} 提醒通道已连通，后续预计支出与订阅到期将自动推送到这里。`,
  });
  return c.json(res, res.ok ? 200 : 400);
});

settingsRoutes.post('/rates/refresh', async (c) => {
  const res = await refreshFxRatesFromPublicApi();
  return c.json({ ...res, fxRates: getCachedFxRates() }, res.ok ? 200 : 502);
});
