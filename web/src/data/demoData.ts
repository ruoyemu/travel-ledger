import {
  DEFAULT_RATES_TO_CNY,
  type AccountItem,
  type CategoryItem,
  type FxRateMap,
  type HealthAlert,
  type LoanItem,
  type PlannedExpenseItem,
  type SubscriptionItem,
  type TransactionItem,
  type UserSettings,
} from '../../../shared/types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function createDemoBundle(): {
  accounts: AccountItem[];
  categories: CategoryItem[];
  transactions: TransactionItem[];
  trashedTransactions: TransactionItem[];
  plannedExpenses: PlannedExpenseItem[];
  subscriptions: SubscriptionItem[];
  loans: LoanItem[];
  healthAlerts: HealthAlert[];
  settings: UserSettings;
  fxRates: FxRateMap;
} {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const maxDay = new Date(y, m, 0).getDate();
  const curDay = Math.min(now.getDate(), maxDay);
  const ym = `${y}-${pad2(m)}`;
  const d = (offsetFromToday: number) => {
    const target = Math.max(1, Math.min(maxDay, curDay + offsetFromToday));
    return `${ym}-${pad2(target)}`;
  };
  const futureDate = (daysAhead: number) => {
    const dt = new Date(y, m - 1, curDay + daysAhead);
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  };
  const nowIso = now.toISOString();

  const categories: CategoryItem[] = [
    { id: 'food', type: 'expense', name: '餐饮美食', icon: 'utensils', color: '#f97316', budgetCents: 220000, sortOrder: 0, isDefault: true },
    { id: 'shopping', type: 'expense', name: '日用购物', icon: 'shopping-bag', color: '#ec4899', budgetCents: 150000, sortOrder: 1, isDefault: true },
    { id: 'transport', type: 'expense', name: '交通出行', icon: 'car', color: '#3b82f6', budgetCents: 60000, sortOrder: 2, isDefault: true },
    { id: 'digital', type: 'expense', name: '数码娱乐', icon: 'headphones', color: '#8b5cf6', budgetCents: 180000, sortOrder: 3, isDefault: true },
    { id: 'housing', type: 'expense', name: '居住水电', icon: 'home', color: '#14b8a6', budgetCents: 120000, sortOrder: 4, isDefault: true },
    { id: 'health', type: 'expense', name: '医疗健康', icon: 'heart-pulse', color: '#ef4444', budgetCents: 50000, sortOrder: 5, isDefault: true },
    { id: 'sub', type: 'expense', name: '订阅服务', icon: 'repeat', color: '#6366f1', budgetCents: 30000, sortOrder: 6, isDefault: true },
    { id: 'other', type: 'expense', name: '其他支出', icon: 'more-horizontal', color: '#64748b', budgetCents: 50000, sortOrder: 7, isDefault: true },
    { id: 'salary', type: 'income', name: '工资薪金', icon: 'briefcase', color: '#10b981', budgetCents: 0, sortOrder: 0, isDefault: true },
    { id: 'freelance', type: 'income', name: '副业收入', icon: 'sparkles', color: '#06b6d4', budgetCents: 0, sortOrder: 1, isDefault: true },
    { id: 'invest', type: 'income', name: '理财收益', icon: 'trending-up', color: '#f59e0b', budgetCents: 0, sortOrder: 2, isDefault: true },
    { id: 'refund', type: 'income', name: '报销退款', icon: 'rotate-ccw', color: '#8b5cf6', budgetCents: 0, sortOrder: 3, isDefault: true },
  ];

  const accounts: AccountItem[] = [
    { id: 'wechat', name: '微信钱包', type: '电子钱包', currency: 'CNY', balanceCents: 1284050, initialBalanceCents: 1284050, color: '#10b981', icon: 'message-circle', hidden: false, updatedAt: nowIso },
    { id: 'alipay', name: '支付宝余额宝', type: '电子钱包', currency: 'CNY', balanceCents: 3421030, initialBalanceCents: 3421030, color: '#0ea5e9', icon: 'smartphone', hidden: false, updatedAt: nowIso },
    { id: 'cmb', name: '招商银行储蓄卡', type: '银行卡', currency: 'CNY', balanceCents: 10850000, initialBalanceCents: 10850000, color: '#e11d48', icon: 'credit-card', hidden: false, updatedAt: nowIso },
    { id: 'usd_card', name: 'Wise 美元账户', type: '外币账户', currency: 'USD', balanceCents: 312000, initialBalanceCents: 312000, color: '#6366f1', icon: 'globe', hidden: false, updatedAt: nowIso },
    { id: 'usdt', name: 'USDT 储备钱包', type: '数字资产', currency: 'USDT', balanceCents: 114200, initialBalanceCents: 114200, color: '#14b8a6', icon: 'coins', hidden: false, updatedAt: nowIso },
  ];

  const transactions: TransactionItem[] = [
    { id: 'demo_t1', type: 'expense', categoryId: 'food', accountId: 'alipay', toAccountId: null, currency: 'CNY', amountCents: 4250, fxRateToBase: 1, baseAmountCents: 4250, toCurrency: null, toAmountCents: null, isRefund: false, date: d(0), note: '轻食沙拉 + 美式咖啡', source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t2', type: 'expense', categoryId: 'transport', accountId: 'wechat', toAccountId: null, currency: 'CNY', amountCents: 2860, fxRateToBase: 1, baseAmountCents: 2860, toCurrency: null, toAmountCents: null, isRefund: false, date: d(0), note: '滴滴快车 · 往返科技园', source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_tr1', type: 'transfer', categoryId: 'transfer', accountId: 'cmb', toAccountId: 'wechat', currency: 'CNY', amountCents: 200000, fxRateToBase: 1, baseAmountCents: 200000, toCurrency: 'CNY', toAmountCents: 200000, isRefund: false, date: d(-1), note: '招行卡转入微信零钱备用', source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t3', type: 'expense', categoryId: 'digital', accountId: 'cmb', toAccountId: null, currency: 'CNY', amountCents: 159900, fxRateToBase: 1, baseAmountCents: 159900, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-1), note: 'Sony 降噪耳机', source: 'ai_vision', flagged: '大额支出', deletedAt: null, createdAt: nowIso },
    { id: 'demo_t4', type: 'expense', categoryId: 'food', accountId: 'wechat', toAccountId: null, currency: 'CNY', amountCents: 16800, fxRateToBase: 1, baseAmountCents: 16800, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-1), note: '朋友聚餐 · 潮汕牛肉火锅', source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t5', type: 'expense', categoryId: 'food', accountId: 'wechat', toAccountId: null, currency: 'CNY', amountCents: 3800, fxRateToBase: 1, baseAmountCents: 3800, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-2), note: '星巴克太妃榛果拿铁', source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t6', type: 'expense', categoryId: 'food', accountId: 'wechat', toAccountId: null, currency: 'CNY', amountCents: 3800, fxRateToBase: 1, baseAmountCents: 3800, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-2), note: '星巴克太妃榛果拿铁（疑似重复）', source: 'manual', flagged: '疑似重复', deletedAt: null, createdAt: nowIso },
    { id: 'demo_t7', type: 'income', categoryId: 'salary', accountId: 'cmb', toAccountId: null, currency: 'CNY', amountCents: 1680000, fxRateToBase: 1, baseAmountCents: 1680000, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-4), note: `${m}月工资到账`, source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t8', type: 'expense', categoryId: 'housing', accountId: 'alipay', toAccountId: null, currency: 'CNY', amountCents: 98000, fxRateToBase: 1, baseAmountCents: 98000, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-4), note: '物业费 + 水电燃气费', source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t9', type: 'expense', categoryId: 'shopping', accountId: 'alipay', toAccountId: null, currency: 'CNY', amountCents: 46840, fxRateToBase: 1, baseAmountCents: 46840, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-5), note: '盒马鲜生家庭日用品采购', source: 'ai_vision', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t10', type: 'income', categoryId: 'freelance', accountId: 'alipay', toAccountId: null, currency: 'CNY', amountCents: 220000, fxRateToBase: 1, baseAmountCents: 220000, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-6), note: 'UI 设计咨询兼职', source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t11', type: 'expense', categoryId: 'sub', accountId: 'usd_card', toAccountId: null, currency: 'USD', amountCents: 2000, fxRateToBase: 7.24, baseAmountCents: 14480, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-7), note: 'AI 编程工具月度订阅 ($20)', source: 'mcp', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t12', type: 'expense', categoryId: 'food', accountId: 'wechat', toAccountId: null, currency: 'CNY', amountCents: 88000, fxRateToBase: 1, baseAmountCents: 88000, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-9), note: '周末超市生鲜 + 烘焙', source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t13', type: 'income', categoryId: 'invest', accountId: 'alipay', toAccountId: null, currency: 'CNY', amountCents: 50000, fxRateToBase: 1, baseAmountCents: 50000, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-10), note: '稳健基金分红', source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
    { id: 'demo_t14', type: 'expense', categoryId: 'health', accountId: 'wechat', toAccountId: null, currency: 'CNY', amountCents: 43000, fxRateToBase: 1, baseAmountCents: 43000, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-11), note: '年度口腔洁牙护理', source: 'manual', flagged: null, deletedAt: null, createdAt: nowIso },
  ];

  const trashedTransactions: TransactionItem[] = [
    { id: 'demo_del1', type: 'expense', categoryId: 'food', accountId: 'wechat', toAccountId: null, currency: 'CNY', amountCents: 3800, fxRateToBase: 1, baseAmountCents: 3800, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-3), note: '瑞幸生椰拿铁（误录重复）', source: 'manual', flagged: null, deletedAt: d(-2), createdAt: nowIso },
    { id: 'demo_del2', type: 'expense', categoryId: 'shopping', accountId: 'alipay', toAccountId: null, currency: 'CNY', amountCents: 12900, fxRateToBase: 1, baseAmountCents: 12900, toCurrency: null, toAmountCents: null, isRefund: false, date: d(-8), note: '手机壳与钢化膜（已退款取消）', source: 'manual', flagged: null, deletedAt: d(-6), createdAt: nowIso },
  ];

  const plannedExpenses: PlannedExpenseItem[] = [
    { id: 'demo_p1', title: '周杰伦演唱会抢票（大麦）', amountCents: 128000, currency: 'CNY', targetDate: futureDate(1), remindTime: '10:00', accountId: 'alipay', categoryId: 'digital', note: '提前 5 分钟进入大麦 App，确认免密支付已开启', done: false, notifiedAt: null },
    { id: 'demo_p2', title: '返乡高铁票开抢', amountCents: 86000, currency: 'CNY', targetDate: futureDate(3), remindTime: '08:00', accountId: 'cmb', categoryId: 'transport', note: '12306 提前勾选候补与乘车人信息', done: false, notifiedAt: null },
    { id: 'demo_p3', title: '礼盒预售付尾款', amountCents: 34000, currency: 'CNY', targetDate: futureDate(6), remindTime: '20:00', accountId: 'wechat', categoryId: 'shopping', note: '满减券记得叠加，20 点前支付尾款', done: false, notifiedAt: null },
  ];

  const subscriptions: SubscriptionItem[] = [
    { id: 'demo_s1', name: 'Apple iCloud+ 200GB', amountCents: 2100, currency: 'CNY', cycle: '每月', nextDate: futureDate(3), accountId: 'wechat', color: '#0ea5e9', active: true, lastNotifiedDate: null },
    { id: 'demo_s2', name: 'AI 助手 Pro 会员 ($20)', amountCents: 2000, currency: 'USD', cycle: '每月', nextDate: futureDate(7), accountId: 'usd_card', color: '#8b5cf6', active: true, lastNotifiedDate: null },
    { id: 'demo_s3', name: 'Spotify 音乐会员', amountCents: 1500, currency: 'CNY', cycle: '每月', nextDate: futureDate(12), accountId: 'alipay', color: '#10b981', active: true, lastNotifiedDate: null },
    { id: 'demo_s4', name: 'B站大会员（连续包月）', amountCents: 1600, currency: 'CNY', cycle: '每月', nextDate: futureDate(18), accountId: 'wechat', color: '#ec4899', active: true, lastNotifiedDate: null },
  ];

  const loans: LoanItem[] = [
    { id: 'demo_l1', person: '林晓明', direction: 'lend', amountCents: 120000, currency: 'CNY', accountId: 'wechat', date: d(-8), note: '代垫演唱会门票 2 张', settled: false, settledAt: null },
    { id: 'demo_l2', person: '陈雨桐', direction: 'borrow', amountCents: 35000, currency: 'CNY', accountId: 'alipay', date: d(-3), note: '聚餐 AA 暂未转回', settled: false, settledAt: null },
  ];

  const healthAlerts: HealthAlert[] = [
    { id: 'demo_h1', kind: 'duplicate', severity: 'amber', title: '疑似重复记账 (1)', detail: '两笔「星巴克太妃榛果拿铁」同日同金额 ¥38.00', targetView: 'transactions' },
    { id: 'demo_h2', kind: 'large_expense', severity: 'rose', title: '大额支出关注 (1)', detail: 'Sony 降噪耳机 ¥1,599.00，占本月总支出约 33%', targetView: 'transactions' },
    { id: 'demo_h3', kind: 'sub_due', severity: 'indigo', title: '订阅即将到期 (2)', detail: 'Apple iCloud+ 与 AI 助手 Pro 近期将自动扣款', targetView: 'health' },
  ];

  const settings: UserSettings = {
    theme: 'mist',
    glassBlur: 16,
    cardOpacity: 78,
    monthlyBudgetCents: 800000,
    aiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    aiModel: 'gemini-2.5-flash',
    hasAiApiKey: false,
    aiApiKeyHint: '',
    aiDedupEnabled: true,
    aiPrivacyMode: true,
    mcpMode: 'confirm',
    mcpToken: '',
    webhookProvider: 'none',
    webhookUrl: '',
    webhookExtra: '',
    webhookEnabled: false,
  };

  const fxRates: FxRateMap = {
    rates: { ...DEFAULT_RATES_TO_CNY },
    updatedAt: nowIso,
    source: 'demo',
  };

  return {
    accounts,
    categories,
    transactions,
    trashedTransactions,
    plannedExpenses,
    subscriptions,
    loans,
    healthAlerts,
    settings,
    fxRates,
  };
}

/** Clean blank-slate ledger for real personal use: keeps default categories & ¥0 starter accounts, wipes all demo records. */
export function createCleanBundle(
  existingSettings?: UserSettings | null,
  existingFxRates?: FxRateMap | null
): ReturnType<typeof createDemoBundle> {
  const base = createDemoBundle();
  const nowIso = new Date().toISOString();

  const starterAccounts: AccountItem[] = [
    { id: 'acc_wechat', name: '微信钱包', type: '电子钱包', currency: 'CNY', balanceCents: 0, initialBalanceCents: 0, color: '#10b981', icon: 'message-circle', hidden: false, updatedAt: nowIso },
    { id: 'acc_alipay', name: '支付宝', type: '电子钱包', currency: 'CNY', balanceCents: 0, initialBalanceCents: 0, color: '#0ea5e9', icon: 'smartphone', hidden: false, updatedAt: nowIso },
  ];

  return {
    accounts: starterAccounts,
    categories: base.categories,
    transactions: [],
    trashedTransactions: [],
    plannedExpenses: [],
    subscriptions: [],
    loans: [],
    healthAlerts: [],
    settings: existingSettings ? { ...base.settings, ...existingSettings } : base.settings,
    fxRates: existingFxRates
      ? { ...existingFxRates, rates: { ...DEFAULT_RATES_TO_CNY, ...existingFxRates.rates } }
      : { rates: { ...DEFAULT_RATES_TO_CNY }, updatedAt: nowIso, source: 'default' },
  };
}

export function hasDemoSampleData(state: {
  transactions: TransactionItem[];
  plannedExpenses: PlannedExpenseItem[];
  subscriptions: SubscriptionItem[];
  loans: LoanItem[];
}): boolean {
  return (
    state.transactions.some((t) => t.id.startsWith('demo_')) ||
    state.plannedExpenses.some((p) => p.id.startsWith('demo_')) ||
    state.subscriptions.some((s) => s.id.startsWith('demo_')) ||
    state.loans.some((l) => l.id.startsWith('demo_'))
  );
}
