import { initSchema } from '../db/schema.js';
import { purgeExpiredTrash, runSqliteHotBackup } from '../services/backup.js';
import { closeDb } from '../db/connection.js';

async function main() {
  initSchema();
  const purged = purgeExpiredTrash();
  const res = await runSqliteHotBackup();
  console.log(`SQLite WAL hot backup created: ${res.filePath}`);
  console.log(`Encrypted with age: ${res.encrypted ? 'YES' : 'NO'}`);
  console.log(`Expired trash rows purged (>30d): ${purged}`);
  closeDb();
}

main().catch((err) => {
  console.error('Backup failed:', err);
  closeDb();
  process.exit(1);
});
