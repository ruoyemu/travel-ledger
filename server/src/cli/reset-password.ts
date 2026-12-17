import { initSchema } from '../db/schema.js';
import { closeDb, getDb } from '../db/connection.js';
import { hashPassword } from '../utils/crypto.js';

const [emailArg, newPassword] = process.argv.slice(2);

if (!emailArg || !newPassword || newPassword.length < 6) {
  console.error('Usage: npm run ops:reset-password -- <email> <newPassword(min 6 chars)>');
  process.exit(1);
}

initSchema();
const db = getDb();
const email = emailArg.trim().toLowerCase();
const row = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;

if (!row) {
  console.error(`User not found: ${email}`);
  closeDb();
  process.exit(1);
}

db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), row.id);
db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);

console.log(`Password updated and existing sessions revoked for: ${email}`);
closeDb();
