import { execFileSync } from 'node:child_process';

const MAX_BYTES = 20_000; // ~5,000 tokens (bytes / 4)

const SKIP_PREFIXES = ['android/', 'dist/', 'web/dist/', 'server/dist/', 'node_modules/', 'data/'];
const SKIP_EXACT = new Set(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock']);
const SKIP_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.ico',
  '.svg',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.apk',
  '.jar',
  '.zip',
  '.pdf',
  '.sqlite',
  '.sqlite-wal',
  '.sqlite-shm',
  '.tsbuildinfo',
  '.map',
]);

function shouldSkip(filePath) {
  const norm = filePath.replace(/\\/g, '/');
  const base = norm.split('/').pop() || '';
  if (SKIP_EXACT.has(base)) return true;
  if (SKIP_PREFIXES.some((p) => norm.startsWith(p))) return true;
  const dot = base.lastIndexOf('.');
  if (dot >= 0 && SKIP_EXTS.has(base.slice(dot).toLowerCase())) return true;
  return false;
}

const raw = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACM', '-z'], {
  encoding: 'utf8',
});

const stagedFiles = raw.split('\0').filter(Boolean);
const oversized = [];

for (const filePath of stagedFiles) {
  if (shouldSkip(filePath)) continue;
  let sizeBytes = 0;
  try {
    const sizeOut = execFileSync('git', ['cat-file', '-s', `:${filePath}`], { encoding: 'utf8' }).trim();
    sizeBytes = Number.parseInt(sizeOut, 10) || 0;
  } catch {
    continue;
  }
  if (sizeBytes > MAX_BYTES) {
    oversized.push({
      filePath,
      sizeBytes,
      kb: (sizeBytes / 1024).toFixed(1),
      tokens: Math.round(sizeBytes / 4),
    });
  }
}

if (oversized.length > 0) {
  console.error('\n[pre-commit] 提交被拒绝：以下文件超过 20 KB（约 5,000 token）上限：\n');
  for (const item of oversized) {
    console.error(
      `  - ${item.filePath}：${item.kb} KB（约 ${item.tokens} tokens，上限约 5,000 tokens / 20 KB）`
    );
  }
  console.error('\n请按功能拆成几个更小的文件后再重新提交。\n');
  process.exit(1);
}
