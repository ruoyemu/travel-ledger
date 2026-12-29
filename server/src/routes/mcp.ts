import { Hono } from 'hono';
import { getDb } from '../db/connection.js';
import { resolveUserByMcpToken } from '../utils/auth.js';
import { generateId } from '../utils/crypto.js';
import {
  createTransactionRecord,
  getUserAccounts,
  getUserCategories,
  mapLoanRow,
  mapPlanRow,
  mapSubRow,
  mapTransactionRow,
  updateTransactionRecord,
} from '../services/ledger.js';
import { getCachedFxRates } from '../services/rates.js';
import { formatMoney, todayIsoDate } from '../utils/money.js';
import type { CurrencyCode } from '../../../shared/types.js';

export const mcpRoutes = new Hono();

const MCP_TOOLS = [
  {
    name: 'get_overview',
    description: '获取用户当前总净资产、本月收支统计、月度预算进度与汇率快照',
    inputSchema: {
      type: 'object',
      properties: {
        month: { type: 'string', description: '可选月份 YYYY-MM，默认当前月' },
      },
    },
  },
  {
    name: 'list_accounts',
    description: '列出用户的全部正资产账户、币种及当前余额',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_transactions',
    description: '查询账单明细列表（支持按月份、类型、关键词筛选）',
    inputSchema: {
      type: 'object',
      properties: {
        month: { type: 'string', description: '可选 YYYY-MM' },
        type: { type: 'string', enum: ['expense', 'income', 'transfer'] },
        keyword: { type: 'string' },
        limit: { type: 'number', default: 30 },
      },
    },
  },
  {
    name: 'list_schedules',
    description: '列出用户的预计支出计划、周期订阅与未结清借贷往来',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'create_transaction',
    description: '新增一笔支出或收入账单（确认模式下进入待确认队列，直通模式下立即入账）',
    inputSchema: {
      type: 'object',
      required: ['type', 'amountYuan'],
      properties: {
        type: { type: 'string', enum: ['expense', 'income'] },
        amountYuan: { type: 'number', description: '金额（账户原币种主单位，例如 38.5）' },
        accountId: { type: 'string', description: '资金账户 ID 或账户名称，缺省使用第一个账户' },
        categoryId: { type: 'string', description: '分类 ID 或分类名称' },
        date: { type: 'string', description: 'YYYY-MM-DD，默认今天' },
        note: { type: 'string', description: '账单备注说明' },
        isRefund: { type: 'boolean', description: '是否为退款冲抵支出' },
      },
    },
  },
  {
    name: 'create_transfer',
    description: '在两个账户间新增一笔转账（支持跨币种指定转入金额）',
    inputSchema: {
      type: 'object',
      required: ['fromAccountId', 'toAccountId', 'amountYuan'],
      properties: {
        fromAccountId: { type: 'string' },
        toAccountId: { type: 'string' },
        amountYuan: { type: 'number' },
        toAmountYuan: { type: 'number', description: '跨币种转账时目标账户实际到账金额' },
        date: { type: 'string' },
        note: { type: 'string' },
      },
    },
  },
  {
    name: 'update_transaction',
    description: '修改已有账单的备注、分类、日期或金额（确认模式下进入待确认队列）',
    inputSchema: {
      type: 'object',
      required: ['transactionId'],
      properties: {
        transactionId: { type: 'string' },
        amountYuan: { type: 'number' },
        categoryId: { type: 'string' },
        date: { type: 'string' },
        note: { type: 'string' },
      },
    },
  },
  {
    name: 'create_planned_expense',
    description: '新增一条预计支出提醒（如抢票、预售尾款）',
    inputSchema: {
      type: 'object',
      required: ['title', 'amountYuan', 'targetDate'],
      properties: {
        title: { type: 'string' },
        amountYuan: { type: 'number' },
        targetDate: { type: 'string', description: 'YYYY-MM-DD' },
        remindTime: { type: 'string', description: 'HH:mm，默认 10:00' },
        accountId: { type: 'string' },
        note: { type: 'string' },
      },
    },
  },
];

function resolveAccountId(userId: string, hint?: string): string {
  const accounts = getUserAccounts(userId);
  if (accounts.length === 0) throw new Error('用户尚未创建资金账户');
  if (!hint) return accounts[0].id;
  const exact = accounts.find((a) => a.id === hint || a.name === hint);
  if (exact) return exact.id;
  const fuzzy = accounts.find((a) => a.name.toLowerCase().includes(hint.toLowerCase()));
  return fuzzy ? fuzzy.id : accounts[0].id;
}

function resolveCategoryId(userId: string, type: 'expense' | 'income', hint?: string): string {
  const categories = getUserCategories(userId).filter((c) => c.type === type);
  const fallback = type === 'income' ? 'salary' : 'other';
  if (!hint) return fallback;
  const exact = categories.find((c) => c.id === hint || c.name === hint);
  if (exact) return exact.id;
  const fuzzy = categories.find((c) => c.name.includes(hint) || hint.includes(c.name));
  return fuzzy ? fuzzy.id : fallback;
}

export function executeApprovedMcpPayload(
  userId: string,
  toolName: string,
  args: Record<string, unknown>
): unknown {
  if (toolName === 'create_transaction') {
    const type = args.type === 'income' ? 'income' : 'expense';
    const accountId = resolveAccountId(userId, args.accountId ? String(args.accountId) : undefined);
    const categoryId = resolveCategoryId(userId, type, args.categoryId ? String(args.categoryId) : undefined);
    const amountCents = Math.round(Math.abs(Number(args.amountYuan || 0)) * 100);
    if (amountCents <= 0) throw new Error('金额必须大于 0');
    return createTransactionRecord(userId, {
      type,
      accountId,
      categoryId,
      amountCents,
      date: typeof args.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date) ? args.date : todayIsoDate(),
      note: typeof args.note === 'string' ? args.note : '',
      isRefund: Boolean(args.isRefund),
      source: 'mcp',
    });
  }

  if (toolName === 'create_transfer') {
    const fromId = resolveAccountId(userId, String(args.fromAccountId || ''));
    const toId = resolveAccountId(userId, String(args.toAccountId || ''));
    const amountCents = Math.round(Math.abs(Number(args.amountYuan || 0)) * 100);
    const toAmountCents = args.toAmountYuan ? Math.round(Math.abs(Number(args.toAmountYuan)) * 100) : null;
    return createTransactionRecord(userId, {
      type: 'transfer',
      accountId: fromId,
      toAccountId: toId,
      amountCents,
      toAmountCents,
      date: typeof args.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date) ? args.date : todayIsoDate(),
      note: typeof args.note === 'string' ? args.note : 'MCP 转账',
      source: 'mcp',
    });
  }

  if (toolName === 'update_transaction') {
    const txId = String(args.transactionId || '');
    return updateTransactionRecord(userId, txId, {
      amountCents: args.amountYuan !== undefined ? Math.round(Math.abs(Number(args.amountYuan)) * 100) : undefined,
      categoryId: typeof args.categoryId === 'string' ? args.categoryId : undefined,
      date: typeof args.date === 'string' ? args.date : undefined,
      note: typeof args.note === 'string' ? args.note : undefined,
    });
  }

  if (toolName === 'create_planned_expense') {
    const db = getDb();
    const id = generateId('pln');
    const amountCents = Math.round(Math.abs(Number(args.amountYuan || 0)) * 100);
    const accountId = args.accountId ? resolveAccountId(userId, String(args.accountId)) : null;
    db.prepare(`
      INSERT INTO planned_expenses (id, user_id, title, amount_cents, currency, target_date, remind_time, account_id, category_id, note, done, created_at)
      VALUES (?, ?, ?, ?, 'CNY', ?, ?, ?, 'other', ?, 0, ?)
    `).run(
      id,
      userId,
      String(args.title || '预计支出'),
      amountCents,
      String(args.targetDate || todayIsoDate()),
      String(args.remindTime || '10:00'),
      accountId,
      String(args.note || ''),
      new Date().toISOString()
    );
    return { id, title: args.title, amountCents };
  }

  throw new Error(`不支持的 MCP 写操作: ${toolName}`);
}

function summarizePendingAction(userId: string, toolName: string, args: Record<string, unknown>): string {
  const accounts = getUserAccounts(userId);
  const findAccName = (hint?: unknown) => {
    if (!hint) return accounts[0]?.name || '默认账户';
    const found = accounts.find((a) => a.id === hint || a.name === hint || a.name.includes(String(hint)));
    return found?.name || String(hint);
  };

  if (toolName === 'create_transaction') {
    const label = args.type === 'income' ? '收入' : '支出';
    return `${label} ¥${Number(args.amountYuan || 0).toFixed(2)} · ${args.categoryId || '自动分类'}（${args.note || '无备注'}）· ${findAccName(args.accountId)}`;
  }
  if (toolName === 'create_transfer') {
    return `转账 ¥${Number(args.amountYuan || 0).toFixed(2)}：${findAccName(args.fromAccountId)} → ${findAccName(args.toAccountId)}`;
  }
  if (toolName === 'update_transaction') {
    return `修改账单 ${args.transactionId}：${args.note || ''}`;
  }
  if (toolName === 'create_planned_expense') {
    return `新增预计支出：${args.title} ¥${Number(args.amountYuan || 0).toFixed(2)}（${args.targetDate} ${args.remindTime || '10:00'}）`;
  }
  return `${toolName}`;
}

const WRITE_TOOLS = new Set([
  'create_transaction',
  'create_transfer',
  'update_transaction',
  'create_planned_expense',
]);

mcpRoutes.post('/', async (c) => {
  const authHeader = c.req.header('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const resolved = resolveUserByMcpToken(bearer);
  if (!resolved) {
    return c.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32001, message: 'Unauthorized: missing or invalid Bearer MCP token' },
      },
      401
    );
  }

  const rpc = await c.req.json().catch(() => null);
  if (!rpc || typeof rpc !== 'object' || rpc.jsonrpc !== '2.0') {
    return c.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC request' } }, 400);
  }

  const { id, method, params } = rpc as { id?: string | number | null; method: string; params?: Record<string, unknown> };

  if (method === 'initialize') {
    return c.json({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2025-03-26',
        capabilities: { tools: {} },
        serverInfo: { name: 'moneybook-mcp', version: '1.0.0' },
      },
    });
  }

  if (method === 'notifications/initialized' || method === 'ping') {
    return c.json({ jsonrpc: '2.0', id: id ?? null, result: {} });
  }

  if (method === 'tools/list') {
    return c.json({
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOLS },
    });
  }

  if (method === 'tools/call') {
    const toolName = String(params?.name || '');
    const args = (params?.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, unknown>;
    const userId = resolved.user.id;
    const db = getDb();

    try {
      // Read-only tools
      if (toolName === 'get_overview') {
        const month = typeof args.month === 'string' && /^\d{4}-\d{2}$/.test(args.month) ? args.month : todayIsoDate().slice(0, 7);
        const accounts = getUserAccounts(userId);
        const fx = getCachedFxRates();
        const netWorthCents = accounts.reduce(
          (sum, a) => sum + Math.round(a.balanceCents * (fx.rates[a.currency] || 1)),
          0
        );
        const txRows = (
          db.prepare(`SELECT * FROM transactions WHERE user_id = ? AND deleted_at IS NULL AND date LIKE ?`).all(userId, `${month}%`) as Array<
            Record<string, unknown>
          >
        ).map(mapTransactionRow);

        const expenseCents = txRows.filter((t) => t.type === 'expense').reduce((s, t) => s + t.baseAmountCents, 0);
        const incomeCents = txRows.filter((t) => t.type === 'income').reduce((s, t) => s + t.baseAmountCents, 0);

        return c.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    month,
                    netWorthCny: (netWorthCents / 100).toFixed(2),
                    monthExpenseCny: (expenseCents / 100).toFixed(2),
                    monthIncomeCny: (incomeCents / 100).toFixed(2),
                    monthBalanceCny: ((incomeCents - expenseCents) / 100).toFixed(2),
                    monthlyBudgetCny: (resolved.user.monthlyBudgetCents / 100).toFixed(2),
                    fxRates: fx.rates,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      if (toolName === 'list_accounts') {
        const accounts = getUserAccounts(userId).map((a) => ({
          id: a.id,
          name: a.name,
          type: a.type,
          currency: a.currency,
          balance: formatMoney(a.balanceCents, a.currency as CurrencyCode),
        }));
        return c.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(accounts, null, 2) }] },
        });
      }

      if (toolName === 'list_transactions') {
        const limit = Math.min(100, Math.max(1, Number(args.limit || 30)));
        const rows = (
          db
            .prepare(`SELECT * FROM transactions WHERE user_id = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC LIMIT 300`)
            .all(userId) as Array<Record<string, unknown>>
        ).map(mapTransactionRow);

        const filtered = rows
          .filter((t) => {
            if (args.month && !t.date.startsWith(String(args.month))) return false;
            if (args.type && t.type !== args.type) return false;
            if (args.keyword && !t.note.toLowerCase().includes(String(args.keyword).toLowerCase())) return false;
            return true;
          })
          .slice(0, limit);

        return c.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(filtered, null, 2) }] },
        });
      }

      if (toolName === 'list_schedules') {
        const plans = (
          db.prepare('SELECT * FROM planned_expenses WHERE user_id = ? AND done = 0 AND deleted_at IS NULL').all(userId) as Array<
            Record<string, unknown>
          >
        ).map(mapPlanRow);
        const subs = (
          db.prepare('SELECT * FROM subscriptions WHERE user_id = ? AND active = 1 AND deleted_at IS NULL').all(userId) as Array<
            Record<string, unknown>
          >
        ).map(mapSubRow);
        const loans = (
          db.prepare('SELECT * FROM loans WHERE user_id = ? AND settled = 0 AND deleted_at IS NULL').all(userId) as Array<
            Record<string, unknown>
          >
        ).map(mapLoanRow);
        return c.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify({ plans, subscriptions: subs, loans }, null, 2) }] },
        });
      }

      // Write tools (NO permanent delete exposed; confirm mode enqueues asynchronously)
      if (WRITE_TOOLS.has(toolName)) {
        if (resolved.mcpMode === 'confirm') {
          const pendingId = generateId('mcpp');
          const summary = summarizePendingAction(userId, toolName, args);
          db.prepare(`
            INSERT INTO mcp_pending_actions (id, user_id, tool_name, summary, payload_json, status, created_at)
            VALUES (?, ?, ?, ?, ?, 'pending', ?)
          `).run(pendingId, userId, toolName, summary, JSON.stringify(args), new Date().toISOString());

          return c.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    status: 'pending_confirmation',
                    pendingId,
                    summary,
                    message: '已提交至 MoneyBook 待确认队列，请在网页端「设置 -> MCP Server 控制台」点击批准入账。',
                  }),
                },
              ],
            },
          });
        }

        // Direct mode
        const executed = executeApprovedMcpPayload(userId, toolName, args);
        return c.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify({ status: 'executed', data: executed }) }],
          },
        });
      }

      return c.json({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Tool not found: ${toolName}` },
      });
    } catch (err) {
      return c.json({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err instanceof Error ? err.message : '执行工具失败' }],
        },
      });
    }
  }

  return c.json({ jsonrpc: '2.0', id: id ?? null, error: { code: -32601, message: `Method not found: ${method}` } });
});
