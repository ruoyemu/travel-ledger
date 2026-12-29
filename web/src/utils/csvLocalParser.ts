import type {
  AccountItem,
  CategoryItem,
  CsvImportCandidate,
  TransactionItem,
} from '../../../shared/types';
import { isValidIsoDate } from './ledgerMath';

export async function decodeCsvFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    try {
      text = new TextDecoder('gbk').decode(buf);
    } catch {
      text = new TextDecoder('utf-8').decode(buf);
    }
  }
  return text.replace(/^\uFEFF/, '');
}

/** RFC-4180 quote-aware single CSV row splitter */
export function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export function normalizeCsvDate(raw: string): string | null {
  const m = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : null;
}

export function parseLocalCsvCandidates(params: {
  text: string;
  accounts: AccountItem[];
  categories: CategoryItem[];
  existingTransactions: TransactionItem[];
}): { candidates: CsvImportCandidate[]; skipped: number } {
  const lines = params.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const candidates: CsvImportCandidate[] = [];
  let skipped = 0;
  const defaultAccId = params.accounts[0]?.id || 'acc_wechat';
  const fallbackToAccId = params.accounts[1]?.id || null;
  const defaultExpCat = params.categories.find((c) => c.type === 'expense')?.id || 'other';
  const defaultIncCat = params.categories.find((c) => c.type === 'income')?.id || 'salary';

  const existingKeys = new Set(
    params.existingTransactions.map((t) => `${t.date}|${t.type}|${Math.abs(t.amountCents)}`)
  );

  lines.forEach((line, idx) => {
    const cols = splitCsvLine(line);
    const dateCol = cols.find((c) => /^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(c));
    const date = dateCol ? normalizeCsvDate(dateCol) : null;
    const amtStr = cols.find((c) => /^[¥￥$€£+-]?\s*\d[\d,]*(?:\.\d{1,2})?$/.test(c.trim()));
    if (!date || !amtStr) {
      skipped += 1;
      return;
    }
    const num = Math.abs(Number.parseFloat(amtStr.replace(/[¥￥$€£+,\s]/g, '')));
    if (!Number.isFinite(num) || num <= 0) {
      skipped += 1;
      return;
    }
    const cents = Math.round(num * 100);
    const isInc = cols.some((c) => c === '收入' || c.includes('收入') || c.toLowerCase() === 'income');
    const isTrf = cols.some(
      (c) =>
        c.includes('转账') ||
        c.includes('零钱通') ||
        c.includes('余额宝') ||
        c.toLowerCase() === 'transfer'
    );
    const type: CsvImportCandidate['type'] = isTrf ? 'transfer' : isInc ? 'income' : 'expense';
    const note =
      cols
        .filter((c) => c && c !== dateCol && c !== amtStr && c !== '/' && c !== '支出' && c !== '收入')
        .slice(0, 2)
        .join(' · ') || 'CSV 导入';
    const isDuplicate = existingKeys.has(`${date}|${type}|${cents}`);

    candidates.push({
      tempId: `csv_${Date.now()}_${idx}`,
      date,
      type,
      amountCents: cents,
      currency: params.accounts[0]?.currency || 'CNY',
      merchant: note.slice(0, 24),
      note,
      categoryId: type === 'transfer' ? 'transfer' : type === 'income' ? defaultIncCat : defaultExpCat,
      accountId: defaultAccId,
      toAccountId: type === 'transfer' ? fallbackToAccId : null,
      isDuplicate,
      isInternalTransfer: type === 'transfer',
      isNeutral: false,
      needsAiCategory: false,
      selected: !isDuplicate,
    });
  });

  return { candidates, skipped };
}
