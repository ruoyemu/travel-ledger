import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const dataDir = path.resolve(process.cwd(), process.env.DATA_DIR || (fs.existsSync(path.resolve(process.cwd(), 'server')) ? './data' : '../data'));
const backupDir = path.resolve(process.cwd(), process.env.BACKUP_DIR || path.join(dataDir, 'backups'));

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(backupDir, { recursive: true });

function resolveMasterKey(): string {
  if (process.env.MASTER_KEY && process.env.MASTER_KEY.length >= 16) {
    return process.env.MASTER_KEY;
  }
  const keyFile = path.join(dataDir, '.master.key');
  if (fs.existsSync(keyFile)) {
    return fs.readFileSync(keyFile, 'utf8').trim();
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(keyFile, generated, { mode: 0o600 });
  return generated;
}

export const config = {
  port: Number(process.env.PORT || 8788),
  host: process.env.HOST || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV || 'development',
  dataDir,
  backupDir,
  dbPath: path.join(dataDir, 'moneybook.sqlite'),
  masterKey: resolveMasterKey(),
  allowRegistration: (process.env.ALLOW_REGISTRATION ?? 'true').toLowerCase() !== 'false',
  backupAgeRecipient: (process.env.BACKUP_AGE_RECIPIENT || '').trim(),
  backupRetentionDays: Math.max(1, Number(process.env.BACKUP_RETENTION_DAYS || 30)),
  backupCronHour: Math.min(23, Math.max(0, Number(process.env.BACKUP_CRON_HOUR || 3))),
  sessionTtlDays: 30,
};
