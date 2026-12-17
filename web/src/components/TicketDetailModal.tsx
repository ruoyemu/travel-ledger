import { useEffect, useMemo, type CSSProperties, type ReactNode } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  Handshake,
  Repeat,
  SquarePen,
  Ticket,
} from 'lucide-react';
import { CURRENCY_SYMBOLS, type CurrencyCode } from '../../../shared/types';
import { useApp, type TicketDetailTarget } from '../context/AppContext';
import { daysBetweenIso, fmtCents, todayIso } from '../utils/format';
import { DynamicIcon } from '../utils/icons';
import {
  HaloWatermark,
  LaserBarcode,
  TicketPaperTexture,
  TicketSawtoothSeam,
} from './LaserTicketDecor';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const HEALTH_COLORS = {
  plan: '#d97706',
  sub: '#6366f1',
  lend: '#059669',
  borrow: '#e11d48',
};

const SOURCE_LABELS: Record<string, string> = {
  manual: '手动记账',
  ai_vision: 'AI 识图',
  ai_chat: 'AI 一句话',
  csv_import: 'CSV 导入',
  mcp: 'MCP 助手',
  calibration: '余额校准',
};

function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T00:00:00`);
}

function formatShortDate(iso: string, time?: string): string {
  const d = parseIsoDate(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const base = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  return time ? `${base} ${time}` : base;
}

function formatFullDate(iso: string, time?: string): string {
  const d = parseIsoDate(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const base = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  return time ? `${base} ${time}` : base;
}

function formatRelativeDay(iso: string, today: string): string {
  const diff = daysBetweenIso(iso, today);
  if (diff === 0) return '今天';
  if (diff === 1) return '昨天';
  if (diff === 2) return '前天';
  const d = parseIsoDate(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(5);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function extractTimeHHmm(createdAt?: string): string | undefined {
  if (!createdAt) return undefined;
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return undefined;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function splitCents(cents: number, currency: CurrencyCode): {
  symbol: string;
  intPart: string;
  decPart: string;
} {
  const symbol = CURRENCY_SYMBOLS[currency] || '¥';
  const abs = Math.abs(cents) / 100;
  const fixed = abs.toFixed(2);
  const [rawInt, rawDec] = fixed.split('.');
  const intPart = Number(rawInt).toLocaleString('zh-CN');
  return { symbol, intPart, decPart: `.${rawDec}` };
}

function downloadIcsFile(uid: string, dateIso: string, title: string, amountText: string, desc: string) {
  const dt = dateIso.replace(/-/g, '');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MoneyBook//CN',
    'BEGIN:VEVENT',
    `UID:${uid}@moneybook`,
    `DTSTART;VALUE=DATE:${dt}`,
    `SUMMARY:${title} (${amountText})`,
    `DESCRIPTION:${desc}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Matte Blue-Archive-inspired vertical collectible ticket with real semicircular side cutouts & sawtooth seam (NO rainbow laser foil) */
function CollectibleNotchedTicket({
  top,
  bottom,
  accentColor,
  notchRadius = 10,
  radius = 24,
  fill = 'rgb(var(--card-rgb))',
  stubFill,
  className = '',
  onClick,
}: {
  top: ReactNode;
  bottom: ReactNode;
  accentColor: string;
  notchRadius?: number;
  radius?: number;
  fill?: string;
  stubFill?: string;
  className?: string;
  onClick?: () => void;
}) {
  const r = notchRadius;
  const innerR = r - 0.5;
  const bottomFill = stubFill || `color-mix(in srgb, ${accentColor} 6%, ${fill})`;
  const topBg = `radial-gradient(circle ${r}px at 0 100%, transparent ${innerR}px, ${fill} ${r}px) bottom left / 51% 100% no-repeat, radial-gradient(circle ${r}px at 100% 100%, transparent ${innerR}px, ${fill} ${r}px) bottom right / 51% 100% no-repeat`;
  const bottomBg = `radial-gradient(circle ${r}px at 0 0, transparent ${innerR}px, ${bottomFill} ${r}px) top left / 51% 100% no-repeat, radial-gradient(circle ${r}px at 100% 0, transparent ${innerR}px, ${bottomFill} ${r}px) top right / 51% 100% no-repeat`;
  const seamStroke = `color-mix(in srgb, ${accentColor} 44%, var(--card-border))`;

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      style={{ '--ticket-accent': accentColor } as CSSProperties}
      className={`flex flex-col text-center ${className}`}
    >
      {/* Upper Main Ticket Half */}
      <div
        className="relative w-full overflow-hidden"
        style={{
          borderTopLeftRadius: `${radius}px`,
          borderTopRightRadius: `${radius}px`,
          background: topBg,
        }}
      >
        <TicketPaperTexture />
        <div className="relative z-10">{top}</div>
        {/* Anti-crack bridge strictly inside notches */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[1px] h-[2px] z-[2]"
          style={{ left: `${r + 1}px`, right: `${r + 1}px`, background: fill }}
        />
      </div>

      {/* Horizontal Sawtooth Perforation Seam Across Notches */}
      <div className="relative w-full h-0 z-20">
        <div
          className="pointer-events-none absolute -top-[3.5px] h-[7px]"
          style={{ left: `${r + 3}px`, right: `${r + 3}px` }}
        >
          <TicketSawtoothSeam
            orientation="horizontal"
            lineOnly
            strokeColor={seamStroke}
            className="w-full h-full"
          />
        </div>
      </div>

      {/* Lower Detached-Style Stub Half */}
      <div
        className="relative w-full overflow-hidden"
        style={{
          borderBottomLeftRadius: `${radius}px`,
          borderBottomRightRadius: `${radius}px`,
          background: bottomBg,
        }}
      >
        <TicketPaperTexture />
        <div className="relative z-10">{bottom}</div>
      </div>
    </Wrapper>
  );
}

interface RelatedMiniItem {
  target: TicketDetailTarget;
  dateLabel: string;
  subLabel: string;
  amountText: string;
  isCurrent: boolean;
}

interface DetailRow {
  label: string;
  value: ReactNode;
}

export function TicketDetailModal() {
  const {
    ticketDetail,
    openTicketDetail,
    closeTicketDetail,
    accounts,
    categories,
    transactions,
    plannedExpenses,
    subscriptions,
    loans,
    displayCurrency,
    convertToDisplay,
    privacyMask,
    openEntryModal,
    openPlanModal,
    openSubModal,
    openLoanModal,
    showToast,
  } = useApp();

  useEffect(() => {
    if (!ticketDetail) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTicketDetail();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ticketDetail, closeTicketDetail]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const today = todayIso();

  if (!ticketDetail) return null;

  const renderAccountBadge = (accountId: string | null | undefined, fallback = '默认账户') => {
    const acc = accountId ? accMap.get(accountId) : undefined;
    if (!acc) return <span className="font-semibold text-main">{fallback}</span>;
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] border border-hairline text-xs font-semibold text-main">
        <span
          className="w-4 h-4 rounded-full flex items-center justify-center text-white shrink-0"
          style={{ background: acc.color }}
        >
          <DynamicIcon name={acc.icon} className="w-2.5 h-2.5" />
        </span>
        <span>{acc.name}</span>
      </span>
    );
  };

  let accentColor = '#b85c3b';
  let passCode = 'ARCHIVE PASS';
  let serialCode = 'NO.01';
  let badgeTag = 'BILL';
  let heroIcon: ReactNode = null;
  let heroTitle = '';
  let heroDateLine = '';
  let rawDateIso = today;
  let amountCents = 0;
  let currency: CurrencyCode = 'CNY';
  let amountPrefix = '';
  let heroSubtitle = '';
  let pillText = '';
  let onEditAction: () => void = () => {};
  let rows: DetailRow[] = [];
  let relatedHeading = '';
  let relatedCountLabel = '';
  let relatedItems: RelatedMiniItem[] = [];

  if (ticketDetail.kind === 'tx') {
    const tx = transactions.find((t) => t.id === ticketDetail.id);
    if (!tx) return null;

    const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
    const acc = accMap.get(tx.accountId);
    const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
    const timeStr = extractTimeHHmm(tx.createdAt);

    accentColor = tx.type === 'transfer' ? '#6366f1' : cat?.color || '#b85c3b';
    passCode = tx.type === 'income' ? 'INCOME-PASS' : tx.type === 'transfer' ? 'TRANSFER-PASS' : 'EXPENSE-PASS';
    serialCode = `NO.${tx.date.slice(5).replace('-', '')}`;
    badgeTag = tx.type === 'income' ? '收入' : tx.type === 'transfer' ? '转账' : '支出';
    rawDateIso = tx.date;
    heroIcon = (
      <DynamicIcon
        name={tx.type === 'transfer' ? 'arrow-left-right' : cat?.icon || 'tag'}
        className="w-8 h-8 text-white"
      />
    );
    heroTitle =
      tx.note ||
      (tx.type === 'transfer'
        ? `${acc?.name || '账户'} → ${toAcc?.name || '账户'}`
        : cat?.name || '账单');
    heroDateLine = formatShortDate(tx.date, timeStr);
    amountCents = Math.abs(tx.amountCents);
    currency = tx.currency;
    amountPrefix = tx.type === 'income' || tx.isRefund ? '+' : '';
    heroSubtitle =
      tx.type === 'transfer'
        ? '内部转账'
        : `${cat?.name || '其他'}${tx.isRefund ? ' · 退款冲抵' : ''}`;
    pillText =
      tx.type === 'transfer'
        ? `${acc?.name || '账户'} → ${toAcc?.name || '账户'}`
        : `${cat?.name || '账单'} · ${acc?.name || '账户'}`;

    onEditAction = () => {
      closeTicketDetail();
      openEntryModal('manual', tx.type, tx, null, { kind: 'tx', id: tx.id });
    };

    rows = [
      {
        label: '金额',
        value: (
          <span className="tabular-nums">
            {fmtCents(Math.abs(tx.amountCents), tx.currency, { masked: privacyMask })}
            {tx.currency !== 'CNY' && (
              <span className="text-xs font-normal text-dim ml-1.5">
                (≈ {fmtCents(Math.abs(tx.baseAmountCents), 'CNY', { masked: privacyMask })})
              </span>
            )}
          </span>
        ),
      },
      {
        label: '类型',
        value:
          tx.type === 'income'
            ? '收入'
            : tx.type === 'transfer'
              ? '账户转账'
              : tx.isRefund
                ? '支出（退款冲抵）'
                : '支出',
      },
      ...(tx.type === 'transfer'
        ? [
            { label: '转出账户', value: renderAccountBadge(tx.accountId) },
            { label: '转入账户', value: renderAccountBadge(tx.toAccountId) },
          ]
        : [
            { label: '分类', value: cat?.name || '其他' },
            { label: '账户', value: renderAccountBadge(tx.accountId) },
          ]),
      { label: '时间', value: <span className="tabular-nums">{formatFullDate(tx.date, timeStr)}</span> },
      ...(tx.note ? [{ label: '备注', value: <span className="break-all">{tx.note}</span> }] : []),
      { label: '来源', value: SOURCE_LABELS[tx.source] || '手动记账' },
    ];

    const siblings = transactions
      .filter((item) =>
        tx.type === 'transfer'
          ? item.type === 'transfer'
          : tx.categoryId
            ? item.categoryId === tx.categoryId && item.type === tx.type
            : item.type === tx.type
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    const totalBaseCents = siblings.reduce((sum, item) => sum + Math.abs(item.baseAmountCents), 0);
    relatedHeading = `「${tx.type === 'transfer' ? '账户转账' : cat?.name || '账单'}」的记录`;
    relatedCountLabel = `${siblings.length} 笔 · ${fmtCents(totalBaseCents, 'CNY', { masked: privacyMask })}`;
    relatedItems = siblings.map((item) => ({
      target: { kind: 'tx', id: item.id },
      dateLabel: formatRelativeDay(item.date, today),
      subLabel:
        item.id === tx.id
          ? '这一笔'
          : item.note
            ? item.note.slice(0, 7)
            : extractTimeHHmm(item.createdAt) || item.date.slice(5),
      amountText: fmtCents(Math.abs(item.amountCents), item.currency, { masked: privacyMask }),
      isCurrent: item.id === tx.id,
    }));
  } else if (ticketDetail.kind === 'plan') {
    const plan = plannedExpenses.find((p) => p.id === ticketDetail.id);
    if (!plan) return null;

    const acc = plan.accountId ? accMap.get(plan.accountId) : undefined;
    const daysLeft = daysBetweenIso(today, plan.targetDate);
    const countdownText = plan.done
      ? '已完成并入账'
      : daysLeft === 0
        ? '今天到期'
        : daysLeft > 0
          ? `还剩 ${daysLeft} 天`
          : `已过 ${-daysLeft} 天`;

    accentColor = HEALTH_COLORS.plan;
    passCode = 'PLAN-PASS';
    serialCode = `NO.${plan.targetDate.slice(5).replace('-', '')}`;
    badgeTag = '计划';
    rawDateIso = plan.targetDate;
    heroIcon = <Ticket className="w-8 h-8 text-white" />;
    heroTitle = plan.title;
    heroDateLine = formatShortDate(plan.targetDate, plan.remindTime);
    amountCents = convertToDisplay(plan.amountCents, plan.currency);
    currency = displayCurrency;
    heroSubtitle = `支出计划 · ${countdownText}`;
    pillText = `计划 · ${acc?.name || '默认账户'}`;

    onEditAction = () => {
      closeTicketDetail();
      openPlanModal(plan.targetDate, plan, { kind: 'plan', id: plan.id });
    };

    rows = [
      {
        label: '预计金额',
        value: (
          <span className="tabular-nums">
            {fmtCents(amountCents, displayCurrency, { masked: privacyMask })}
            {plan.currency !== displayCurrency && (
              <span className="text-xs font-normal text-dim ml-1.5">
                (原 {fmtCents(plan.amountCents, plan.currency, { masked: privacyMask })})
              </span>
            )}
          </span>
        ),
      },
      { label: '类型', value: '支出计划' },
      {
        label: '状态',
        value: (
          <span className={plan.done ? 'text-income font-semibold' : 'text-[#d97706] font-semibold'}>
            {countdownText}
          </span>
        ),
      },
      { label: '付款账户', value: renderAccountBadge(plan.accountId) },
      { label: '目标时间', value: <span className="tabular-nums">{formatFullDate(plan.targetDate, plan.remindTime)}</span> },
      ...(plan.note ? [{ label: '备注', value: <span className="break-all">{plan.note}</span> }] : []),
      {
        label: '日历提醒',
        value: (
          <button
            type="button"
            onClick={() => {
              downloadIcsFile(
                plan.id,
                plan.targetDate,
                plan.title,
                fmtCents(plan.amountCents, plan.currency),
                plan.note || `支出计划提醒 ${plan.remindTime}`
              );
              showToast('已导出 .ics 日历提醒文件', 'success');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--hover-bg)] border border-hairline text-xs font-semibold text-main cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-accent" />
            导出 .ics
          </button>
        ),
      },
    ];

    const siblings = [...plannedExpenses].sort((a, b) => a.targetDate.localeCompare(b.targetDate));
    const totalBase = siblings.reduce(
      (sum, item) => sum + convertToDisplay(item.amountCents, item.currency),
      0
    );
    relatedHeading = '「支出计划」的记录';
    relatedCountLabel = `${siblings.length} 项 · ${fmtCents(totalBase, displayCurrency, { masked: privacyMask })}`;
    relatedItems = siblings.map((item) => ({
      target: { kind: 'plan', id: item.id },
      dateLabel: formatRelativeDay(item.targetDate, today),
      subLabel: item.id === plan.id ? '这一笔' : item.done ? '已完成' : item.title.slice(0, 6),
      amountText: fmtCents(convertToDisplay(item.amountCents, item.currency), displayCurrency, { masked: privacyMask }),
      isCurrent: item.id === plan.id,
    }));
  } else if (ticketDetail.kind === 'sub') {
    const sub = subscriptions.find((s) => s.id === ticketDetail.id);
    if (!sub) return null;

    const acc = sub.accountId ? accMap.get(sub.accountId) : undefined;
    const daysLeft = daysBetweenIso(today, sub.nextDate);
    const dueLabel = daysLeft === 0 ? '今日扣款' : daysLeft > 0 ? `${daysLeft} 天后扣款` : `已过期 ${-daysLeft} 天`;

    accentColor = sub.color || HEALTH_COLORS.sub;
    passCode = 'SUB-PASS';
    serialCode = `NO.${sub.nextDate.slice(5).replace('-', '')}`;
    badgeTag = '订阅';
    rawDateIso = sub.nextDate;
    heroIcon = <Repeat className="w-8 h-8 text-white" />;
    heroTitle = sub.name;
    heroDateLine = `${formatShortDate(sub.nextDate)} · ${sub.cycle}`;
    amountCents = convertToDisplay(sub.amountCents, sub.currency);
    currency = displayCurrency;
    heroSubtitle = `周期订阅 · ${dueLabel}`;
    pillText = `${sub.cycle}订阅 · ${acc?.name || '默认账户'}`;

    onEditAction = () => {
      closeTicketDetail();
      openSubModal(sub.nextDate, sub, { kind: 'sub', id: sub.id });
    };

    const monthlyOrig =
      sub.cycle === '每年'
        ? Math.round(sub.amountCents / 12)
        : sub.cycle === '每季'
          ? Math.round(sub.amountCents / 3)
          : sub.amountCents;
    const monthlyEquiv = convertToDisplay(monthlyOrig, sub.currency);

    rows = [
      {
        label: '每期金额',
        value: (
          <span className="tabular-nums">
            {fmtCents(amountCents, displayCurrency, { masked: privacyMask })}
            {sub.currency !== displayCurrency && (
              <span className="text-xs font-normal text-dim ml-1.5">
                (原 {fmtCents(sub.amountCents, sub.currency, { masked: privacyMask })})
              </span>
            )}
          </span>
        ),
      },
      { label: '类型', value: '周期订阅' },
      {
        label: '扣款周期',
        value: `${sub.cycle}（折合月均 ${fmtCents(monthlyEquiv, displayCurrency, { masked: privacyMask })}）`,
      },
      { label: '扣款账户', value: renderAccountBadge(sub.accountId) },
      { label: '下次扣款', value: <span className="tabular-nums">{formatFullDate(sub.nextDate)}</span> },
      {
        label: '日历提醒',
        value: (
          <button
            type="button"
            onClick={() => {
              downloadIcsFile(
                sub.id,
                sub.nextDate,
                sub.name,
                fmtCents(sub.amountCents, sub.currency),
                `${sub.cycle}自动续费提醒`
              );
              showToast('已导出 .ics 日历提醒文件', 'success');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--hover-bg)] border border-hairline text-xs font-semibold text-main cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-accent" />
            导出 .ics
          </button>
        ),
      },
    ];

    const siblings = [...subscriptions].sort((a, b) => a.nextDate.localeCompare(b.nextDate));
    const monthlySum = siblings.reduce((sum, s) => {
      const m = s.cycle === '每年' ? Math.round(s.amountCents / 12) : s.cycle === '每季' ? Math.round(s.amountCents / 3) : s.amountCents;
      return sum + convertToDisplay(m, s.currency);
    }, 0);
    relatedHeading = '「周期订阅」的记录';
    relatedCountLabel = `${siblings.length} 项 · 月均 ${fmtCents(monthlySum, displayCurrency, { masked: privacyMask })}`;
    relatedItems = siblings.map((item) => ({
      target: { kind: 'sub', id: item.id },
      dateLabel: formatRelativeDay(item.nextDate, today),
      subLabel: item.id === sub.id ? '这一笔' : item.name.slice(0, 6),
      amountText: fmtCents(convertToDisplay(item.amountCents, item.currency), displayCurrency, { masked: privacyMask }),
      isCurrent: item.id === sub.id,
    }));
  } else {
    const loan = loans.find((l) => l.id === ticketDetail.id);
    if (!loan) return null;

    const acc = accMap.get(loan.accountId);
    const isLend = loan.direction === 'lend';
    accentColor = isLend ? HEALTH_COLORS.lend : HEALTH_COLORS.borrow;
    passCode = isLend ? 'LEND-PASS' : 'BORROW-PASS';
    serialCode = `NO.${loan.date.slice(5).replace('-', '')}`;
    badgeTag = isLend ? '借出' : '借入';
    rawDateIso = loan.date;
    heroIcon = <Handshake className="w-8 h-8 text-white" />;
    heroTitle = loan.person;
    heroDateLine = formatShortDate(loan.date);
    amountCents = convertToDisplay(loan.amountCents, loan.currency);
    currency = displayCurrency;
    heroSubtitle = `${isLend ? '借出给对方' : '向对方借入'} · ${loan.settled ? '已结清' : '未结清'}`;
    pillText = `${isLend ? '借出' : '借入'} · ${acc?.name || '账户'}`;

    onEditAction = () => {
      closeTicketDetail();
      openLoanModal(loan.date, loan, { kind: 'loan', id: loan.id });
    };

    rows = [
      {
        label: '金额',
        value: (
          <span className="tabular-nums">
            {fmtCents(amountCents, displayCurrency, { masked: privacyMask })}
            {loan.currency !== displayCurrency && (
              <span className="text-xs font-normal text-dim ml-1.5">
                (原 {fmtCents(loan.amountCents, loan.currency, { masked: privacyMask })})
              </span>
            )}
          </span>
        ),
      },
      { label: '类型', value: isLend ? '借出（别人欠我）' : '借入（我欠别人）' },
      { label: '往来对象', value: loan.person },
      { label: '关联账户', value: renderAccountBadge(loan.accountId) },
      { label: '发生时间', value: <span className="tabular-nums">{formatFullDate(loan.date)}</span> },
      {
        label: '结清状态',
        value: (
          <span className={loan.settled ? 'text-income font-semibold' : 'text-expense font-semibold'}>
            {loan.settled ? '已结清' : '未结清'}
          </span>
        ),
      },
      ...(loan.note ? [{ label: '备注', value: <span className="break-all">{loan.note}</span> }] : []),
    ];

    const samePersonLoans = loans.filter((l) => l.person === loan.person);
    const siblings = (samePersonLoans.length > 1 ? samePersonLoans : loans)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
    const totalLoanCents = siblings.reduce((sum, item) => sum + convertToDisplay(item.amountCents, item.currency), 0);
    relatedHeading = samePersonLoans.length > 1 ? `「${loan.person}」的记录` : '「借贷往来」的记录';
    relatedCountLabel = `${siblings.length} 笔 · ${fmtCents(totalLoanCents, displayCurrency, { masked: privacyMask })}`;
    relatedItems = siblings.map((item) => ({
      target: { kind: 'loan', id: item.id },
      dateLabel: formatRelativeDay(item.date, today),
      subLabel: item.id === loan.id ? '这一笔' : `${item.person} · ${item.direction === 'lend' ? '借出' : '借入'}`,
      amountText: fmtCents(convertToDisplay(item.amountCents, item.currency), displayCurrency, { masked: privacyMask }),
      isCurrent: item.id === loan.id,
    }));
  }

  const splitAmt = splitCents(amountCents, currency);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      {/* Backdrop */}
      <div
        onClick={closeTicketDetail}
        className="absolute inset-0 bg-black/55 backdrop-blur-sm transition-opacity"
      />

      {/* Ticket Detail Sheet / Modal */}
      <div
        className="relative w-full sm:max-w-[432px] h-[93dvh] sm:h-auto sm:max-h-[90vh] rounded-t-[30px] sm:rounded-[32px] overflow-hidden shadow-[0_24px_64px_rgba(15,12,8,0.42)] flex flex-col spring-enter"
        style={{
          background: `linear-gradient(180deg, color-mix(in srgb, ${accentColor} 64%, #1f1a17) 0%, color-mix(in srgb, ${accentColor} 50%, var(--bg-base)) 38%, color-mix(in srgb, ${accentColor} 28%, var(--bg-base)) 70%, color-mix(in srgb, ${accentColor} 11%, var(--bg-base)) 85%, var(--bg-base) 96%)`,
        }}
      >
        {/* Top Floating Glass Controls */}
        <div className="shrink-0 px-5 pt-4 pb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={closeTicketDetail}
            aria-label="返回"
            className="pressable w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 border border-white/30 backdrop-blur-md text-white flex items-center justify-center shadow-sm cursor-pointer"
          >
            <ArrowLeft className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={onEditAction}
            aria-label="编辑"
            className="pressable w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 border border-white/30 backdrop-blur-md text-white flex items-center justify-center shadow-sm cursor-pointer"
          >
            <SquarePen className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-5 pb-6 pt-1 space-y-4">
          {/* ==================== CENTER HERO MATTE COLLECTIBLE TICKET (BLUE-ARCHIVE INSPIRED, NO LASER FOIL) ==================== */}
          <div className="flex flex-col items-center">
            <div
              className="w-[272px] sm:w-[288px]"
              style={{ filter: 'drop-shadow(0 18px 32px rgba(24, 16, 10, 0.22))' }}
            >
              <CollectibleNotchedTicket
                accentColor={accentColor}
                notchRadius={10}
                radius={24}
                fill="rgb(var(--card-rgb))"
                top={
                  <div>
                    {/* Diagonal-Stripe Anime Tech Top Bar (in ticket's own accent color) */}
                    <div
                      className="relative px-4 py-2 flex items-center justify-between text-[9.5px] font-mono font-extrabold tracking-[0.16em] text-white overflow-hidden"
                      style={{
                        background: `linear-gradient(95deg, ${accentColor} 0%, color-mix(in srgb, ${accentColor} 76%, #ffffff) 100%)`,
                      }}
                    >
                      <div className="absolute inset-0 ba-stripe-bar opacity-45 pointer-events-none" />
                      <span className="relative z-10">✦ {passCode}</span>
                      <span className="relative z-10">{serialCode}</span>
                    </div>

                    {/* Ticket Upper Body */}
                    <div className="relative px-6 pt-5 pb-5 flex flex-col items-center">
                      {/* Geometric Anime Halo Watermark Behind Icon */}
                      <HaloWatermark
                        color={accentColor}
                        className="absolute left-1/2 top-2 -translate-x-1/2 w-28 h-28 opacity-85"
                      />

                      <div className="relative z-10 w-[68px] h-[68px] rounded-[21px] bg-white p-[5px] shadow-[0_8px_22px_rgba(0,0,0,0.12)]">
                        <div
                          className="w-full h-full rounded-[16px] flex items-center justify-center"
                          style={{ background: accentColor }}
                        >
                          {heroIcon}
                        </div>
                      </div>

                      {/* Slanted Parallelogram Badge + Title */}
                      <div className="relative z-10 mt-3 flex items-center justify-center gap-1.5 max-w-full">
                        <span
                          className="inline-block -skew-x-12 px-2 py-0.5 text-[9.5px] font-extrabold text-white shrink-0 shadow-2xs"
                          style={{ background: accentColor }}
                        >
                          <span className="inline-block skew-x-12 tracking-wider">{badgeTag}</span>
                        </span>
                        <h2 className="text-[19px] font-extrabold text-main leading-snug line-clamp-2">
                          {heroTitle}
                        </h2>
                      </div>

                      <div className="relative z-10 mt-1 text-xs font-medium text-dim tabular-nums">
                        {heroDateLine}
                      </div>
                    </div>
                  </div>
                }
                bottom={
                  <div className="px-5 pt-4 pb-4 flex flex-col items-center">
                    {privacyMask ? (
                      <div className="text-[30px] font-extrabold tracking-widest text-main leading-none">
                        ••••••
                      </div>
                    ) : (
                      <div className="flex items-baseline justify-center text-main tabular-nums">
                        <span className="text-xl font-bold mr-0.5" style={{ color: accentColor }}>
                          {amountPrefix}
                          {splitAmt.symbol}
                        </span>
                        <span className="text-[36px] font-extrabold tracking-tight leading-none">
                          {splitAmt.intPart}
                        </span>
                        <span className="text-[22px] font-bold leading-none">
                          {splitAmt.decPart}
                        </span>
                      </div>
                    )}
                    <div className="mt-1 text-xs font-medium text-dim">
                      {heroSubtitle}
                    </div>

                    {/* Collectible Ticket Micro-Barcode Footer */}
                    <div className="mt-3.5 pt-2.5 w-full border-t border-hairline/70 flex items-end justify-between gap-2">
                      <div className="text-left">
                        <div
                          className="text-[8px] font-mono font-bold tracking-[0.16em] uppercase"
                          style={{ color: `color-mix(in srgb, ${accentColor} 78%, var(--text-muted))` }}
                        >
                          TRAVEL LEDGER ARCHIVE
                        </div>
                        <LaserBarcode
                          style={{ color: `color-mix(in srgb, ${accentColor} 46%, var(--text-muted))` }}
                          className="w-20 h-3 mt-0.5 opacity-70"
                        />
                      </div>
                      <div
                        className="text-[9px] font-mono font-bold tracking-[0.12em] tabular-nums"
                        style={{ color: `color-mix(in srgb, ${accentColor} 76%, var(--text-muted))` }}
                      >
                        ✦ {rawDateIso}
                      </div>
                    </div>
                  </div>
                }
              />
            </div>

            {/* Floating Category · Account Pill */}
            <div className="mt-4 inline-flex items-center px-4 py-1.5 rounded-full bg-[rgba(var(--card-rgb),0.96)] shadow-[0_4px_14px_rgba(0,0,0,0.08)] text-xs font-semibold text-main">
              {pillText}
            </div>
          </div>

          {/* ==================== STRUCTURED DETAIL INFO CARD ==================== */}
          <div className="rounded-[22px] bg-[rgba(var(--card-rgb),0.97)] shadow-[0_6px_20px_rgba(0,0,0,0.06)] px-5 py-1 divide-y divide-hairline">
            {rows.map((row) => (
              <div key={row.label} className="py-3.5 flex items-center justify-between gap-4 text-[13.5px]">
                <span className="text-dim font-medium shrink-0">{row.label}</span>
                <div className="font-semibold text-main text-right min-w-0">{row.value}</div>
              </div>
            ))}
          </div>

          {/* ==================== BOTTOM RELATED MATTE COLLECTIBLE MINI TICKETS ==================== */}
          {relatedItems.length > 0 && (
            <div className="pt-1">
              <div className="flex items-baseline justify-between gap-2 px-1">
                <h3 className="text-sm font-bold text-main truncate">{relatedHeading}</h3>
                <span className="text-xs font-medium text-sub tabular-nums shrink-0">
                  {relatedCountLabel}
                </span>
              </div>

              <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
                {relatedItems.map((item) => {
                  const miniFill = item.isCurrent
                    ? `color-mix(in srgb, ${accentColor} 12%, rgb(var(--card-rgb)))`
                    : 'rgb(var(--card-rgb))';
                  const miniStubFill = item.isCurrent
                    ? `color-mix(in srgb, ${accentColor} 18%, rgb(var(--card-rgb)))`
                    : `color-mix(in srgb, ${accentColor} 5%, rgb(var(--card-rgb)))`;
                  return (
                    <div
                      key={`${item.target.kind}_${item.target.id}`}
                      className="w-[122px] shrink-0"
                      style={{
                        filter: item.isCurrent
                          ? 'drop-shadow(0 6px 14px rgba(24, 16, 10, 0.12))'
                          : 'drop-shadow(0 3px 8px rgba(24, 16, 10, 0.06))',
                      }}
                    >
                      <CollectibleNotchedTicket
                        accentColor={accentColor}
                        notchRadius={6}
                        radius={14}
                        fill={miniFill}
                        stubFill={miniStubFill}
                        onClick={() => openTicketDetail(item.target)}
                        className="w-full cursor-pointer transition hover:-translate-y-0.5"
                        top={
                          <div>
                            <div
                              className="relative h-[5px] w-full overflow-hidden"
                              style={{
                                background: `linear-gradient(95deg, ${accentColor} 0%, color-mix(in srgb, ${accentColor} 72%, #ffffff) 100%)`,
                              }}
                            >
                              <div className="absolute inset-0 ba-stripe-bar opacity-50" />
                            </div>
                            <div className="px-2.5 pt-2.5 pb-2.5">
                              <div className="text-[12.5px] font-extrabold text-main tabular-nums truncate">
                                {item.dateLabel}
                              </div>
                              <div
                                className={`text-[10.5px] mt-0.5 truncate ${
                                  item.isCurrent ? 'font-bold text-main' : 'text-dim'
                                }`}
                                style={item.isCurrent ? { color: accentColor } : undefined}
                              >
                                {item.subLabel}
                              </div>
                            </div>
                          </div>
                        }
                        bottom={
                          <div className="px-2.5 pt-2.5 pb-2.5">
                            <div className="text-[13.5px] font-extrabold text-main tabular-nums truncate">
                              {item.amountText}
                            </div>
                            <LaserBarcode
                              style={{ color: `color-mix(in srgb, ${accentColor} 40%, var(--text-muted))` }}
                              className="w-12 h-2 mx-auto mt-1 opacity-55"
                            />
                          </div>
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
