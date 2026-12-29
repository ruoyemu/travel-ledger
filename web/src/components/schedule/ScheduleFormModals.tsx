import { ArrowLeft, Handshake, Repeat, Ticket, X } from 'lucide-react';
import type { AccountItem, LoanDirection, SubscriptionCycle } from '../../../../shared/types';
import { useModalBehavior } from '../../hooks/useModalBehavior';

export function PlanFormModal(props: {
  open: boolean;
  isEditing: boolean;
  returnToTicket: boolean;
  accounts: AccountItem[];
  title: string;
  setTitle: (v: string) => void;
  amount: string;
  setAmount: (v: string) => void;
  accountId: string;
  setAccountId: (v: string) => void;
  date: string;
  setDate: (v: string) => void;
  time: string;
  setTime: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  saving: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  useModalBehavior(props.open, props.onClose);
  if (!props.open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div onClick={props.onClose} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
      <div className="relative w-full sm:max-w-md max-h-[90dvh] overflow-y-auto glass-modal rounded-t-[25px] sm:rounded-[25px] p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6 space-y-4 view-enter">
        <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto -mt-1" />
        <div className="flex items-center justify-between">
          <h3 className="font-serif-display text-xl font-semibold text-main flex items-center gap-2">
            <Ticket className="w-5 h-5 text-accent" />
            {props.isEditing ? '编辑支出计划' : '新增支出计划'}
          </h3>
          <button
            type="button"
            onClick={props.onClose}
            title={props.returnToTicket ? '返回票根详情' : '关闭'}
            className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub cursor-pointer"
          >
            {props.returnToTicket ? <ArrowLeft className="w-4 h-4" /> : <X className="w-4 h-4" />}
          </button>
        </div>
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-sub mb-1">计划名称（如：演唱会抢票、春运车票、预售尾款）</label>
            <input
              type="text"
              value={props.title}
              onChange={(e) => props.setTitle(e.target.value)}
              placeholder="如：大麦抢演唱会内场票"
              className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-sub mb-1">预计金额</label>
              <input
                type="number"
                step="0.01"
                value={props.amount}
                onChange={(e) => props.setAmount(e.target.value)}
                placeholder="0.00"
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-sub mb-1">关联付款账户</label>
              <select
                value={props.accountId}
                onChange={(e) => props.setAccountId(e.target.value)}
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              >
                {props.accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-sub mb-1">目标日期</label>
              <input
                type="date"
                value={props.date}
                onChange={(e) => props.setDate(e.target.value)}
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-sub mb-1">提醒时间</label>
              <input
                type="time"
                value={props.time}
                onChange={(e) => props.setTime(e.target.value)}
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-sub mb-1">备注（平台/场次/注意事项）</label>
            <input
              type="text"
              value={props.note}
              onChange={(e) => props.setNote(e.target.value)}
              placeholder="如：提前5分钟进大麦App，免密支付已开"
              className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={props.saving}
          onClick={props.onSubmit}
          className="w-full py-3 rounded-2xl btn-accent text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {props.isEditing ? '保存修改' : '添加计划提醒'}
        </button>
      </div>
    </div>
  );
}

export function SubFormModal(props: {
  open: boolean;
  isEditing: boolean;
  returnToTicket: boolean;
  accounts: AccountItem[];
  name: string;
  setName: (v: string) => void;
  amount: string;
  setAmount: (v: string) => void;
  cycle: SubscriptionCycle;
  setCycle: (v: SubscriptionCycle) => void;
  date: string;
  setDate: (v: string) => void;
  accountId: string;
  setAccountId: (v: string) => void;
  saving: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  useModalBehavior(props.open, props.onClose);
  if (!props.open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div onClick={props.onClose} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
      <div className="relative w-full sm:max-w-md max-h-[90dvh] overflow-y-auto glass-modal rounded-t-[25px] sm:rounded-[25px] p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6 space-y-4 view-enter">
        <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto -mt-1" />
        <div className="flex items-center justify-between">
          <h3 className="font-serif-display text-xl font-semibold text-main flex items-center gap-2">
            <Repeat className="w-5 h-5 text-accent" />
            {props.isEditing ? '编辑周期订阅' : '添加周期订阅'}
          </h3>
          <button
            type="button"
            onClick={props.onClose}
            title={props.returnToTicket ? '返回票根详情' : '关闭'}
            className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub cursor-pointer"
          >
            {props.returnToTicket ? <ArrowLeft className="w-4 h-4" /> : <X className="w-4 h-4" />}
          </button>
        </div>
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-sub mb-1">订阅服务名称</label>
            <input
              type="text"
              value={props.name}
              onChange={(e) => props.setName(e.target.value)}
              placeholder="如：Apple iCloud+、Spotify、AI 会员"
              className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-sub mb-1">扣款金额</label>
              <input
                type="number"
                step="0.01"
                value={props.amount}
                onChange={(e) => props.setAmount(e.target.value)}
                placeholder="0.00"
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-sub mb-1">扣款周期</label>
              <select
                value={props.cycle}
                onChange={(e) => props.setCycle(e.target.value as SubscriptionCycle)}
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              >
                <option value="每月">每月</option>
                <option value="每季">每季</option>
                <option value="每年">每年</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-sub mb-1">下次扣款日期</label>
              <input
                type="date"
                value={props.date}
                onChange={(e) => props.setDate(e.target.value)}
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-sub mb-1">付款账户</label>
              <select
                value={props.accountId}
                onChange={(e) => props.setAccountId(e.target.value)}
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              >
                {props.accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={props.saving}
          onClick={props.onSubmit}
          className="w-full py-3 rounded-2xl btn-accent text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {props.isEditing ? '保存修改' : '保存周期订阅'}
        </button>
      </div>
    </div>
  );
}

export function LoanFormModal(props: {
  open: boolean;
  isEditing: boolean;
  returnToTicket: boolean;
  accounts: AccountItem[];
  direction: LoanDirection;
  setDirection: (v: LoanDirection) => void;
  person: string;
  setPerson: (v: string) => void;
  amount: string;
  setAmount: (v: string) => void;
  accountId: string;
  setAccountId: (v: string) => void;
  date: string;
  setDate: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  saving: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  useModalBehavior(props.open, props.onClose);
  if (!props.open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div onClick={props.onClose} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
      <div className="relative w-full sm:max-w-md max-h-[90dvh] overflow-y-auto glass-modal rounded-t-[25px] sm:rounded-[25px] p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6 space-y-4 view-enter">
        <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto -mt-1" />
        <div className="flex items-center justify-between">
          <h3 className="font-serif-display text-xl font-semibold text-main flex items-center gap-2">
            <Handshake className="w-5 h-5 text-accent" />
            {props.isEditing ? '编辑借贷记录' : '记录借款'}
          </h3>
          <button
            type="button"
            onClick={props.onClose}
            title={props.returnToTicket ? '返回票根详情' : '关闭'}
            className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub cursor-pointer"
          >
            {props.returnToTicket ? <ArrowLeft className="w-4 h-4" /> : <X className="w-4 h-4" />}
          </button>
        </div>
        <p className="text-[11px] text-dim">
          借贷会联动变动资金账户余额，但记作往来债权债务，不污染本月消费与收入报表。
        </p>
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-sub mb-1">借贷方向</label>
              <select
                value={props.direction}
                onChange={(e) => props.setDirection(e.target.value as LoanDirection)}
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              >
                <option value="lend">借出（别人欠我）</option>
                <option value="borrow">借入（我欠别人）</option>
              </select>
            </div>
            <div>
              <label className="block text-sub mb-1">往来对象</label>
              <input
                type="text"
                value={props.person}
                onChange={(e) => props.setPerson(e.target.value)}
                placeholder="如：林晓明、室友"
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-sub mb-1">金额</label>
              <input
                type="number"
                step="0.01"
                value={props.amount}
                onChange={(e) => props.setAmount(e.target.value)}
                placeholder="0.00"
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-sub mb-1">联动资金账户</label>
              <select
                value={props.accountId}
                onChange={(e) => props.setAccountId(e.target.value)}
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              >
                {props.accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-sub mb-1">发生日期</label>
              <input
                type="date"
                value={props.date}
                onChange={(e) => props.setDate(e.target.value)}
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-sub mb-1">备注说明</label>
              <input
                type="text"
                value={props.note}
                onChange={(e) => props.setNote(e.target.value)}
                placeholder="如：代垫演唱会门票"
                className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
              />
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={props.saving}
          onClick={props.onSubmit}
          className="w-full py-3 rounded-2xl btn-accent text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {props.isEditing ? '保存修改' : '保存借贷记录'}
        </button>
      </div>
    </div>
  );
}
