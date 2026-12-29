import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { backup as sqliteBackup } from 'node:sqlite';
import { config } from '../config.js';
import { getDb } from '../db/connection.js';
import { refreshFxRatesFromPublicApi } from './rates.js';
import { sendUserWebhook } from '../utils/webhook.js';
import { daysAgoIsoDate, formatMoney, todayIsoDate } from '../utils/money.js';
import type { CurrencyCode, WebhookProvider } from '../../../shared/types.js';

const execFileAsync = promisify(execFile);

export async function runSqliteHotBackup(): Promise<{ filePath: string; encrypted: boolean }> {
  const db = getDb();
  fs.mkdirSync(config.backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const rawFile = path.join(config.backupDir, `moneybook-${stamp}.sqlite`);
  await sqliteBackup(db, rawFile);

  let finalFile = rawFile;
  let encrypted = false;

  if (config.backupAgeRecipient) {
    const encFile = `${rawFile}.age`;
    try {
      await execFileAsync('age', ['-r', config.backupAgeRecipient, '-o', encFile, rawFile]);
      fs.unlinkSync(rawFile);
      finalFile = encFile;
      encrypted = true;
    } catch (err) {
      console.error('[backup] age encryption failed, keeping unencrypted backup:', err);
    }
  }

  // Prune old backups
  const cutoff = Date.now() - config.backupRetentionDays * 86400 * 1000;
  for (const name of fs.readdirSync(config.backupDir)) {
    if (!name.startsWith('moneybook-')) continue;
    const full = path.join(config.backupDir, name);
    try {
      const stat = fs.statSync(full);
      if (stat.mtimeMs < cutoff) {
        fs.unlinkSync(full);
      }
    } catch {
      // ignore
    }
  }

  return { filePath: finalFile, encrypted };
}

export function purgeExpiredTrash(): number {
  const db = getDb();
  const cutoff = daysAgoIsoDate(30);
  let total = 0;
  for (const table of ['transactions', 'planned_expenses', 'subscriptions', 'loans']) {
    const res = db
      .prepare(`DELETE FROM ${table} WHERE deleted_at IS NOT NULL AND substr(deleted_at, 1, 10) < ?`)
      .run(cutoff);
    total += Number(res.changes || 0);
  }
  return total;
}

async function dispatchDueReminders(): Promise<void> {
  const db = getDb();
  const today = todayIsoDate();
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  // 1. Planned expenses due today at or before remind_time
  const duePlans = db.prepare(`
    SELECT p.id, p.user_id, p.title, p.amount_cents, p.currency, p.target_date, p.remind_time, p.note,
           us.webhook_provider, us.webhook_url, us.webhook_extra
    FROM planned_expenses p
    JOIN user_settings us ON us.user_id = p.user_id
    WHERE p.done = 0 AND p.deleted_at IS NULL AND p.notified_at IS NULL
      AND p.target_date = ? AND p.remind_time <= ?
      AND us.webhook_enabled = 1 AND us.webhook_provider != 'none' AND us.webhook_url != ''
  `).all(today, hhmm) as Array<Record<string, unknown>>;

  for (const p of duePlans) {
    const sent = await sendUserWebhook({
      provider: String(p.webhook_provider) as WebhookProvider,
      url: String(p.webhook_url),
      extra: String(p.webhook_extra || ''),
      title: `预计支出提醒：${p.title}`,
      body: `预计金额 ${formatMoney(Number(p.amount_cents), String(p.currency) as CurrencyCode)}（${p.target_date} ${p.remind_time}）${p.note ? `\n备注：${p.note}` : ''}`,
    });
    if (sent.ok) {
      db.prepare('UPDATE planned_expenses SET notified_at = ? WHERE id = ?').run(new Date().toISOString(), String(p.id));
    }
  }

  // 2. Subscriptions due today
  const dueSubs = db.prepare(`
    SELECT s.id, s.name, s.amount_cents, s.currency, s.next_date, s.cycle,
           us.webhook_provider, us.webhook_url, us.webhook_extra
    FROM subscriptions s
    JOIN user_settings us ON us.user_id = s.user_id
    WHERE s.active = 1 AND s.deleted_at IS NULL AND s.next_date = ? AND (s.last_notified_date IS NULL OR s.last_notified_date != ?)
      AND us.webhook_enabled = 1 AND us.webhook_provider != 'none' AND us.webhook_url != ''
  `).all(today, today) as Array<Record<string, unknown>>;

  for (const s of dueSubs) {
    const sent = await sendUserWebhook({
      provider: String(s.webhook_provider) as WebhookProvider,
      url: String(s.webhook_url),
      extra: String(s.webhook_extra || ''),
      title: `订阅扣款提醒：${s.name}`,
      body: `今日（${s.next_date}）预计扣款 ${formatMoney(Number(s.amount_cents), String(s.currency) as CurrencyCode)}（${s.cycle}）`,
    });
    if (sent.ok) {
      db.prepare('UPDATE subscriptions SET last_notified_date = ? WHERE id = ?').run(today, String(s.id));
    }
  }
}

export function startBackgroundSchedulers(): void {
  let lastBackupDay = '';
  let lastFxDay = '';

  // Initial FX refresh (non-blocking)
  void refreshFxRatesFromPublicApi().then((r) => {
    if (r.ok) lastFxDay = todayIsoDate();
  });

  // Check every 60s for due reminders, daily backup at BACKUP_CRON_HOUR, daily FX refresh & trash purge
  const timer = setInterval(async () => {
    const now = new Date();
    const today = todayIsoDate();

    try {
      await dispatchDueReminders();
    } catch (err) {
      console.error('[scheduler] reminder error:', err);
    }

    if (now.getHours() === config.backupCronHour && lastBackupDay !== today) {
      lastBackupDay = today;
      try {
        const purged = purgeExpiredTrash();
        const res = await runSqliteHotBackup();
        console.log(`[scheduler] Daily backup complete: ${res.filePath} (encrypted=${res.encrypted}, purgedTrash=${purged})`);
      } catch (err) {
        console.error('[scheduler] daily backup failed:', err);
      }
    }

    if (lastFxDay !== today && now.getHours() >= 6) {
      lastFxDay = today;
      await refreshFxRatesFromPublicApi();
    }
  }, 60_000);

  timer.unref();
}
