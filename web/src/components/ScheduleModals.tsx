import { useEffect, useState } from 'react';
import { ArrowLeft, Handshake, Repeat, Ticket, X } from 'lucide-react';
import type { LoanDirection, SubscriptionCycle } from '../../../shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { todayIso } from '../utils/format';

export function ScheduleModals() {
  const {
    isDemoMode,
    accounts,
    setAccounts,
    setPlannedExpenses,
    setSubscriptions,
    setLoans,
    planModal,
    closePlanModal,
    subModal,
    closeSubModal,
    loanModal,
    closeLoanModal,
    refreshAll,
    showToast,
  } = useApp();

  // Plan state
  const [pTitle, setPTitle] = useState('');
  const [pAmount, setPAmount] = useState('');
  const [pAccount, setPAccount] = useState('');
  const [pDate, setPDate] = useState(todayIso());
  const [pTime, setPTime] = useState('10:00');
  const [pNote, setPNote] = useState('');

  // Sub state
  const [sName, setSName] = useState('');
  const [sAmount, setSAmount] = useState('');
  const [sCycle, setSCycle] = useState<SubscriptionCycle>('每月');
  const [sDate, setSDate] = useState(todayIso());
  const [sAccount, setSAccount] = useState('');

  // Loan state
  const [lDirection, setLDirection] = useState<LoanDirection>('lend');
  const [lPerson, setLPerson] = useState('');
  const [lAmount, setLAmount] = useState('');
  const [lAccount, setLAccount] = useState('');
  const [lDate, setLDate] = useState(todayIso());
  const [lNote, setLNote] = useState('');

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const first = accounts[0]?.id || '';
    if (planModal.open) {
      if (planModal.editPlan) {
        const p = planModal.editPlan;
        setPTitle(p.title);
        setPAmount((p.amountCents / 100).toFixed(2));
        setPAccount(p.accountId || first);
        setPDate(p.targetDate);
        setPTime(p.remindTime || '10:00');
        setPNote(p.note || '');
      } else {
        setPTitle('');
        setPAmount('');
        setPAccount(first);
        setPDate(planModal.defaultDate || todayIso());
        setPTime('10:00');
        setPNote('');
      }
    }
  }, [planModal, accounts]);

  useEffect(() => {
    const first = accounts[0]?.id || '';
    if (subModal.open) {
      if (subModal.editSub) {
        const s = subModal.editSub;
        setSName(s.name);
        setSAmount((s.amountCents / 100).toFixed(2));
        setSCycle(s.cycle);
        setSDate(s.nextDate);
        setSAccount(s.accountId || first);
      } else {
        setSName('');
        setSAmount('');
        setSCycle('每月');
        setSDate(subModal.defaultDate || todayIso());
        setSAccount(first);
      }
    }
  }, [subModal, accounts]);

  useEffect(() => {
    const first = accounts[0]?.id || '';
    if (loanModal.open) {
      if (loanModal.editLoan) {
        const l = loanModal.editLoan;
        setLDirection(l.direction);
        setLPerson(l.person);
        setLAmount((l.amountCents / 100).toFixed(2));
        setLAccount(l.accountId || first);
        setLDate(l.date);
        setLNote(l.note || '');
      } else {
        setLDirection('lend');
        setLPerson('');
        setLAmount('');
        setLAccount(first);
        setLDate(loanModal.defaultDate || todayIso());
        setLNote('');
      }
    }
  }, [loanModal, accounts]);

  async function submitPlan() {
    const val = Number.parseFloat(pAmount);
    if (!pTitle.trim() || !Number.isFinite(val) || val <= 0) {
      showToast('请填写计划名称和有效金额', 'error');
      return;
    }
    setSaving(true);
    try {
      const acc = accounts.find((a) => a.id === pAccount);
      if (isDemoMode) {
        if (planModal.editPlan) {
          const editingId = planModal.editPlan.id;
          setPlannedExpenses((prev) =>
            prev.map((item) =>
              item.id === editingId
                ? {
                    ...item,
                    title: pTitle.trim(),
                    amountCents: Math.round(val * 100),
                    currency: acc?.currency || item.currency,
                    targetDate: pDate,
                    remindTime: pTime,
                    accountId: pAccount || null,
                    note: pNote.trim(),
                  }
                : item
            )
          );
          showToast('已更新支出计划', 'success');
          closePlanModal();
          return;
        }
        setPlannedExpenses((prev) => [
          {
            id: `demo_p_${Date.now()}`,
            title: pTitle.trim(),
            amountCents: Math.round(val * 100),
            currency: acc?.currency || 'CNY',
            targetDate: pDate,
            remindTime: pTime,
            accountId: pAccount || null,
            categoryId: 'other',
            note: pNote.trim(),
            done: false,
            notifiedAt: null,
          },
          ...prev,
        ]);
        showToast('已添加预计支出提醒', 'success');
        closePlanModal();
        return;
      }
      await api.createPlan({
        title: pTitle.trim(),
        amountCents: Math.round(val * 100),
        currency: acc?.currency || 'CNY',
        targetDate: pDate,
        remindTime: pTime,
        accountId: pAccount || null,
        note: pNote.trim(),
      });
      showToast('已添加预计支出提醒', 'success');
      closePlanModal();
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '添加失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function submitSub() {
    const val = Number.parseFloat(sAmount);
    if (!sName.trim() || !Number.isFinite(val) || val <= 0) {
      showToast('请填写订阅名称和有效金额', 'error');
      return;
    }
    setSaving(true);
    try {
      const acc = accounts.find((a) => a.id === sAccount);
      if (isDemoMode) {
        if (subModal.editSub) {
          const editingId = subModal.editSub.id;
          setSubscriptions((prev) =>
            prev.map((item) =>
              item.id === editingId
                ? {
                    ...item,
                    name: sName.trim(),
                    amountCents: Math.round(val * 100),
                    currency: acc?.currency || item.currency,
                    cycle: sCycle,
                    nextDate: sDate,
                    accountId: sAccount || null,
                  }
                : item
            )
          );
          showToast('已更新周期订阅', 'success');
          closeSubModal();
          return;
        }
        setSubscriptions((prev) => [
          {
            id: `demo_s_${Date.now()}`,
            name: sName.trim(),
            amountCents: Math.round(val * 100),
            currency: acc?.currency || 'CNY',
            cycle: sCycle,
            nextDate: sDate,
            accountId: sAccount || null,
            color: '#6366f1',
            active: true,
            lastNotifiedDate: null,
          },
          ...prev,
        ]);
        showToast('已添加周期订阅', 'success');
        closeSubModal();
        return;
      }
      await api.createSubscription({
        name: sName.trim(),
        amountCents: Math.round(val * 100),
        currency: acc?.currency || 'CNY',
        cycle: sCycle,
        nextDate: sDate,
        accountId: sAccount || null,
      });
      showToast('已添加周期订阅', 'success');
      closeSubModal();
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '添加失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function submitLoan() {
    const val = Number.parseFloat(lAmount);
    if (!lPerson.trim() || !Number.isFinite(val) || val <= 0 || !lAccount) {
      showToast('请完整填写对象、金额与关联账户', 'error');
      return;
    }
    setSaving(true);
    try {
      if (isDemoMode) {
        const acc = accounts.find((a) => a.id === lAccount);
        const cents = Math.round(val * 100);
        if (loanModal.editLoan) {
          const old = loanModal.editLoan;
          setLoans((prev) =>
            prev.map((item) =>
              item.id === old.id
                ? {
                    ...item,
                    person: lPerson.trim(),
                    direction: lDirection,
                    amountCents: cents,
                    currency: acc?.currency || item.currency,
                    accountId: lAccount,
                    date: lDate,
                    note: lNote.trim(),
                  }
                : item
            )
          );
          if (!old.settled) {
            const oldEffect = old.direction === 'lend' ? -old.amountCents : old.amountCents;
            const newEffect = lDirection === 'lend' ? -cents : cents;
            setAccounts((prev) =>
              prev.map((a) => {
                let delta = 0;
                if (a.id === old.accountId) delta -= oldEffect;
                if (a.id === lAccount) delta += newEffect;
                return delta !== 0 ? { ...a, balanceCents: a.balanceCents + delta } : a;
              })
            );
          }
          showToast('已更新借贷记录', 'success');
          closeLoanModal();
          return;
        }
        setLoans((prev) => [
          {
            id: `demo_l_${Date.now()}`,
            person: lPerson.trim(),
            direction: lDirection,
            amountCents: cents,
            currency: acc?.currency || 'CNY',
            accountId: lAccount,
            date: lDate,
            note: lNote.trim(),
            settled: false,
            settledAt: null,
          },
          ...prev,
        ]);
        const delta = lDirection === 'lend' ? -cents : cents;
        setAccounts((prev) => prev.map((a) => (a.id === lAccount ? { ...a, balanceCents: a.balanceCents + delta } : a)));
        showToast('借贷已记录并联动账户余额', 'success');
        closeLoanModal();
        return;
      }
      await api.createLoan({
        person: lPerson.trim(),
        direction: lDirection,
        amountCents: Math.round(val * 100),
        accountId: lAccount,
        date: lDate,
        note: lNote.trim(),
      });
      showToast('借贷已记录并联动账户余额（不计入收支报表）', 'success');
      closeLoanModal();
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {planModal.open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div onClick={closePlanModal} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
          <div className="relative w-full sm:max-w-md glass-modal rounded-t-[25px] sm:rounded-[25px] p-5 sm:p-6 space-y-4 view-enter">
            <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto -mt-1" />
            <div className="flex items-center justify-between">
              <h3 className="font-serif-display text-xl font-semibold text-main flex items-center gap-2">
                <Ticket className="w-5 h-5 text-accent" />
                {planModal.editPlan ? '编辑支出计划' : '新增支出计划'}
              </h3>
              <button
                onClick={closePlanModal}
                title={planModal.returnToTicket ? '返回票根详情' : '关闭'}
                className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub cursor-pointer"
              >
                {planModal.returnToTicket ? <ArrowLeft className="w-4 h-4" /> : <X className="w-4 h-4" />}
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-sub mb-1">计划名称（如：演唱会抢票、春运车票、预售尾款）</label>
                <input
                  type="text"
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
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
                    value={pAmount}
                    onChange={(e) => setPAmount(e.target.value)}
                    placeholder="0.00"
                    className="input-surface w-full px-3 py-2.5 rounded-xl text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-sub mb-1">关联付款账户</label>
                  <select value={pAccount} onChange={(e) => setPAccount(e.target.value)} className="input-surface w-full px-3 py-2.5 rounded-xl text-sm">
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-sub mb-1">目标日期</label>
                  <input type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} className="input-surface w-full px-3 py-2.5 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-sub mb-1">提醒时间</label>
                  <input type="time" value={pTime} onChange={(e) => setPTime(e.target.value)} className="input-surface w-full px-3 py-2.5 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-sub mb-1">备注（平台/场次/注意事项）</label>
                <input
                  type="text"
                  value={pNote}
                  onChange={(e) => setPNote(e.target.value)}
                  placeholder="如：提前5分钟进大麦App，免密支付已开"
                  className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
                />
              </div>
            </div>
            <button disabled={saving} onClick={() => void submitPlan()} className="w-full py-3 rounded-2xl btn-accent text-sm font-semibold">
              {planModal.editPlan ? '保存修改' : '添加计划提醒'}
            </button>
          </div>
        </div>
      )}

      {subModal.open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div onClick={closeSubModal} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
          <div className="relative w-full sm:max-w-md glass-modal rounded-t-[25px] sm:rounded-[25px] p-5 sm:p-6 space-y-4 view-enter">
            <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto -mt-1" />
            <div className="flex items-center justify-between">
              <h3 className="font-serif-display text-xl font-semibold text-main flex items-center gap-2">
                <Repeat className="w-5 h-5 text-accent" />
                {subModal.editSub ? '编辑周期订阅' : '添加周期订阅'}
              </h3>
              <button
                onClick={closeSubModal}
                title={subModal.returnToTicket ? '返回票根详情' : '关闭'}
                className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub cursor-pointer"
              >
                {subModal.returnToTicket ? <ArrowLeft className="w-4 h-4" /> : <X className="w-4 h-4" />}
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-sub mb-1">订阅服务名称</label>
                <input
                  type="text"
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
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
                    value={sAmount}
                    onChange={(e) => setSAmount(e.target.value)}
                    placeholder="0.00"
                    className="input-surface w-full px-3 py-2.5 rounded-xl text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-sub mb-1">扣款周期</label>
                  <select value={sCycle} onChange={(e) => setSCycle(e.target.value as SubscriptionCycle)} className="input-surface w-full px-3 py-2.5 rounded-xl text-sm">
                    <option value="每月">每月</option>
                    <option value="每季">每季</option>
                    <option value="每年">每年</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-sub mb-1">下次扣款日期</label>
                  <input type="date" value={sDate} onChange={(e) => setSDate(e.target.value)} className="input-surface w-full px-3 py-2.5 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-sub mb-1">付款账户</label>
                  <select value={sAccount} onChange={(e) => setSAccount(e.target.value)} className="input-surface w-full px-3 py-2.5 rounded-xl text-sm">
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <button disabled={saving} onClick={() => void submitSub()} className="w-full py-3 rounded-2xl btn-accent text-sm font-semibold">
              {subModal.editSub ? '保存修改' : '保存周期订阅'}
            </button>
          </div>
        </div>
      )}

      {loanModal.open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div onClick={closeLoanModal} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
          <div className="relative w-full sm:max-w-md glass-modal rounded-t-[25px] sm:rounded-[25px] p-5 sm:p-6 space-y-4 view-enter">
            <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto -mt-1" />
            <div className="flex items-center justify-between">
              <h3 className="font-serif-display text-xl font-semibold text-main flex items-center gap-2">
                <Handshake className="w-5 h-5 text-accent" />
                {loanModal.editLoan ? '编辑借贷记录' : '记录借款'}
              </h3>
              <button
                onClick={closeLoanModal}
                title={loanModal.returnToTicket ? '返回票根详情' : '关闭'}
                className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub cursor-pointer"
              >
                {loanModal.returnToTicket ? <ArrowLeft className="w-4 h-4" /> : <X className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-dim">
              借贷会联动变动资金账户余额，但记作往来债权债务，不污染本月消费与收入报表。
            </p>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-sub mb-1">借贷方向</label>
                  <select value={lDirection} onChange={(e) => setLDirection(e.target.value as LoanDirection)} className="input-surface w-full px-3 py-2.5 rounded-xl text-sm">
                    <option value="lend">借出（别人欠我）</option>
                    <option value="borrow">借入（我欠别人）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sub mb-1">往来对象</label>
                  <input
                    type="text"
                    value={lPerson}
                    onChange={(e) => setLPerson(e.target.value)}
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
                    value={lAmount}
                    onChange={(e) => setLAmount(e.target.value)}
                    placeholder="0.00"
                    className="input-surface w-full px-3 py-2.5 rounded-xl text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-sub mb-1">联动资金账户</label>
                  <select value={lAccount} onChange={(e) => setLAccount(e.target.value)} className="input-surface w-full px-3 py-2.5 rounded-xl text-sm">
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-sub mb-1">发生日期</label>
                  <input type="date" value={lDate} onChange={(e) => setLDate(e.target.value)} className="input-surface w-full px-3 py-2.5 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-sub mb-1">备注说明</label>
                  <input
                    type="text"
                    value={lNote}
                    onChange={(e) => setLNote(e.target.value)}
                    placeholder="如：代垫演唱会门票"
                    className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
                  />
                </div>
              </div>
            </div>
            <button disabled={saving} onClick={() => void submitLoan()} className="w-full py-3 rounded-2xl btn-accent text-sm font-semibold">
              {loanModal.editLoan ? '保存修改' : '保存借贷记录'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
