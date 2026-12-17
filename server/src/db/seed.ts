import type { DatabaseSync } from 'node:sqlite';
import { generateId, generateToken } from '../utils/crypto.js';

export const DEFAULT_EXPENSE_CATEGORIES = [
  { id: 'food', name: '餐饮美食', icon: 'utensils', color: '#f97316', budgetCents: 220000 },
  { id: 'shopping', name: '日用购物', icon: 'shopping-bag', color: '#ec4899', budgetCents: 150000 },
  { id: 'transport', name: '交通出行', icon: 'car', color: '#3b82f6', budgetCents: 60000 },
  { id: 'digital', name: '数码娱乐', icon: 'headphones', color: '#8b5cf6', budgetCents: 180000 },
  { id: 'housing', name: '居住水电', icon: 'home', color: '#14b8a6', budgetCents: 120000 },
  { id: 'health', name: '医疗健康', icon: 'heart-pulse', color: '#ef4444', budgetCents: 50000 },
  { id: 'sub', name: '订阅服务', icon: 'repeat', color: '#6366f1', budgetCents: 30000 },
  { id: 'other', name: '其他支出', icon: 'more-horizontal', color: '#64748b', budgetCents: 50000 },
];

export const DEFAULT_INCOME_CATEGORIES = [
  { id: 'salary', name: '工资薪金', icon: 'briefcase', color: '#10b981', budgetCents: 0 },
  { id: 'freelance', name: '副业收入', icon: 'sparkles', color: '#06b6d4', budgetCents: 0 },
  { id: 'invest', name: '理财收益', icon: 'trending-up', color: '#f59e0b', budgetCents: 0 },
  { id: 'refund', name: '报销退款', icon: 'rotate-ccw', color: '#8b5cf6', budgetCents: 0 },
];

export function seedNewUser(db: DatabaseSync, userId: string): void {
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO user_settings (
      user_id, theme, glass_blur, card_opacity,
      ai_base_url, ai_model, ai_api_key_enc, ai_api_key_hint,
      ai_dedup_enabled, ai_privacy_mode, mcp_mode, mcp_token,
      webhook_provider, webhook_url, webhook_extra, webhook_enabled, updated_at
    ) VALUES (?, 'mist', 16, 78,
      'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-2.5-flash', '', '',
      1, 1, 'confirm', ?,
      'none', '', '', 0, ?)
  `).run(userId, `mb_${generateToken(24)}`, now);

  const insertCat = db.prepare(`
    INSERT INTO categories (id, user_id, type, name, icon, color, budget_cents, sort_order, is_default, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  DEFAULT_EXPENSE_CATEGORIES.forEach((c, idx) => {
    insertCat.run(c.id, userId, 'expense', c.name, c.icon, c.color, c.budgetCents, idx, now);
  });
  DEFAULT_INCOME_CATEGORIES.forEach((c, idx) => {
    insertCat.run(c.id, userId, 'income', c.name, c.icon, c.color, c.budgetCents, idx, now);
  });

  const insertAcc = db.prepare(`
    INSERT INTO accounts (id, user_id, name, type, currency, balance_cents, initial_balance_cents, color, icon, hidden, updated_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);

  const starterAccounts = [
    { name: '微信钱包', type: '电子钱包', currency: 'CNY', balance: 0, color: '#10b981', icon: 'message-circle' },
    { name: '支付宝', type: '电子钱包', currency: 'CNY', balance: 0, color: '#0ea5e9', icon: 'smartphone' },
    { name: '储蓄卡', type: '银行卡', currency: 'CNY', balance: 0, color: '#e11d48', icon: 'credit-card' },
  ];

  for (const acc of starterAccounts) {
    insertAcc.run(generateId('acc'), userId, acc.name, acc.type, acc.currency, acc.balance, acc.balance, acc.color, acc.icon, now, now);
  }
}
