import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { authRoutes } from './routes/auth.js';
import { accountRoutes } from './routes/accounts.js';
import { categoryRoutes } from './routes/categories.js';
import { transactionRoutes } from './routes/transactions.js';
import { scheduleRoutes } from './routes/schedules.js';
import { aiRoutes } from './routes/ai.js';
import { dataRoutes } from './routes/data.js';
import { settingsRoutes } from './routes/settings.js';
import { mcpRoutes } from './routes/mcp.js';

export function resolveWebDistDir(): string | undefined {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidateDistDirs = [
    path.resolve(__dirname, '../../../web/dist'),
    path.resolve(__dirname, '../../../../web/dist'),
    path.resolve(process.cwd(), 'web/dist'),
    path.resolve(process.cwd(), '../web/dist'),
  ];
  return candidateDistDirs.find((p) => fs.existsSync(path.join(p, 'index.html')));
}

export function createApp(): Hono {
  const app = new Hono();

  app.get('/api/healthz', (c) => c.json({ ok: true, service: 'moneybook', time: new Date().toISOString() }));

  app.route('/api/auth', authRoutes);
  app.route('/api/accounts', accountRoutes);
  app.route('/api/categories', categoryRoutes);
  app.route('/api/transactions', transactionRoutes);
  app.route('/api/schedules', scheduleRoutes);
  app.route('/api/ai', aiRoutes);
  app.route('/api/data', dataRoutes);
  app.route('/api/settings', settingsRoutes);
  app.route('/mcp', mcpRoutes);

  const webDistDir = resolveWebDistDir();
  if (webDistDir) {
    const relRoot = path.relative(process.cwd(), webDistDir).replace(/\\/g, '/') || '.';
    app.use('*', serveStatic({ root: relRoot }));
    app.get('*', (c) => {
      if (c.req.path.startsWith('/api/') || c.req.path.startsWith('/mcp')) {
        return c.json({ error: 'Not found' }, 404);
      }
      const html = fs.readFileSync(path.join(webDistDir, 'index.html'), 'utf8');
      return c.html(html);
    });
  }

  return app;
}
