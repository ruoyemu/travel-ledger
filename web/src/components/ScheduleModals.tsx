import { useEffect, useRef, useState } from 'react';
import type { LoanDirection, SubscriptionCycle } from '../../../shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { todayIso } from '../utils/format';
import { createLocalId, isValidIsoDate } from '../utils/ledgerMath';
import { LoanFormModal, PlanFormModal, SubFormModal } from './schedule/ScheduleFormModals';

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

  const [pTitle, setPTitle] = useState('');
  const [pAmount, setPAmount] = useState('');
  const [pAccount, setPAccount] = useState('');
  const [pDate, setPDate] = useState(todayIso());
  const [pTime, setPTime] = useState('10:00');
  const [pNote, setPNote] = useState('');

  const [sName, setSName] = useState('');
  const [sAmount, setSAmount] = useState('');
  const [sCycle, setSCycle] = useState<SubscriptionCycle>('每月');
  const [sDate, setSDate] = useState(todayIso());
  const [sAccount, setSAccount] = useState('');

  const [lDirection, setLDirection] = useState<LoanDirection>('lend');
  const [lPerson, setLPerson] = useState('');
  const [lAmount, setLAmount] = useState('');
  const [lAccount, setLAccount] = useState('');
  const [lDate, setLDate] = useState(todayIso());
  const [lNote, setLNote] = useState('');

  const [saving, setSaving] = useState(false);
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;

  useEffect(() => {
    const first = accountsRef.current[0]?.id || '';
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
  }, [planModal]);

  useEffect(() => {
    const first = accountsRef.current[0]?.id || '';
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
  }, [subModal]);

  useEffect(() => {
    const first = accountsRef.current[0]?.id || '';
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
  }, [loanModal]);

  async function submitPlan() {
    const val = Number.parseFloat(pAmount);
    if (!pTitle.trim() || !Number.isFinite(val) || val <= 0) {
      showToast('请填写计划名称和有效金额', 'error');
      return;
    }
    if (!isValidIsoDate(pDate)) {
      showToast('请选择有效的目标日期', 'error');
      return;
    }
    setSaving(true);
    try {
      const acc = accounts.find((a) => a.id === pAccount);
      const payload = {
        title: pTitle.trim(),
        amountCents: Math.round(val * 100),
        currency: acc?.currency || planModal.editPlan?.currency || 'CNY',
        targetDate: pDate,
        remindTime: pTime || '10:00',
        accountId: pAccount || null,
        note: pNote.trim(),
      };
      if (isDemoMode) {
        if (planModal.editPlan) {
          const editingId = planModal.editPlan.id;
          setPlannedExpenses((prev) => prev.map((item) => (item.id === editingId ? { ...item, ...payload } : item)));
          showToast('已更新支出计划', 'success');
          closePlanModal();
          return;
        }
        setPlannedExpenses((prev) => [
          {
            id: createLocalId('plan'),
            ...payload,
            categoryId: 'other',
            done: false,
            notifiedAt: null,
            linkedTxId: null,
          },
          ...prev,
        ]);
        showToast('已添加预计支出提醒', 'success');
        closePlanModal();
        return;
      }
      if (planModal.editPlan) {
        await api.updatePlan(planModal.editPlan.id, payload);
        showToast('已更新支出计划', 'success');
      } else {
        await api.createPlan(payload);
        showToast('已添加预计支出提醒', 'success');
      }
      closePlanModal();
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存失败', 'error');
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
    if (!isValidIsoDate(sDate)) {
      showToast('请选择有效的下次扣款日期', 'error');
      return;
    }
    setSaving(true);
    try {
      const acc = accounts.find((a) => a.id === sAccount);
      const payload = {
        name: sName.trim(),
        amountCents: Math.round(val * 100),
        currency: acc?.currency || subModal.editSub?.currency || 'CNY',
        cycle: sCycle,
        nextDate: sDate,
        accountId: sAccount || null,
      };
      if (isDemoMode) {
        if (subModal.editSub) {
          const editingId = subModal.editSub.id;
          setSubscriptions((prev) => prev.map((item) => (item.id === editingId ? { ...item, ...payload } : item)));
          showToast('已更新周期订阅', 'success');
          closeSubModal();
          return;
        }
        setSubscriptions((prev) => [
          {
            id: createLocalId('sub'),
            ...payload,
            color: '#6366f1',
            active: true,
            lastNotifiedDate: null,
            paidCycleDate: null,
            linkedTxId: null,
          },
          ...prev,
        ]);
        showToast('已添加周期订阅', 'success');
        closeSubModal();
        return;
      }
      if (subModal.editSub) {
        await api.updateSubscription(subModal.editSub.id, payload);
        showToast('已更新周期订阅', 'success');
      } else {
        await api.createSubscription(payload);
        showToast('已添加周期订阅', 'success');
      }
      closeSubModal();
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存失败', 'error');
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
    if (!isValidIsoDate(lDate)) {
      showToast('请选择有效的发生日期', 'error');
      return;
    }
    setSaving(true);
    try {
      const acc = accounts.find((a) => a.id === lAccount);
      const cents = Math.round(val * 100);
      const payload = {
        person: lPerson.trim(),
        direction: lDirection,
        amountCents: cents,
        accountId: lAccount,
        date: lDate,
        note: lNote.trim(),
      };
      if (isDemoMode) {
        if (loanModal.editLoan) {
          const old = loanModal.editLoan;
          setLoans((prev) =>
            prev.map((item) =>
              item.id === old.id
                ? { ...item, ...payload, currency: acc?.currency || item.currency }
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
            id: createLocalId('loan'),
            ...payload,
            currency: acc?.currency || 'CNY',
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
      if (loanModal.editLoan) {
        await api.updateLoan(loanModal.editLoan.id, payload);
        showToast('已更新借贷记录', 'success');
      } else {
        await api.createLoan(payload);
        showToast('借贷已记录并联动账户余额（不计入收支报表）', 'success');
      }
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
      <PlanFormModal
        open={planModal.open}
        isEditing={Boolean(planModal.editPlan)}
        returnToTicket={Boolean(planModal.returnToTicket)}
        accounts={accounts}
        title={pTitle}
        setTitle={setPTitle}
        amount={pAmount}
        setAmount={setPAmount}
        accountId={pAccount}
        setAccountId={setPAccount}
        date={pDate}
        setDate={setPDate}
        time={pTime}
        setTime={setPTime}
        note={pNote}
        setNote={setPNote}
        saving={saving}
        onClose={closePlanModal}
        onSubmit={() => void submitPlan()}
      />

      <SubFormModal
        open={subModal.open}
        isEditing={Boolean(subModal.editSub)}
        returnToTicket={Boolean(subModal.returnToTicket)}
        accounts={accounts}
        name={sName}
        setName={setSName}
        amount={sAmount}
        setAmount={setSAmount}
        cycle={sCycle}
        setCycle={setSCycle}
        date={sDate}
        setDate={setSDate}
        accountId={sAccount}
        setAccountId={setSAccount}
        saving={saving}
        onClose={closeSubModal}
        onSubmit={() => void submitSub()}
      />

      <LoanFormModal
        open={loanModal.open}
        isEditing={Boolean(loanModal.editLoan)}
        returnToTicket={Boolean(loanModal.returnToTicket)}
        accounts={accounts}
        direction={lDirection}
        setDirection={setLDirection}
        person={lPerson}
        setPerson={setLPerson}
        amount={lAmount}
        setAmount={setLAmount}
        accountId={lAccount}
        setAccountId={setLAccount}
        date={lDate}
        setDate={setLDate}
        note={lNote}
        setNote={setLNote}
        saving={saving}
        onClose={closeLoanModal}
        onSubmit={() => void submitLoan()}
      />
    </>
  );
}
