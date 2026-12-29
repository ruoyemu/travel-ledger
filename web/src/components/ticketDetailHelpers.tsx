import type { ReactNode } from 'react';
import {
  CURRENCY_SYMBOLS,
  type AccountItem,
  type CategoryItem,
  type CurrencyCode,
  type TransactionItem,
} from '../../../shared/types';
import type { TicketDetailTarget } from '../context/AppContext';
import { daysBetweenIso, fmtCents } from '../utils/format';
import { DynamicIcon } from '../utils/icons';
import { HEALTH_ENTRY_COLORS } from './useHealthTicketGesture';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const HEALTH_COLORS = HEALTH_ENTRY_COLORS;

const SOURCE_LABELS: Record<string, string> = {
  manual: '手动记账',
  ai_vision: 'AI 识图',
  ai_chat: 'AI 一句话',
  csv_import: 'CSV 导入',
  mcp: 'MCP 助手',
  calibration: '余额校准',
};

export interface RelatedMiniItem {
  target: TicketDetailTarget;
  dateLabel: string;
  subLabel: string;
  amountText: string;
  isCurrent: boolean;
}

export interface DetailRow {
  label: string;
  value: ReactNode;
}

export interface TicketDetailViewModel {
  accentColor: string;
  passCode: string;
  serialCode: string;
  badgeTag: string;
  heroIcon: ReactNode;
  heroTitle: string;
  heroDateLine: string;
  rawDateIso: string;
  amountCents: number;
  currency: CurrencyCode;
  amountPrefix: string;
  heroSubtitle: string;
  pillText: string;
  onEditAction: () => void;
  rows: DetailRow[];
  relatedHeading: string;
  relatedCountLabel: string;
  relatedItems: RelatedMiniItem[];
}

function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T00:00:00`);
}

export function formatShortDate(iso: string, time?: string): string {
  const d = parseIsoDate(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const base = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  return time ? `${base} ${time}` : base;
}

export function formatFullDate(iso: string, time?: string): string {
  const d = parseIsoDate(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const base = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  return time ? `${base} ${time}` : base;
}

export function formatRelativeDay(iso: string, today: string): string {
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

export function splitCents(cents: number, currency: CurrencyCode) {
  const symbol = CURRENCY_SYMBOLS[currency] || '¥';
  const zeroDec = currency === 'JPY' || currency === 'KRW';
  const abs = Math.abs(cents) / 100;
  if (zeroDec) {
    return { symbol, intPart: Math.round(abs).toLocaleString('zh-CN'), decPart: '' };
  }
  const fixed = abs.toFixed(2);
  const [rawInt, rawDec] = fixed.split('.');
  return { symbol, intPart: Number(rawInt).toLocaleString('zh-CN'), decPart: `.${rawDec}` };
}

export function downloadIcsFile(uid: string, dateIso: string, title: string, amountText: string, desc: string) {
  const dt = dateIso.replace(/-/g, '');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TravelLedger//CN',
    'BEGIN:VEVENT',
    `UID:${uid}@travelledger`,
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

export function renderAccountBadge(accMap: Map<string, AccountItem>, accountId: string | null | undefined, fallback = '默认账户') {
  const acc = accountId ? accMap.get(accountId) : undefined;
  if (!acc) return <span className="font-semibold text-main">{fallback}</span>;
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] border border-hairline text-xs font-semibold text-main">
      <span className="w-4 h-4 rounded-full flex items-center justify-center text-white shrink-0" style={{ background: acc.color }}>
        <DynamicIcon name={acc.icon} className="w-2.5 h-2.5" />
      </span>
      <span>{acc.name}</span>
    </span>
  );
}

export function buildTxDetailModel(params: {
  id: string;
  today: string;
  catMap: Map<string, CategoryItem>;
  accMap: Map<string, AccountItem>;
  transactions: TransactionItem[];
  displayCurrency: CurrencyCode;
  convertToDisplay: (cents: number, fromCurrency: CurrencyCode) => number;
  privacyMask: boolean;
  closeTicketDetail: () => void;
  openEntryModal: (
    tab?: 'manual' | 'vision' | 'chat',
    initialType?: 'expense' | 'income' | 'transfer',
    editTx?: TransactionItem | null,
    prefillTx?: Partial<TransactionItem> | null,
    returnToTicket?: TicketDetailTarget | null
  ) => void;
}): TicketDetailViewModel | null {
  const {
    id,
    today,
    catMap,
    accMap,
    transactions,
    displayCurrency,
    convertToDisplay,
    privacyMask,
    closeTicketDetail,
    openEntryModal,
  } = params;
  const tx = transactions.find((t) => t.id === id);
  if (!tx) return null;

  const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
  const acc = accMap.get(tx.accountId);
  const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
  const timeStr = extractTimeHHmm(tx.createdAt);

  const siblings = transactions
    .filter((item) =>
      tx.type === 'transfer'
        ? item.type === 'transfer'
        : tx.categoryId
          ? item.categoryId === tx.categoryId && item.type === tx.type
          : item.type === tx.type
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  const totalDisplayCents = siblings.reduce(
    (sum, item) =>
      sum +
      (tx.type === 'transfer'
        ? Math.abs(convertToDisplay(item.amountCents, item.currency))
        : convertToDisplay(item.amountCents, item.currency)),
    0
  );

  return {
    accentColor: tx.type === 'transfer' ? '#6366f1' : cat?.color || '#b85c3b',
    passCode: tx.type === 'income' ? 'INCOME-PASS' : tx.type === 'transfer' ? 'TRANSFER-PASS' : 'EXPENSE-PASS',
    serialCode: `NO.${tx.date.slice(5).replace('-', '')}`,
    badgeTag: tx.type === 'income' ? '收入' : tx.type === 'transfer' ? '转账' : '支出',
    rawDateIso: tx.date,
    heroIcon: (
      <DynamicIcon name={tx.type === 'transfer' ? 'arrow-left-right' : cat?.icon || 'tag'} className="w-8 h-8 text-white" />
    ),
    heroTitle:
      tx.note || (tx.type === 'transfer' ? `${acc?.name || '账户'} → ${toAcc?.name || '账户'}` : cat?.name || '账单'),
    heroDateLine: formatShortDate(tx.date, timeStr),
    amountCents: Math.abs(tx.amountCents),
    currency: tx.currency,
    amountPrefix: tx.type === 'income' || tx.isRefund ? '+' : '',
    heroSubtitle: tx.type === 'transfer' ? '内部转账' : `${cat?.name || '其他'}${tx.isRefund ? ' · 退款冲抵' : ''}`,
    pillText:
      tx.type === 'transfer' ? `${acc?.name || '账户'} → ${toAcc?.name || '账户'}` : `${cat?.name || '账单'} · ${acc?.name || '账户'}`,
    onEditAction: () => {
      closeTicketDetail();
      openEntryModal('manual', tx.type, tx, null, { kind: 'tx', id: tx.id });
    },
    rows: [
      {
        label: '金额',
        value: (
          <span className="tabular-nums">
            {fmtCents(Math.abs(tx.amountCents), tx.currency, { masked: privacyMask })}
            {tx.currency !== displayCurrency && (
              <span className="text-xs font-normal text-dim ml-1.5">
                (≈ {fmtCents(Math.abs(convertToDisplay(tx.amountCents, tx.currency)), displayCurrency, { masked: privacyMask })})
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
            { label: '转出账户', value: renderAccountBadge(accMap, tx.accountId) },
            { label: '转入账户', value: renderAccountBadge(accMap, tx.toAccountId) },
          ]
        : [
            { label: '分类', value: cat?.name || '其他' },
            { label: '账户', value: renderAccountBadge(accMap, tx.accountId) },
          ]),
      { label: '时间', value: <span className="tabular-nums">{formatFullDate(tx.date, timeStr)}</span> },
      ...(tx.note ? [{ label: '备注', value: <span className="break-all">{tx.note}</span> }] : []),
      { label: '来源', value: SOURCE_LABELS[tx.source] || '手动记账' },
    ],
    relatedHeading: `「${tx.type === 'transfer' ? '账户转账' : cat?.name || '账单'}」的记录`,
    relatedCountLabel: `${siblings.length} 笔 · ${fmtCents(totalDisplayCents, displayCurrency, { masked: privacyMask })}`,
    relatedItems: siblings.map((item) => ({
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
    })),
  };
}
