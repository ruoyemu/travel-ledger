import { useEffect, useState } from 'react';
import { Landmark, Scale, X } from 'lucide-react';
import { CURRENCY_LIST, type AccountType, type CurrencyCode } from '../../../shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { createLocalId } from '../utils/ledgerMath';

export function AccountModals() {
  const {
    isDemoMode,
    setAccounts,
    addAccountOpen,
    setAddAccountOpen,
    calibrateAccountTarget,
    setCalibrateAccountTarget,
    refreshAll,
    showToast,
  } = useApp();

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('银行卡');
  const [currency, setCurrency] = useState<CurrencyCode>('CNY');
  const [balance, setBalance] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [calTarget, setCalTarget] = useState('');

  useModalBehavior(addAccountOpen, () => setAddAccountOpen(false));
  useModalBehavior(Boolean(calibrateAccountTarget), () => setCalibrateAccountTarget(null));

  useEffect(() => {
    if (calibrateAccountTarget) {
      setCalTarget((calibrateAccountTarget.balanceCents / 100).toFixed(2));
    }
  }, [calibrateAccountTarget]);

  async function handleCreate() {
    if (!name.trim()) {
      showToast('请输入账户名称', 'error');
      return;
    }
    const val = Number.parseFloat(balance || '0');
    if (!Number.isFinite(val) || val < 0) {
      showToast('初始余额不能为负数', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (isDemoMode) {
        const cents = Math.round(val * 100);
        setAccounts((prev) => [
          ...prev,
          {
            id: createLocalId('acc'),
            name: name.trim(),
            type,
            currency,
            balanceCents: cents,
            initialBalanceCents: cents,
            color: '#6366f1',
            icon: 'wallet',
            hidden: false,
            updatedAt: new Date().toISOString(),
          },
        ]);
        showToast(`已创建资金账户「${name.trim()}」`, 'success');
        setName('');
        setBalance('');
        setAddAccountOpen(false);
        return;
      }
      await api.createAccount({
        name: name.trim(),
        type,
        currency,
        balanceCents: Math.round(val * 100),
      });
      showToast(`已创建资金账户「${name.trim()}」`, 'success');
      setName('');
      setBalance('');
      setAddAccountOpen(false);
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '创建失败', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCalibrate() {
    if (!calibrateAccountTarget) return;
    const val = Number.parseFloat(calTarget);
    if (!Number.isFinite(val)) {
      showToast('请输入有效目标余额', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (isDemoMode) {
        const target = Math.round(val * 100);
        setAccounts((prev) => prev.map((a) => (a.id === calibrateAccountTarget.id ? { ...a, balanceCents: target } : a)));
        showToast(`已校准「${calibrateAccountTarget.name}」余额`, 'success');
        setCalibrateAccountTarget(null);
        return;
      }
      await api.calibrateAccount(calibrateAccountTarget.id, Math.round(val * 100));
      showToast(`已校准「${calibrateAccountTarget.name}」余额（不影响收支统计）`, 'success');
      setCalibrateAccountTarget(null);
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '校准失败', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {addAccountOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div onClick={() => setAddAccountOpen(false)} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
          <div className="relative w-full sm:max-w-md max-h-[90dvh] overflow-y-auto glass-modal rounded-t-[25px] sm:rounded-[25px] p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6 space-y-4 view-enter">
            <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto -mt-1" />
            <div className="flex items-center justify-between">
              <h3 className="font-serif-display text-xl font-semibold text-main flex items-center gap-2">
                <Landmark className="w-5 h-5 text-accent" />
                新增资金账户
              </h3>
              <button onClick={() => setAddAccountOpen(false)} className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-sub mb-1">账户名称</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="如：招商银行储蓄卡、Wise 美元账户、现金"
                  className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-sub mb-1">账户类型</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as AccountType)}
                    className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
                  >
                    <option value="银行卡">银行卡</option>
                    <option value="电子钱包">电子钱包</option>
                    <option value="现金">现金</option>
                    <option value="外币账户">外币账户</option>
                    <option value="数字资产">数字资产</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sub mb-1">币种</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="input-surface w-full px-3 py-2.5 rounded-xl text-sm"
                  >
                    {CURRENCY_LIST.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} {c.name} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sub mb-1">期初余额（原币种）</label>
                <input
                  type="number"
                  step="0.01"
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                  placeholder="0.00"
                  className="input-surface w-full px-3 py-2.5 rounded-xl text-sm font-mono"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCreate()}
              className="w-full py-3 rounded-2xl btn-accent text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? '创建中...' : '创建账户'}
            </button>
          </div>
        </div>
      )}

      {calibrateAccountTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div onClick={() => setCalibrateAccountTarget(null)} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
          <div className="relative w-full sm:max-w-md max-h-[90dvh] overflow-y-auto glass-modal rounded-t-[25px] sm:rounded-[25px] p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6 space-y-4 view-enter">
            <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto -mt-1" />
            <div className="flex items-center justify-between">
              <h3 className="font-serif-display text-xl font-semibold text-main flex items-center gap-2">
                <Scale className="w-5 h-5 text-accent" />
                手动校准账户余额
              </h3>
              <button onClick={() => setCalibrateAccountTarget(null)} className="w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-dim leading-relaxed">
              直接将「<strong className="text-main">{calibrateAccountTarget.name}</strong>」的实际余额更新为最新核对数值，不会生成虚高支出或收入记录。
            </p>
            <div>
              <label className="block text-xs text-sub mb-1">最新实际余额 ({calibrateAccountTarget.currency})</label>
              <input
                type="number"
                step="0.01"
                value={calTarget}
                onChange={(e) => setCalTarget(e.target.value)}
                className="input-surface w-full px-3 py-2.5 rounded-xl text-lg font-mono font-bold"
              />
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCalibrate()}
              className="w-full py-3 rounded-2xl btn-accent text-sm font-semibold disabled:opacity-60"
            >
              确认校准余额
            </button>
          </div>
        </div>
      )}
    </>
  );
}
