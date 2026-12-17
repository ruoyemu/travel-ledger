import iconv from 'iconv-lite';
import type { AccountItem, CategoryItem, CsvImportCandidate, TransactionItem, TransactionType } from '../../../shared/types.js';
import { generateId } from './crypto.js';

const EXPENSE_RULES: Array<{ categoryId: string; keywords: string[] }> = [
  { categoryId: 'food', keywords: ['餐饮', '美团', '饿了么', '星巴克', '瑞幸', '麦当劳', '肯德基', '霸王茶姬', '喜茶', '奈雪', '奶茶', '咖啡', '火锅', '烧烤', '食堂', '超市', '盒马', '山姆', '生鲜', '外卖', '烘焙', '面包', '便利店', '7-11', '罗森', '全家', '小吃', '面馆', '餐厅', '饭店'] },
  { categoryId: 'transport', keywords: ['滴滴', '高德', '打车', '出行', '地铁', '公交', '铁路', '12306', '航空', '机票', '加油', '石化', '石油', '充电桩', '停车', '高速', 'ETC', '共享单车', '哈啰', '青桔'] },
  { categoryId: 'shopping', keywords: ['淘宝', '天猫', '京东', '拼多多', '唯品会', '得物', '抖音电商', '名创优品', '优衣库', '宜家', '百货', '日用', '服饰', '鞋帽', '快递', '顺丰', '菜鸟'] },
  { categoryId: 'digital', keywords: ['Apple', '苹果', '华为', '小米', '索尼', 'Sony', 'Steam', 'Nintendo', '大麦', '猫眼', '电影', '演出', '演唱会', '游戏', '腾讯游戏', '网易', '数码', '耳机', '键盘'] },
  { categoryId: 'housing', keywords: ['房租', '物业', '水费', '电费', '燃气', '宽带', '中国移动', '中国联通', '中国电信', '话费', '暖气', '家居', '家政'] },
  { categoryId: 'health', keywords: ['医院', '药房', '大药房', '诊所', '口腔', '牙科', '体检', '医保', '挂号', '健身', '运动'] },
  { categoryId: 'sub', keywords: ['iCloud', 'Spotify', 'Netflix', 'ChatGPT', 'OpenAI', 'Claude', '会员', '大会员', '连续包月', '订阅', 'VIP', '云服务', 'Cloudflare', 'GitHub'] },
];

const INCOME_RULES: Array<{ categoryId: string; keywords: string[] }> = [
  { categoryId: 'salary', keywords: ['工资', '薪资', '奖金', '年终奖', '代发'] },
  { categoryId: 'invest', keywords: ['余额宝', '零钱通', '理财', '基金', '分红', '利息', '收益'] },
  { categoryId: 'refund', keywords: ['退款', '报销', '退货', '赔付', '退费'] },
  { categoryId: 'freelance', keywords: ['兼职', '稿费', '咨询', '红包', '转账'] },
];

const INTERNAL_TRANSFER_KEYWORDS = ['零钱通', '余额宝', '零钱提现', '零钱充值', '信用卡还款', '花呗还款', '招财宝', '转入零钱', '转出到银行卡', '银行卡转入'];

function decodeBuffer(buffer: Buffer): string {
  // Strip UTF-8 BOM if present
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return buffer.subarray(3).toString('utf8');
  }
  const utf8 = buffer.toString('utf8');
  // Heuristic: if replacement char appears, fallback to GB18030 (Alipay exports GBK/GB18030)
  if (utf8.includes('\ufffd')) {
    return iconv.decode(buffer, 'gb18030');
  }
  return utf8;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeDate(raw: string): string {
  const match = raw.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (!match) return new Date().toISOString().slice(0, 10);
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
}

function parseAmountCents(raw: string): number {
  const cleaned = raw.replace(/[¥￥$,\s]/g, '');
  const val = Number.parseFloat(cleaned);
  if (!Number.isFinite(val)) return 0;
  return Math.round(Math.abs(val) * 100);
}

function matchRuleCategory(
  type: TransactionType,
  text: string,
  userCategories: CategoryItem[]
): { categoryId: string; matched: boolean } {
  if (type === 'transfer') {
    return { categoryId: 'transfer', matched: true };
  }
  const lower = text.toLowerCase();
  const rules = type === 'income' ? INCOME_RULES : EXPENSE_RULES;
  const validIds = new Set(userCategories.filter((c) => c.type === type).map((c) => c.id));

  for (const rule of rules) {
    if (!validIds.has(rule.categoryId)) continue;
    if (rule.keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
      return { categoryId: rule.categoryId, matched: true };
    }
  }

  // Also check user's custom category names directly
  for (const cat of userCategories) {
    if (cat.type === type && cat.name.length >= 2 && lower.includes(cat.name.toLowerCase())) {
      return { categoryId: cat.id, matched: true };
    }
  }

  const fallback = type === 'income'
    ? (validIds.has('freelance') ? 'freelance' : userCategories.find((c) => c.type === 'income')?.id || 'salary')
    : (validIds.has('other') ? 'other' : userCategories.find((c) => c.type === 'expense')?.id || 'other');

  return { categoryId: fallback, matched: false };
}

export function parsePlatformCsv(opts: {
  platform: 'wechat' | 'alipay' | 'generic';
  buffer: Buffer;
  accounts: AccountItem[];
  categories: CategoryItem[];
  existingTransactions: TransactionItem[];
}): { platformDetected: string; candidates: CsvImportCandidate[]; skippedRows: number } {
  const text = decodeBuffer(opts.buffer);
  const rawLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // Locate actual header row
  let headerIdx = -1;
  let headers: string[] = [];
  for (let i = 0; i < Math.min(rawLines.length, 40); i++) {
    const cols = parseCsvLine(rawLines[i]);
    const joined = cols.join('|');
    if (
      (joined.includes('交易时间') && (joined.includes('金额') || joined.includes('金额(元)'))) ||
      (joined.includes('日期') && joined.includes('金额'))
    ) {
      headerIdx = i;
      headers = cols.map((h) => h.replace(/\s+/g, ''));
      break;
    }
  }

  if (headerIdx === -1) {
    throw new Error('未能识别账单表头，请确认上传的是微信/支付宝导出的标准 CSV 账单文件');
  }

  const findCol = (names: string[]) => headers.findIndex((h) => names.some((n) => h.includes(n)));

  const colTime = findCol(['交易时间', '日期', '时间']);
  const colType = findCol(['收/支', '收支', '类型']);
  const colAmount = findCol(['金额(元)', '金额']);
  const colMerchant = findCol(['交易对方', '商户', '对方']);
  const colGoods = findCol(['商品说明', '商品', '备注']);
  const colPayMethod = findCol(['支付方式', '收/付款方式', '账户']);
  const colStatus = findCol(['当前状态', '交易状态', '状态']);
  const colPlatformCat = findCol(['交易分类', '交易类型']);

  const detectedPlatform =
    opts.platform !== 'generic'
      ? opts.platform
      : headers.some((h) => h.includes('交易对方')) && headers.some((h) => h.includes('商品说明'))
        ? 'alipay'
        : headers.some((h) => h.includes('支付方式'))
          ? 'wechat'
          : 'generic';

  const findAccountByHint = (hint: string): string => {
    const lower = hint.toLowerCase();
    for (const acc of opts.accounts) {
      if (lower.includes(acc.name.toLowerCase())) return acc.id;
    }
    if (detectedPlatform === 'wechat' || lower.includes('微信') || lower.includes('零钱')) {
      const w = opts.accounts.find((a) => a.name.includes('微信'));
      if (w) return w.id;
    }
    if (detectedPlatform === 'alipay' || lower.includes('支付宝') || lower.includes('余额宝')) {
      const a = opts.accounts.find((acc) => acc.name.includes('支付宝'));
      if (a) return a.id;
    }
    return opts.accounts[0]?.id || '';
  };

  // Build quick duplicate lookup set: date|amountCents
  const existingKeys = new Set(
    opts.existingTransactions
      .filter((t) => !t.deletedAt)
      .map((t) => `${t.date}|${Math.abs(t.amountCents)}|${t.type}`)
  );

  const candidates: CsvImportCandidate[] = [];
  let skippedRows = 0;

  for (let i = headerIdx + 1; i < rawLines.length; i++) {
    const cols = parseCsvLine(rawLines[i]);
    if (cols.length < 3) {
      skippedRows++;
      continue;
    }

    const statusText = colStatus >= 0 ? cols[colStatus] || '' : '';
    if (statusText.includes('交易关闭') || statusText.includes('已全额退款') || statusText.includes('失败')) {
      skippedRows++;
      continue;
    }

    const amountCents = colAmount >= 0 ? parseAmountCents(cols[colAmount] || '') : 0;
    if (amountCents <= 0) {
      skippedRows++;
      continue;
    }

    const rawType = colType >= 0 ? cols[colType] || '' : '';
    const merchant = colMerchant >= 0 ? cols[colMerchant] || '' : '';
    const goods = colGoods >= 0 ? cols[colGoods] || '' : '';
    const payMethod = colPayMethod >= 0 ? cols[colPayMethod] || '' : '';
    const platformCat = colPlatformCat >= 0 ? cols[colPlatformCat] || '' : '';
    const date = colTime >= 0 ? normalizeDate(cols[colTime] || '') : new Date().toISOString().slice(0, 10);

    const combinedText = `${platformCat} ${merchant} ${goods} ${payMethod}`;
    const isInternalTransfer =
      rawType.includes('转账') ||
      INTERNAL_TRANSFER_KEYWORDS.some((kw) => combinedText.includes(kw));
    const isNeutral = rawType.includes('不计收支') || rawType === '/' || rawType === '中性交易';

    let type: TransactionType = 'expense';
    if (isInternalTransfer) {
      type = 'transfer';
    } else if (rawType.includes('收入') || rawType === 'income') {
      type = 'income';
    } else {
      type = 'expense';
    }

    const accountId = findAccountByHint(payMethod);
    const { categoryId, matched } = matchRuleCategory(type, combinedText, opts.categories);
    const note = [merchant, goods !== '/' ? goods : ''].filter(Boolean).join(' · ').slice(0, 120) || '账单导入';
    const isDuplicate = existingKeys.has(`${date}|${amountCents}|${type}`);

    candidates.push({
      tempId: generateId('csv'),
      date,
      type,
      amountCents,
      currency: 'CNY',
      categoryId,
      accountId,
      toAccountId: type === 'transfer' ? (opts.accounts.find((a) => a.id !== accountId)?.id || null) : null,
      merchant: merchant || '未知商户',
      note,
      isDuplicate,
      isInternalTransfer,
      isNeutral,
      selected: !isDuplicate && !isNeutral,
      needsAiCategory: !matched && type !== 'transfer',
    });
  }

  return { platformDetected: detectedPlatform, candidates, skippedRows };
}
