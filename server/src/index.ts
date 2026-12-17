import { serve } from '@hono/node-server';
import { config } from './config.js';
import { initSchema } from './db/schema.js';
import { startBackgroundSchedulers } from './services/backup.js';
import { createApp, resolveWebDistDir } from './app.js';

initSchema();
startBackgroundSchedulers();

const app = createApp();
const webDistDir = resolveWebDistDir();

console.log(`MoneyBook server listening on http://${config.host}:${config.port}`);
console.log(`SQLite WAL database: ${config.dbPath}`);
console.log(`Open registration: ${config.allowRegistration ? 'ENABLED' : 'DISABLED'}`);
if (webDistDir) {
  console.log(`Serving static frontend from: ${webDistDir}`);
}

serve({
  fetch: app.fetch,
  port: config.port,
  hostname: config.host,
});
