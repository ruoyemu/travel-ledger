import { getDb } from './connection.js';
import { DEFAULT_RATES_TO_CNY } from '../../../shared/types.js';

export function initSchema(): void {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      base_currency TEXT NOT NULL DEFAULT 'CNY',
      monthly_budget_cents INTEGER NOT NULL DEFAULT 800000,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      theme TEXT NOT NULL DEFAULT 'mist',
      glass_blur INTEGER NOT NULL DEFAULT 16,
      card_opacity INTEGER NOT NULL DEFAULT 78,
      ai_base_url TEXT NOT NULL DEFAULT 'https://generativelanguage.googleapis.com/v1beta/openai',
      ai_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
      ai_api_key_enc TEXT NOT NULL DEFAULT '',
      ai_api_key_hint TEXT NOT NULL DEFAULT '',
      ai_dedup_enabled INTEGER NOT NULL DEFAULT 1,
      ai_privacy_mode INTEGER NOT NULL DEFAULT 1,
      mcp_mode TEXT NOT NULL DEFAULT 'confirm',
      mcp_token TEXT NOT NULL UNIQUE,
      webhook_provider TEXT NOT NULL DEFAULT 'none',
      webhook_url TEXT NOT NULL DEFAULT '',
      webhook_extra TEXT NOT NULL DEFAULT '',
      webhook_enabled INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('expense', 'income')),
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      budget_cents INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, id)
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'CNY',
      balance_cents INTEGER NOT NULL DEFAULT 0,
      initial_balance_cents INTEGER NOT NULL DEFAULT 0,
      color TEXT NOT NULL DEFAULT '#10b981',
      icon TEXT NOT NULL DEFAULT 'wallet',
      hidden INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts(user_id);

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('expense', 'income', 'transfer')),
      category_id TEXT,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      to_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      currency TEXT NOT NULL DEFAULT 'CNY',
      amount_cents INTEGER NOT NULL,
      fx_rate_to_base REAL NOT NULL DEFAULT 1.0,
      base_amount_cents INTEGER NOT NULL,
      to_currency TEXT,
      to_amount_cents INTEGER,
      is_refund INTEGER NOT NULL DEFAULT 0,
      date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'manual',
      flagged TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tx_user_date ON transactions(user_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_user_deleted ON transactions(user_id, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_tx_account ON transactions(account_id);

    CREATE TABLE IF NOT EXISTS planned_expenses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'CNY',
      target_date TEXT NOT NULL,
      remind_time TEXT NOT NULL DEFAULT '10:00',
      account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      category_id TEXT,
      note TEXT NOT NULL DEFAULT '',
      done INTEGER NOT NULL DEFAULT 0,
      notified_at TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_plans_user ON planned_expenses(user_id, target_date);

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'CNY',
      cycle TEXT NOT NULL CHECK(cycle IN ('每月', '每季', '每年')),
      next_date TEXT NOT NULL,
      account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      color TEXT NOT NULL DEFAULT '#6366f1',
      active INTEGER NOT NULL DEFAULT 1,
      last_notified_date TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_subs_user ON subscriptions(user_id, next_date);

    CREATE TABLE IF NOT EXISTS loans (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      person TEXT NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('lend', 'borrow')),
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'CNY',
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      settled INTEGER NOT NULL DEFAULT 0,
      settled_at TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_loans_user ON loans(user_id, settled);

    CREATE TABLE IF NOT EXISTS mcp_pending_actions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tool_name TEXT NOT NULL,
      summary TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_mcp_pending_user ON mcp_pending_actions(user_id, status);

    CREATE TABLE IF NOT EXISTS fx_rates (
      currency TEXT PRIMARY KEY,
      rate_to_cny REAL NOT NULL,
      source TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_insights_cache (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      period_key TEXT NOT NULL,
      insight_text TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, period_key)
    );
  `);

  // Safe idempotent migration for existing databases missing deleted_at on schedule tables
  for (const table of ['planned_expenses', 'subscriptions', 'loans']) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((col) => col.name === 'deleted_at')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN deleted_at TEXT`);
    }
  }

  const now = new Date().toISOString();
  const insertRate = db.prepare(
    `INSERT OR IGNORE INTO fx_rates (currency, rate_to_cny, source, updated_at) VALUES (?, ?, 'default', ?)`
  );
  for (const [currency, rate] of Object.entries(DEFAULT_RATES_TO_CNY)) {
    insertRate.run(currency, rate, now);
  }
}
