import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

let dbInstance: DatabaseSync | null = null;
let txDepth = 0;

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(config.dbPath);
    dbInstance.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      PRAGMA temp_store = MEMORY;
    `);
  }
  return dbInstance;
}

/**
 * Re-entrant SQLite transaction helper:
 * - Outer call uses BEGIN IMMEDIATE / COMMIT / ROLLBACK
 * - Nested calls use SAVEPOINT / RELEASE SAVEPOINT / ROLLBACK TO SAVEPOINT
 */
export function withTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  const isOuter = txDepth === 0;
  const savepointName = `sp_tx_${txDepth + 1}`;

  if (isOuter) {
    db.exec('BEGIN IMMEDIATE');
  } else {
    db.exec(`SAVEPOINT ${savepointName}`);
  }
  txDepth += 1;

  try {
    const result = fn(db);
    txDepth -= 1;
    if (isOuter) {
      db.exec('COMMIT');
    } else {
      db.exec(`RELEASE SAVEPOINT ${savepointName}`);
    }
    return result;
  } catch (err) {
    txDepth = Math.max(0, txDepth - 1);
    try {
      if (isOuter) {
        db.exec('ROLLBACK');
      } else {
        db.exec(`ROLLBACK TO SAVEPOINT ${savepointName}`);
        db.exec(`RELEASE SAVEPOINT ${savepointName}`);
      }
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  txDepth = 0;
}
