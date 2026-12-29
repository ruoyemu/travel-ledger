import { CalendarPlus, Handshake, Repeat, Ticket } from 'lucide-react';
import type {
  AccountItem,
  CategoryItem,
  CurrencyCode,
  LoanItem,
  PlannedExpenseItem,
  SubscriptionItem,
  TransactionItem,
} from '../../../shared/types';
import type { TicketDetailTarget } from '../context/AppContext';
import { daysBetweenIso, fmtCents, subscriptionMonthlyCents } from '../utils/format';
import {
  buildTxDetailModel,
  downloadIcsFile,
  formatFullDate,
  formatRelativeDay,
  formatShortDate,
  HEALTH_COLORS,
  renderAccountBadge,
  splitCents,
  type TicketDetailViewModel,
} from './ticketDetailHelpers';

export { splitCents, type TicketDetailViewModel };

export function buildTicketDetailModel(params: {
  ticketDetail: TicketDetailTarget;
  today: string;
  catMap: Map<string, CategoryItem>;
  accMap: Map<string, AccountItem>;
  transactions: TransactionItem[];
  plannedExpenses: PlannedExpenseItem[];
  subscriptions: SubscriptionItem[];
  loans: LoanItem[];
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
  openPlanModal: (
    defaultDate?: string,
    editPlan?: PlannedExpenseItem | null,
    returnToTicket?: TicketDetailTarget | null
  ) => void;
  openSubModal: (
    defaultDate?: string,
    editSub?: SubscriptionItem | null,
    returnToTicket?: TicketDetailTarget | null
  ) => void;
  openLoanModal: (
    defaultDate?: string,
    editLoan?: LoanItem | null,
    returnToTicket?: TicketDetailTarget | null
  ) => void;
  showToast: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}): TicketDetailViewModel | null {
  const {
    ticketDetail,
    today,
    catMap,
    accMap,
    transactions,
    plannedExpenses,
    subscriptions,
    loans,
    displayCurrency,
    convertToDisplay,
    privacyMask,
    closeTicketDetail,
    openEntryModal,
    openPlanModal,
    openSubModal,
    openLoanModal,
    showToast,
  } = params;

  if (ticketDetail.kind === 'tx') {
    return buildTxDetailModel({
      id: ticketDetail.id,
      today,
      catMap,
      accMap,
      transactions,
      displayCurrency,
      convertToDisplay,
      privacyMask,
      closeTicketDetail,
      openEntryModal,
    });
  }

  if (ticketDetail.kind === 'plan') {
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
    const amountCents = convertToDisplay(plan.amountCents, plan.currency);
    const siblings = [...plannedExpenses].sort((a, b) => a.targetDate.localeCompare(b.targetDate));
    const totalBase = siblings.reduce((sum, item) => sum + convertToDisplay(item.amountCents, item.currency), 0);

    return {
      accentColor: HEALTH_COLORS.plan,
      passCode: 'PLAN-PASS',
      serialCode: `NO.${plan.targetDate.slice(5).replace('-', '')}`,
      badgeTag: '计划',
      rawDateIso: plan.targetDate,
      heroIcon: <Ticket className="w-8 h-8 text-white" />,
      heroTitle: plan.title,
      heroDateLine: formatShortDate(plan.targetDate, plan.remindTime),
      amountCents,
      currency: displayCurrency,
      amountPrefix: '',
      heroSubtitle: `支出计划 · ${countdownText}`,
      pillText: `计划 · ${acc?.name || '默认账户'}`,
      onEditAction: () => {
        closeTicketDetail();
        openPlanModal(plan.targetDate, plan, { kind: 'plan', id: plan.id });
      },
      rows: [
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
        { label: '付款账户', value: renderAccountBadge(accMap, plan.accountId) },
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
      ],
      relatedHeading: '「支出计划」的记录',
      relatedCountLabel: `${siblings.length} 项 · ${fmtCents(totalBase, displayCurrency, { masked: privacyMask })}`,
      relatedItems: siblings.map((item) => ({
        target: { kind: 'plan', id: item.id },
        dateLabel: formatRelativeDay(item.targetDate, today),
        subLabel: item.id === plan.id ? '这一笔' : item.done ? '已完成' : item.title.slice(0, 6),
        amountText: fmtCents(convertToDisplay(item.amountCents, item.currency), displayCurrency, { masked: privacyMask }),
        isCurrent: item.id === plan.id,
      })),
    };
  }

  if (ticketDetail.kind === 'sub') {
    const sub = subscriptions.find((s) => s.id === ticketDetail.id);
    if (!sub) return null;

    const acc = sub.accountId ? accMap.get(sub.accountId) : undefined;
    const daysLeft = daysBetweenIso(today, sub.nextDate);
    const dueLabel = daysLeft === 0 ? '今日扣款' : daysLeft > 0 ? `${daysLeft} 天后扣款` : `已过期 ${-daysLeft} 天`;
    const amountCents = convertToDisplay(sub.amountCents, sub.currency);
    const monthlyEquiv = convertToDisplay(subscriptionMonthlyCents(sub.amountCents, sub.cycle), sub.currency);
    const siblings = [...subscriptions].sort((a, b) => a.nextDate.localeCompare(b.nextDate));
    const monthlySum = siblings.reduce(
      (sum, s) => sum + convertToDisplay(subscriptionMonthlyCents(s.amountCents, s.cycle), s.currency),
      0
    );

    return {
      accentColor: sub.color || HEALTH_COLORS.sub,
      passCode: 'SUB-PASS',
      serialCode: `NO.${sub.nextDate.slice(5).replace('-', '')}`,
      badgeTag: '订阅',
      rawDateIso: sub.nextDate,
      heroIcon: <Repeat className="w-8 h-8 text-white" />,
      heroTitle: sub.name,
      heroDateLine: `${formatShortDate(sub.nextDate)} · ${sub.cycle}`,
      amountCents,
      currency: displayCurrency,
      amountPrefix: '',
      heroSubtitle: `周期订阅 · ${dueLabel}`,
      pillText: `${sub.cycle}订阅 · ${acc?.name || '默认账户'}`,
      onEditAction: () => {
        closeTicketDetail();
        openSubModal(sub.nextDate, sub, { kind: 'sub', id: sub.id });
      },
      rows: [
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
        { label: '扣款周期', value: `${sub.cycle}（折合月均 ${fmtCents(monthlyEquiv, displayCurrency, { masked: privacyMask })}）` },
        { label: '扣款账户', value: renderAccountBadge(accMap, sub.accountId) },
        { label: '下次扣款', value: <span className="tabular-nums">{formatFullDate(sub.nextDate)}</span> },
        {
          label: '日历提醒',
          value: (
            <button
              type="button"
              onClick={() => {
                downloadIcsFile(sub.id, sub.nextDate, sub.name, fmtCents(sub.amountCents, sub.currency), `${sub.cycle}自动续费提醒`);
                showToast('已导出 .ics 日历提醒文件', 'success');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--hover-bg)] border border-hairline text-xs font-semibold text-main cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-accent" />
              导出 .ics
            </button>
          ),
        },
      ],
      relatedHeading: '「周期订阅」的记录',
      relatedCountLabel: `${siblings.length} 项 · 月均 ${fmtCents(monthlySum, displayCurrency, { masked: privacyMask })}`,
      relatedItems: siblings.map((item) => ({
        target: { kind: 'sub', id: item.id },
        dateLabel: formatRelativeDay(item.nextDate, today),
        subLabel: item.id === sub.id ? '这一笔' : item.name.slice(0, 6),
        amountText: fmtCents(convertToDisplay(item.amountCents, item.currency), displayCurrency, { masked: privacyMask }),
        isCurrent: item.id === sub.id,
      })),
    };
  }

  const loan = loans.find((l) => l.id === ticketDetail.id);
  if (!loan) return null;

  const acc = accMap.get(loan.accountId);
  const isLend = loan.direction === 'lend';
  const amountCents = convertToDisplay(loan.amountCents, loan.currency);
  const samePersonLoans = loans.filter((l) => l.person === loan.person);
  const siblings = (samePersonLoans.length > 1 ? samePersonLoans : loans).slice().sort((a, b) => a.date.localeCompare(b.date));
  const totalLoanCents = siblings.reduce((sum, item) => sum + convertToDisplay(item.amountCents, item.currency), 0);

  return {
    accentColor: isLend ? HEALTH_COLORS.lend : HEALTH_COLORS.borrow,
    passCode: isLend ? 'LEND-PASS' : 'BORROW-PASS',
    serialCode: `NO.${loan.date.slice(5).replace('-', '')}`,
    badgeTag: isLend ? '借出' : '借入',
    rawDateIso: loan.date,
    heroIcon: <Handshake className="w-8 h-8 text-white" />,
    heroTitle: loan.person,
    heroDateLine: formatShortDate(loan.date),
    amountCents,
    currency: displayCurrency,
    amountPrefix: '',
    heroSubtitle: `${isLend ? '借出给对方' : '向对方借入'} · ${loan.settled ? '已结清' : '未结清'}`,
    pillText: `${isLend ? '借出' : '借入'} · ${acc?.name || '账户'}`,
    onEditAction: () => {
      closeTicketDetail();
      openLoanModal(loan.date, loan, { kind: 'loan', id: loan.id });
    },
    rows: [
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
      { label: '关联账户', value: renderAccountBadge(accMap, loan.accountId) },
      { label: '发生时间', value: <span className="tabular-nums">{formatFullDate(loan.date)}</span> },
      {
        label: '结清状态',
        value: <span className={loan.settled ? 'text-income font-semibold' : 'text-expense font-semibold'}>{loan.settled ? '已结清' : '未结清'}</span>,
      },
      ...(loan.note ? [{ label: '备注', value: <span className="break-all">{loan.note}</span> }] : []),
    ],
    relatedHeading: samePersonLoans.length > 1 ? `「${loan.person}」的记录` : '「借贷往来」的记录',
    relatedCountLabel: `${siblings.length} 笔 · ${fmtCents(totalLoanCents, displayCurrency, { masked: privacyMask })}`,
    relatedItems: siblings.map((item) => ({
      target: { kind: 'loan', id: item.id },
      dateLabel: formatRelativeDay(item.date, today),
      subLabel: item.id === loan.id ? '这一笔' : `${item.person} · ${item.direction === 'lend' ? '借出' : '借入'}`,
      amountText: fmtCents(convertToDisplay(item.amountCents, item.currency), displayCurrency, { masked: privacyMask }),
      isCurrent: item.id === loan.id,
    })),
  };
}
