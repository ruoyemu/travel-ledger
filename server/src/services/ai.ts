import { getDb } from '../db/connection.js';
import { decryptSecret } from '../utils/crypto.js';
import type { AccountItem, CategoryItem } from '../../../shared/types.js';

export interface UserAiConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
  dedupEnabled: boolean;
  privacyMode: boolean;
}

export function getUserAiConfig(userId: string): UserAiConfig {
  const db = getDb();
  const row = db.prepare(`
    SELECT ai_base_url, ai_model, ai_api_key_enc, ai_dedup_enabled, ai_privacy_mode
    FROM user_settings
    WHERE user_id = ?
  `).get(userId) as Record<string, unknown> | undefined;

  if (!row) {
    return {
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-2.5-flash',
      apiKey: '',
      dedupEnabled: true,
      privacyMode: true,
    };
  }

  return {
    baseUrl: String(row.ai_base_url || 'https://generativelanguage.googleapis.com/v1beta/openai').replace(/\/+$/, ''),
    model: String(row.ai_model || 'gemini-2.5-flash'),
    apiKey: decryptSecret(String(row.ai_api_key_enc || '')),
    dedupEnabled: Boolean(row.ai_dedup_enabled),
    privacyMode: Boolean(row.ai_privacy_mode),
  };
}

async function callOpenAiCompatible(
  cfg: UserAiConfig,
  messages: unknown[],
  opts?: { jsonMode?: boolean; maxTokens?: number }
): Promise<string> {
  if (!cfg.apiKey) {
    throw new Error('请先在「设置 -> AI 多模态识图与洞察配置」中填写您自己的 API Key（BYOK 模式）');
  }

  const endpoint = cfg.baseUrl.endsWith('/chat/completions')
    ? cfg.baseUrl
    : `${cfg.baseUrl}/chat/completions`;

  const body: Record<string, unknown> = {
    model: cfg.model,
    messages,
    temperature: 0.2,
    max_tokens: opts?.maxTokens ?? 2048,
  };
  if (opts?.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`AI 接口返回 ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('AI 接口返回内容为空');
  }
  return content;
}

function extractJsonObject(raw: string): unknown {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('AI 返回格式无法解析为 JSON');
  }
}

export interface ParsedBillCandidate {
  type: 'expense' | 'income' | 'transfer';
  date: string;
  amount: number; // yuan / main unit
  currency: 'CNY' | 'USD' | 'EUR' | 'JPY' | 'HKD' | 'GBP' | 'KRW' | 'USDT';
  categoryId: string;
  accountId: string;
  note: string;
  confidence?: number;
}

export async function analyzeVisionImageInMemory(opts: {
  userId: string;
  imageDataUrl: string; // Kept purely in RAM, NEVER written to disk
  accounts: AccountItem[];
  categories: CategoryItem[];
  today: string;
}): Promise<ParsedBillCandidate[]> {
  const cfg = getUserAiConfig(opts.userId);
  const accList = opts.accounts.map((a) => `${a.id}: ${a.name} (${a.currency})`).join(', ');
  const expCats = opts.categories.filter((c) => c.type === 'expense').map((c) => `${c.id}: ${c.name}`).join(', ');
  const incCats = opts.categories.filter((c) => c.type === 'income').map((c) => `${c.id}: ${c.name}`).join(', ');

  const systemPrompt = `你是专业个人记账助手。请识别图片中的全部消费小票或账单明细，返回严格 JSON 对象：
{"items":[{"type":"expense"|"income"|"transfer","date":"YYYY-MM-DD","amount":数字(元,正数),"currency":"CNY"|"USD"|"HKD"|"USDT","categoryId":"分类ID","accountId":"账户ID","note":"简短商户与内容"}]}
可用账户: ${accList}
可用支出分类: ${expCats}
可用收入分类: ${incCats}
如果图片里没有年份，默认使用 ${opts.today.slice(0, 4)} 年；没有具体日期使用 ${opts.today}。不要输出任何额外说明。`;

  const raw = await callOpenAiCompatible(
    cfg,
    [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: '请提取这张图片中的所有收支明细，按 JSON 格式输出。' },
          { type: 'image_url', image_url: { url: opts.imageDataUrl } },
        ],
      },
    ],
    { jsonMode: true }
  );

  const parsed = extractJsonObject(raw) as { items?: ParsedBillCandidate[] };
  return Array.isArray(parsed.items) ? parsed.items : [];
}

export async function parseNaturalLanguageBills(opts: {
  userId: string;
  text: string;
  accounts: AccountItem[];
  categories: CategoryItem[];
  today: string;
}): Promise<ParsedBillCandidate[]> {
  const cfg = getUserAiConfig(opts.userId);
  const accList = opts.accounts.map((a) => `${a.id}: ${a.name} (${a.currency})`).join(', ');
  const expCats = opts.categories.filter((c) => c.type === 'expense').map((c) => `${c.id}: ${c.name}`).join(', ');
  const incCats = opts.categories.filter((c) => c.type === 'income').map((c) => `${c.id}: ${c.name}`).join(', ');

  const systemPrompt = `你是个人记账自然语言解析器。今天日期是 ${opts.today}。
将用户输入拆分为一笔或多笔账单，严格返回 JSON：
{"items":[{"type":"expense"|"income"|"transfer","date":"YYYY-MM-DD","amount":数字(正数),"currency":"CNY"|"USD"|"HKD"|"USDT","categoryId":"分类ID","accountId":"账户ID","note":"简短备注"}]}
可用账户: ${accList}
可用支出分类: ${expCats}
可用收入分类: ${incCats}`;

  const raw = await callOpenAiCompatible(
    cfg,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: opts.text },
    ],
    { jsonMode: true }
  );

  const parsed = extractJsonObject(raw) as { items?: ParsedBillCandidate[] };
  return Array.isArray(parsed.items) ? parsed.items : [];
}

export async function generateFinancialInsight(opts: {
  userId: string;
  periodLabel: string;
  expenseYuan: number;
  incomeYuan: number;
  budgetYuan: number;
  topCategories: Array<{ name: string; yuan: number; pct: number }>;
  sampleNotes?: string[];
}): Promise<string> {
  const cfg = getUserAiConfig(opts.userId);

  const payload = {
    period: opts.periodLabel,
    income_cny: opts.incomeYuan,
    expense_cny: opts.expenseYuan,
    budget_cny: opts.budgetYuan,
    savings_rate_pct: opts.incomeYuan > 0 ? Math.round(((opts.incomeYuan - opts.expenseYuan) / opts.incomeYuan) * 100) : 0,
    top_categories: opts.topCategories,
    ...(cfg.privacyMode ? {} : { recent_notes: opts.sampleNotes?.slice(0, 8) }),
  };

  // Fallback deterministic summary when user hasn't set BYOK key yet
  if (!cfg.apiKey) {
    const topStr = opts.topCategories[0]
      ? `支出占比最高为「${opts.topCategories[0].name}」（¥${opts.topCategories[0].yuan.toFixed(2)}，${opts.topCategories[0].pct}%）`
      : '当前周期暂无明显大额集中消费';
    const budgetPct = opts.budgetYuan > 0 ? Math.round((opts.expenseYuan / opts.budgetYuan) * 100) : 0;
    return `${opts.periodLabel}累计支出 ¥${opts.expenseYuan.toFixed(2)}、收入 ¥${opts.incomeYuan.toFixed(2)}，${topStr}；预算使用率约 ${budgetPct}%。（配置您自己的 AI API Key 后可解锁大模型深度洞察）`;
  }

  return await callOpenAiCompatible(
    cfg,
    [
      {
        role: 'system',
        content: '你是专业且克制的个人财务顾问。根据聚合统计数据给出 2-3 句简明中文财务洞察与可执行建议（不超过 130 字），不要使用 Markdown 标题。',
      },
      { role: 'user', content: JSON.stringify(payload) },
    ],
    { maxTokens: 300 }
  );
}

export async function classifyCsvRowsWithAi(opts: {
  userId: string;
  rows: Array<{ tempId: string; type: 'expense' | 'income'; merchant: string; note: string }>;
  categories: CategoryItem[];
}): Promise<Record<string, string>> {
  const cfg = getUserAiConfig(opts.userId);
  const expCats = opts.categories.filter((c) => c.type === 'expense').map((c) => `${c.id}: ${c.name}`).join(', ');
  const incCats = opts.categories.filter((c) => c.type === 'income').map((c) => `${c.id}: ${c.name}`).join(', ');

  const raw = await callOpenAiCompatible(
    cfg,
    [
      {
        role: 'system',
        content: `根据商户和备注为账单匹配最合适的分类 ID，严格返回 JSON 对象 {"mapping":{"tempId":"categoryId"}}。
支出分类: ${expCats}
收入分类: ${incCats}`,
      },
      { role: 'user', content: JSON.stringify(opts.rows.slice(0, 50)) },
    ],
    { jsonMode: true, maxTokens: 1500 }
  );

  const parsed = extractJsonObject(raw) as { mapping?: Record<string, string> };
  return parsed.mapping || {};
}

export async function testUserAiConnection(userId: string): Promise<{ ok: boolean; latencyMs: number; reply?: string; error?: string }> {
  const cfg = getUserAiConfig(userId);
  const started = Date.now();
  try {
    const reply = await callOpenAiCompatible(
      cfg,
      [{ role: 'user', content: 'Reply with OK only.' }],
      { maxTokens: 16 }
    );
    return { ok: true, latencyMs: Date.now() - started, reply };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : '连接失败',
    };
  }
}
