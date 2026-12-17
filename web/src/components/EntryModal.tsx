import { useEffect, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCheck,
  ListChecks,
  Loader2,
  MessageSquareText,
  Plus,
  ScanLine,
  Sparkles,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react';
import { CURRENCY_SYMBOLS, type TransactionType } from '../../../shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { fmtCents, todayIso } from '../utils/format';
import { DynamicIcon } from '../utils/icons';

interface VisionCandidate {
  tempId: string;
  type: TransactionType;
  date: string;
  amountCents: number;
  accountId: string;
  categoryId: string;
  note: string;
  isDuplicate: boolean;
  selected: boolean;
}

function offsetDateIso(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function EntryModal() {
  const {
    isDemoMode,
    entryModal,
    closeEntryModal,
    accounts,
    setAccounts,
    categories,
    setTransactions,
    fxRates,
    refreshAll,
    showToast,
  } = useApp();
  const [tab, setTab] = useState<'manual' | 'vision' | 'chat'>('manual');

  const [mType, setMType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [toAmount, setToAmount] = useState('');
  const [categoryId, setCategoryId] = useState('food');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [isRefund, setIsRefund] = useState(false);
  const [saving, setSaving] = useState(false);

  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [visionItems, setVisionItems] = useState<VisionCandidate[]>([]);

  const [chatText, setChatText] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatItems, setChatItems] = useState<
    Array<{ tempId: string; type: TransactionType; date: string; amountCents: number; accountId: string; categoryId: string; note: string }>
  >([]);

  useEffect(() => {
    if (!entryModal.open) return;
    setTab(entryModal.tab || 'manual');
    const firstAcc = accounts[0]?.id || '';
    const secondAcc = accounts[1]?.id || firstAcc;

    if (entryModal.editTx) {
      const tx = entryModal.editTx;
      setMType(tx.type);
      setAmount((Math.abs(tx.amountCents) / 100).toFixed(2));
      setToAmount(tx.toAmountCents ? (tx.toAmountCents / 100).toFixed(2) : '');
      setCategoryId(tx.categoryId || (tx.type === 'income' ? 'salary' : 'other'));
      setAccountId(tx.accountId);
      setToAccountId(tx.toAccountId || secondAcc);
      setDate(tx.date);
      setNote(tx.note);
      setIsRefund(tx.isRefund);
    } else if (entryModal.prefillTx) {
      const pf = entryModal.prefillTx;
      const initType = pf.type || entryModal.initialType || 'expense';
      setMType(initType);
      setAmount(pf.amountCents ? (Math.abs(pf.amountCents) / 100).toFixed(2) : '');
      setToAmount(pf.toAmountCents ? (pf.toAmountCents / 100).toFixed(2) : '');
      const firstCat = categories.find((c) => c.type === (initType === 'income' ? 'income' : 'expense'))?.id || 'other';
      setCategoryId(pf.categoryId || firstCat);
      setAccountId(pf.accountId || firstAcc);
      setToAccountId(pf.toAccountId || secondAcc);
      setDate(todayIso());
      setNote(pf.note || '');
      setIsRefund(Boolean(pf.isRefund));
    } else {
      const initType = entryModal.initialType || 'expense';
      setMType(initType);
      setAmount('');
      setToAmount('');
      const firstCat = categories.find((c) => c.type === (initType === 'income' ? 'income' : 'expense'))?.id || 'other';
      setCategoryId(firstCat);
      setAccountId(firstAcc);
      setToAccountId(secondAcc);
      setDate(todayIso());
      setNote('');
      setIsRefund(false);
    }
    setPreviewImg(null);
    setVisionItems([]);
    setChatItems([]);
  }, [entryModal, accounts, categories]);

  if (!entryModal.open) return null;

  const activeAccount = accounts.find((a) => a.id === accountId) || accounts[0];
  const targetAccount = accounts.find((a) => a.id === toAccountId);
  const isCrossCurrencyTransfer = mType === 'transfer' && activeAccount && targetAccount && activeAccount.currency !== targetAccount.currency;
  const visibleCats = categories.filter((c) => c.type === (mType === 'income' ? 'income' : 'expense'));
  const selectedCategory = visibleCats.find((c) => c.id === categoryId) || visibleCats[0];
  const receiptHeaderColor =
    mType === 'transfer'
      ? '#4f46e5'
      : selectedCategory?.color || (mType === 'income' ? '#3e8066' : '#8b5e3c');

  const todayStr = offsetDateIso(0);
  const yesterdayStr = offsetDateIso(-1);
  const beforeYesterdayStr = offsetDateIso(-2);

  async function handleManualSubmit(keepOpen = false) {
    const val = Number.parseFloat(amount);
    if (!Number.isFinite(val) || val <= 0) {
      showToast('请输入大于 0 的金额', 'error');
      return;
    }
    if (!accountId) {
      showToast('请先选择资金账户', 'error');
      return;
    }
    if (mType === 'transfer' && (!toAccountId || toAccountId === accountId)) {
      showToast('转入账户不能与转出账户相同', 'error');
      return;
    }

    setSaving(true);
    try {
      if (isDemoMode) {
        const acc = accounts.find((a) => a.id === accountId) || accounts[0];
        const toAcc = mType === 'transfer' ? accounts.find((a) => a.id === toAccountId) : undefined;
        const absCents = Math.round(val * 100);
        const signedCents = mType === 'expense' && isRefund ? -absCents : absCents;
        const rate = fxRates.rates[acc.currency] || 1;
        const baseCents = Math.round(signedCents * rate);
        const targetCents =
          mType === 'transfer'
            ? isCrossCurrencyTransfer && Number.parseFloat(toAmount) > 0
              ? Math.round(Number.parseFloat(toAmount) * 100)
              : Math.round(baseCents / (fxRates.rates[toAcc?.currency || 'CNY'] || 1))
            : null;

        const newTx = {
          id: entryModal.editTx?.id || `demo_${Date.now()}`,
          type: mType,
          categoryId: mType === 'transfer' ? 'transfer' : categoryId,
          accountId,
          toAccountId: mType === 'transfer' ? toAccountId : null,
          currency: acc.currency,
          amountCents: signedCents,
          fxRateToBase: rate,
          baseAmountCents: baseCents,
          toCurrency: toAcc?.currency || null,
          toAmountCents: targetCents,
          isRefund: mType === 'expense' ? isRefund : false,
          date,
          note: note.trim(),
          source: 'manual' as const,
          flagged: null,
          deletedAt: null,
          createdAt: new Date().toISOString(),
        };

        if (entryModal.editTx) {
          const old = entryModal.editTx;
          setTransactions((prev) => prev.map((t) => (t.id === old.id ? newTx : t)));
          showToast('已修改账单', 'success');
        } else {
          setTransactions((prev) => [newTx, ...prev]);
          setAccounts((prev) =>
            prev.map((a) => {
              let delta = 0;
              if (mType === 'expense' && a.id === accountId) delta -= signedCents;
              if (mType === 'income' && a.id === accountId) delta += signedCents;
              if (mType === 'transfer') {
                if (a.id === accountId) delta -= absCents;
                if (a.id === toAccountId && targetCents) delta += targetCents;
              }
              return delta !== 0 ? { ...a, balanceCents: a.balanceCents + delta } : a;
            })
          );
          showToast('已保存这笔账单', 'success');
        }
        if (keepOpen && !entryModal.editTx) {
          setAmount('');
          setToAmount('');
          setNote('');
        } else {
          closeEntryModal();
        }
        return;
      }

      const payload: Record<string, unknown> = {
        type: mType,
        accountId,
        toAccountId: mType === 'transfer' ? toAccountId : null,
        categoryId: mType === 'transfer' ? 'transfer' : categoryId,
        amountCents: Math.round(val * 100),
        toAmountCents: isCrossCurrencyTransfer && Number.parseFloat(toAmount) > 0 ? Math.round(Number.parseFloat(toAmount) * 100) : null,
        isRefund: mType === 'expense' ? isRefund : false,
        date,
        note,
        source: 'manual',
      };

      if (entryModal.editTx) {
        await api.updateTransaction(entryModal.editTx.id, payload);
        showToast('账单已更新并同步账户余额', 'success');
      } else {
        await api.createTransaction(payload);
        showToast(isRefund ? '退款冲抵已入账' : '账单已保存', 'success');
      }
      await refreshAll();
      if (keepOpen && !entryModal.editTx) {
        setAmount('');
        setToAmount('');
        setNote('');
      } else {
        closeEntryModal();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function runVisionUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showToast('图片请小于 8MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setPreviewImg(dataUrl);
      setScanning(true);
      try {
        if (isDemoMode) {
          await new Promise((r) => setTimeout(r, 900));
          const accId = accounts[0]?.id || 'wechat';
          setVisionItems([
            { tempId: 'dv1', type: 'expense', date: todayIso(), amountCents: 3800, accountId: accId, categoryId: 'food', note: '星巴克太妃榛果拿铁（示例识别）', isDuplicate: true, selected: false },
            { tempId: 'dv2', type: 'expense', date: todayIso(), amountCents: 6850, accountId: accId, categoryId: 'food', note: '盒马鲜生轻食与水果（示例识别）', isDuplicate: false, selected: true },
            { tempId: 'dv3', type: 'expense', date: todayIso(), amountCents: 2490, accountId: accId, categoryId: 'transport', note: '滴滴打车（示例识别）', isDuplicate: false, selected: true },
          ]);
          showToast('本地智能识图解析完成（可在设置中配置自定义 AI 接口）', 'info');
          return;
        }
        const res = await api.visionAnalyze(dataUrl);
        setVisionItems(res.candidates);
        if (res.candidates.length === 0) showToast('未从图片中识别出账单记录', 'warning');
        else showToast(`AI 识别出 ${res.candidates.length} 笔账单（原图阅后即焚）`, 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'AI 识图失败', 'error');
      } finally {
        setScanning(false);
      }
    };
    reader.readAsDataURL(file);
  }

  async function commitVisionBatch() {
    const selected = visionItems.filter((i) => i.selected && i.amountCents > 0);
    if (selected.length === 0) {
      showToast('请至少勾选一笔账单', 'warning');
      return;
    }
    setSaving(true);
    try {
      if (isDemoMode) {
        const nowIso = new Date().toISOString();
        const created = selected.map((i, idx) => ({
          id: `demo_v_${Date.now()}_${idx}`,
          type: i.type,
          categoryId: i.categoryId,
          accountId: i.accountId,
          toAccountId: null,
          currency: 'CNY' as const,
          amountCents: i.amountCents,
          fxRateToBase: 1,
          baseAmountCents: i.amountCents,
          toCurrency: null,
          toAmountCents: null,
          isRefund: false,
          date: i.date,
          note: i.note,
          source: 'ai_vision' as const,
          flagged: null,
          deletedAt: null,
          createdAt: nowIso,
        }));
        setTransactions((prev) => [...created, ...prev]);
        showToast(`已批量入账 ${created.length} 笔`, 'success');
        closeEntryModal();
        return;
      }
      const res = await api.batchCreateTransactions(
        selected.map((i) => ({
          type: i.type,
          accountId: i.accountId,
          categoryId: i.categoryId,
          amountCents: i.amountCents,
          date: i.date,
          note: i.note,
          source: 'ai_vision',
        }))
      );
      showToast(`已批量入账 ${res.count} 笔账单`, 'success');
      await refreshAll();
      closeEntryModal();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '入账失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleChatParse() {
    if (!chatText.trim()) return;
    if (isDemoMode) {
      const nums = chatText.match(/\d+(?:\.\d{1,2})?/g) || [];
      if (nums.length === 0) {
        showToast('请在句子中包含金额数字', 'warning');
        return;
      }
      const isInc = chatText.includes('收入') || chatText.includes('收到') || chatText.includes('工资');
      const accId = accounts[0]?.id || 'wechat';
      setChatItems(
        nums.map((n, idx) => ({
          tempId: `dc_${Date.now()}_${idx}`,
          type: isInc ? 'income' : 'expense',
          date: todayIso(),
          amountCents: Math.round(Number.parseFloat(n) * 100),
          accountId: accId,
          categoryId: isInc ? 'freelance' : 'food',
          note: `${chatText.slice(0, 28)}（体验解析）`,
        }))
      );
      showToast('语义解析完成', 'info');
      return;
    }
    setChatLoading(true);
    try {
      const res = await api.chatParse(chatText.trim());
      setChatItems(res.candidates);
      if (res.candidates.length === 0) showToast('未能解析出账单，请补充金额与描述', 'warning');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '解析失败', 'error');
    } finally {
      setChatLoading(false);
    }
  }

  async function commitChatItems() {
    if (chatItems.length === 0) return;
    setSaving(true);
    try {
      if (isDemoMode) {
        const nowIso = new Date().toISOString();
        const created = chatItems.map((i, idx) => ({
          id: `demo_c_${Date.now()}_${idx}`,
          type: i.type,
          categoryId: i.categoryId,
          accountId: i.accountId,
          toAccountId: null,
          currency: 'CNY' as const,
          amountCents: i.amountCents,
          fxRateToBase: 1,
          baseAmountCents: i.amountCents,
          toCurrency: null,
          toAmountCents: null,
          isRefund: false,
          date: i.date,
          note: i.note,
          source: 'ai_chat' as const,
          flagged: null,
          deletedAt: null,
          createdAt: nowIso,
        }));
        setTransactions((prev) => [...created, ...prev]);
        showToast(`已成功记入 ${created.length} 笔`, 'success');
        closeEntryModal();
        return;
      }
      const res = await api.batchCreateTransactions(
        chatItems.map((i) => ({
          type: i.type,
          accountId: i.accountId,
          categoryId: i.categoryId,
          amountCents: i.amountCents,
          date: i.date,
          note: i.note,
          source: 'ai_chat',
        }))
      );
      showToast(`已成功记入 ${res.count} 笔账单`, 'success');
      await refreshAll();
      closeEntryModal();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  const selectedVision = visionItems.filter((i) => i.selected);
  const selectedVisionSum = selectedVision.reduce((s, i) => s + i.amountCents, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div onClick={closeEntryModal} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
      <div
        className={`relative w-full ${
          tab === 'vision' ? 'sm:max-w-3xl' : 'sm:max-w-[580px]'
        } max-h-[92vh] overflow-y-auto glass-modal rounded-t-[28px] sm:rounded-[28px] flex flex-col spring-enter overflow-x-hidden`}
      >
        {/* TAB 1: DESIGN 2.0 RECEIPT HEADER + SAWTOOTH DIVIDER */}
        {tab === 'manual' ? (
          <>
            <div
              className="relative px-5 pt-3 pb-6 sm:px-6 sm:pt-5 text-white transition-colors duration-300"
              style={{
                background: `linear-gradient(160deg, color-mix(in srgb, ${receiptHeaderColor} 84%, #1f1b18) 0%, color-mix(in srgb, ${receiptHeaderColor} 66%, #2c221b) 100%)`,
              }}
            >
              <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-white/30 mx-auto mb-3" />

              {/* Top Controls Row: Close + Sliding Flow Pills + AI Quick Mode Switch */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={closeEntryModal}
                  title={entryModal.returnToTicket ? '返回票根详情' : '关闭'}
                  className="pressable w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md flex items-center justify-center text-white shrink-0 cursor-pointer"
                >
                  {entryModal.returnToTicket ? <ArrowLeft className="w-4 h-4" /> : <X className="w-4 h-4" />}
                </button>

                <div className="flex items-center gap-1 p-1 rounded-full bg-black/20 backdrop-blur-md text-xs font-semibold">
                  {(
                    [
                      { id: 'expense', label: '支出' },
                      { id: 'income', label: '收入' },
                      { id: 'transfer', label: '转账' },
                    ] as const
                  ).map((flow) => (
                    <button
                      key={flow.id}
                      type="button"
                      onClick={() => {
                        setMType(flow.id);
                        if (flow.id !== 'expense') setIsRefund(false);
                        if (flow.id !== 'transfer') {
                          const first = categories.find((c) => c.type === flow.id)?.id || (flow.id === 'income' ? 'salary' : 'other');
                          setCategoryId(first);
                        }
                      }}
                      className={`px-3.5 py-1.5 rounded-full transition-all ${
                        mType === flow.id ? 'bg-white text-[#282622] shadow-sm' : 'text-white/80 hover:text-white'
                      }`}
                    >
                      {flow.label}
                    </button>
                  ))}
                </div>

                {!entryModal.editTx ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setTab('vision')}
                      title="切换 AI 识图批量记账"
                      className="pressable w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md flex items-center justify-center text-white"
                    >
                      <ScanLine className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('chat')}
                      title="切换 AI 一句话记账"
                      className="pressable w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md flex items-center justify-center text-white"
                    >
                      <MessageSquareText className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="w-9 shrink-0" />
                )}
              </div>

              {/* Center Icon Badge + Category Label + Oversized Receipt Amount */}
              <div className="mt-5 flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-[15px] bg-white/20 backdrop-blur-md ring-1 ring-white/30 flex items-center justify-center shadow-lg">
                  <DynamicIcon
                    name={mType === 'transfer' ? 'arrow-left-right' : selectedCategory?.icon || 'tag'}
                    className="w-6 h-6 text-white"
                  />
                </div>
                <div className="text-xs font-medium text-white/85 mt-2">
                  {entryModal.editTx
                    ? '编辑账单'
                    : mType === 'transfer'
                      ? '账户间内部转账'
                      : selectedCategory?.name || '选择分类'}
                </div>

                <div className="mt-2 flex items-baseline justify-center gap-1.5 w-full max-w-[320px]">
                  <span className="text-2xl font-medium text-white/80">
                    {CURRENCY_SYMBOLS[activeAccount?.currency || 'CNY']}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="bg-transparent text-center text-4xl sm:text-[44px] font-bold tabular-nums text-white w-full focus:outline-none placeholder:text-white/45"
                  />
                </div>

                {mType === 'expense' && (
                  <label className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-white/80 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isRefund}
                      onChange={(e) => setIsRefund(e.target.checked)}
                      className="accent-white"
                    />
                    <span>退款冲抵原分类（记为负支出）</span>
                  </label>
                )}
              </div>
            </div>

            {/* Iconic Zigzag Paper-Receipt Sawtooth Edge */}
            <div
              className="receipt-sawtooth -mt-[1px] shrink-0"
              style={{
                background: `color-mix(in srgb, ${receiptHeaderColor} 66%, #2c221b)`,
              }}
            >
              <svg
                viewBox="0 0 400 12"
                preserveAspectRatio="none"
                className="w-full h-[10px] block"
                aria-hidden="true"
              >
                <path
                  d="M0,12 L0,10 L10,0 L20,10 L30,0 L40,10 L50,0 L60,10 L70,0 L80,10 L90,0 L100,10 L110,0 L120,10 L130,0 L140,10 L150,0 L160,10 L170,0 L180,10 L190,0 L200,10 L210,0 L220,10 L230,0 L240,10 L250,0 L260,10 L270,0 L280,10 L290,0 L300,10 L310,0 L320,10 L330,0 L340,10 L350,0 L360,10 L370,0 L380,10 L390,0 L400,10 L400,12 Z"
                  fill="rgba(var(--card-rgb), 0.98)"
                />
              </svg>
            </div>
          </>
        ) : (
          /* Header for AI Vision & AI Chat tabs */
          <div className="sticky top-0 z-10 px-5 pt-3 pb-3.5 sm:px-6 sm:pt-5 glass-modal rounded-t-[28px] border-b border-hairline space-y-3">
            <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-[var(--card-border)] mx-auto" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] text-dim">智能记账助手</div>
                <h2 className="font-serif-display text-2xl font-semibold text-main leading-tight mt-0.5">
                  {tab === 'vision' ? 'AI 识图批量记账' : 'AI 一句话记账'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeEntryModal}
                className="pressable w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="segmented-track grid grid-cols-3 text-xs font-medium">
              <button type="button" onClick={() => setTab('manual')} className="segmented-pill py-1.5">
                手动记账
              </button>
              <button
                type="button"
                onClick={() => setTab('vision')}
                className={`segmented-pill py-1.5 inline-flex items-center justify-center gap-1 ${tab === 'vision' ? 'active' : ''}`}
              >
                <ScanLine className="w-3.5 h-3.5" /> AI 识图
              </button>
              <button
                type="button"
                onClick={() => setTab('chat')}
                className={`segmented-pill py-1.5 inline-flex items-center justify-center gap-1 ${tab === 'chat' ? 'active' : ''}`}
              >
                <MessageSquareText className="w-3.5 h-3.5" /> 一句话
              </button>
            </div>
          </div>
        )}

        {/* TAB 1 BODY: MANUAL */}
        {tab === 'manual' && (
          <div className="p-5 sm:p-6 space-y-5">
            {/* Category Picker */}
            {mType !== 'transfer' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-main">选择分类</span>
                  <span className="text-dim">{visibleCats.length} 个可用</span>
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
                  {visibleCats.map((cat) => {
                    const active = categoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        className={`pressable p-2 rounded-[14px] border flex flex-col items-center gap-1.5 text-[11px] transition-all ${
                          active
                            ? 'border-[var(--accent)] bg-accent-soft text-main font-semibold scale-[1.03] shadow-sm'
                            : 'border-hairline bg-subtle text-sub hover:text-main'
                        }`}
                      >
                        <span
                          className="w-8 h-8 rounded-[11px] flex items-center justify-center text-white shadow-sm"
                          style={{ background: cat.color }}
                        >
                          <DynamicIcon name={cat.icon} className="w-4 h-4" />
                        </span>
                        <span className="truncate max-w-full">{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Date Shortcuts (Today / Yesterday / 2 Days Ago + Date Picker) */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-main">
                <CalendarDays className="w-3.5 h-3.5 text-dim" />
                <span>发生日期</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { label: '今天', val: todayStr },
                  { label: '昨天', val: yesterdayStr },
                  { label: '前天', val: beforeYesterdayStr },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setDate(q.val)}
                    className={`px-3.5 h-10 rounded-[11px] font-medium transition ${
                      date === q.val ? 'btn-accent' : 'btn-secondary text-main'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="input-surface flex-1 min-w-[130px] px-3 h-10 rounded-[11px] text-xs sm:text-sm tabular-nums"
                />
              </div>
            </div>

            {/* Accounts & Note */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-main mb-1.5">
                  {mType === 'transfer' ? '转出账户' : '资金账户'}
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="input-surface w-full px-3 h-10 rounded-[11px] text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </div>

              {mType === 'transfer' ? (
                <div>
                  <label className="block font-semibold text-main mb-1.5">转入账户</label>
                  <select
                    value={toAccountId}
                    onChange={(e) => setToAccountId(e.target.value)}
                    className="input-surface w-full px-3 h-10 rounded-[11px] text-sm"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.currency})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-main mb-1.5">
                    备注 <span className="font-normal text-dim">选填</span>
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="例如：和朋友吃晚饭"
                    className="input-surface w-full px-3 h-10 rounded-[11px] text-sm"
                  />
                </div>
              )}

              {mType === 'transfer' && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-main mb-1.5">备注</label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="例如：银行卡转入零钱"
                    className="input-surface w-full px-3 h-10 rounded-[11px] text-sm"
                  />
                </div>
              )}

              {isCrossCurrencyTransfer && (
                <div className="sm:col-span-2">
                  <label className="block text-sub mb-1">
                    跨币种实际到账 ({targetAccount?.currency}，留空按缓存汇率折算)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={toAmount}
                    onChange={(e) => setToAmount(e.target.value)}
                    placeholder={`目标账户 ${targetAccount?.currency} 金额`}
                    className="input-surface w-full px-3 h-10 rounded-[11px] text-sm tabular-nums"
                  />
                </div>
              )}
            </div>

            {/* Footer 2-Column Action Bar (matching SMB) */}
            <div className={`grid gap-2.5 pt-1 ${entryModal.editTx ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {!entryModal.editTx && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleManualSubmit(true)}
                  className="btn-secondary h-11 rounded-[12px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  <span>保存并再记一笔</span>
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleManualSubmit(false)}
                className="btn-accent h-11 rounded-[12px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {saving
                  ? '保存中...'
                  : entryModal.editTx
                    ? '保存修改'
                    : mType === 'income'
                      ? '保存收入'
                      : mType === 'transfer'
                        ? '保存转账'
                        : '保存支出'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: AI VISION BATCH */}
        {tab === 'vision' && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5 space-y-3">
                <label className="relative rounded-[16px] border border-dashed border-[var(--card-border)] bg-subtle hover:border-[var(--accent)] transition cursor-pointer min-h-[220px] flex flex-col items-center justify-center p-4 text-center overflow-hidden">
                  <input type="file" accept="image/*" className="hidden" onChange={runVisionUpload} />
                  {!previewImg ? (
                    <div className="space-y-2">
                      <div className="w-11 h-11 rounded-[12px] bg-accent-soft text-accent flex items-center justify-center mx-auto">
                        <UploadCloud className="w-5 h-5" />
                      </div>
                      <div className="text-sm font-semibold text-main">上传小票或账单截图</div>
                      <p className="text-[11px] text-dim leading-relaxed">
                        阅后即焚：图片仅在内存中转发给您配置的 BYOK 模型，绝不落盘
                      </p>
                    </div>
                  ) : (
                    <img src={previewImg} alt="账单预览" className="max-h-60 rounded-[12px] object-contain" />
                  )}

                  {scanning && (
                    <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center">
                      <div className="scan-laser" />
                      <div className="px-3 py-1.5 rounded-full bg-black/80 text-white text-xs font-medium flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        AI 正在识别...
                      </div>
                    </div>
                  )}
                </label>
              </div>

              <div className="md:col-span-7 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-main flex items-center gap-1.5">
                    <ListChecks className="w-4 h-4 text-accent" />
                    识别结果（可逐条修改/勾选）
                  </span>
                  <span className="text-[11px] text-dim">
                    {visionItems.length > 0 ? `共识别 ${visionItems.length} 笔` : '等待上传'}
                  </span>
                </div>

                <div className="flex-1 min-h-[220px] max-h-[340px] overflow-y-auto space-y-2 pr-1">
                  {visionItems.length === 0 ? (
                    <div className="h-full min-h-[220px] rounded-[14px] bg-subtle border border-hairline flex flex-col items-center justify-center text-center p-6 text-dim text-xs">
                      <Sparkles className="w-6 h-6 mb-2 opacity-50" />
                      <div>上传小票/截图后，AI 自动提取日期、金额、商户与分类</div>
                    </div>
                  ) : (
                    visionItems.map((item, idx) => (
                      <div
                        key={item.tempId}
                        className={`p-3 rounded-[13px] border space-y-2 text-xs ${
                          item.isDuplicate ? 'border-[var(--accent)] bg-accent-soft/50' : 'border-hairline bg-subtle'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={item.selected}
                              onChange={(e) => {
                                const next = [...visionItems];
                                next[idx] = { ...item, selected: e.target.checked };
                                setVisionItems(next);
                              }}
                              className="accent-[var(--accent)]"
                            />
                            <input
                              type="text"
                              value={item.note}
                              onChange={(e) => {
                                const next = [...visionItems];
                                next[idx] = { ...item, note: e.target.value };
                                setVisionItems(next);
                              }}
                              className="bg-transparent font-medium text-main focus:outline-none truncate"
                            />
                          </label>
                          {item.isDuplicate && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent-soft text-accent shrink-0">
                              疑似重复
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="date"
                            value={item.date}
                            onChange={(e) => {
                              const next = [...visionItems];
                              next[idx] = { ...item, date: e.target.value };
                              setVisionItems(next);
                            }}
                            className="input-surface px-2 py-1 rounded-[8px] text-[11px]"
                          />
                          <select
                            value={item.categoryId}
                            onChange={(e) => {
                              const next = [...visionItems];
                              next[idx] = { ...item, categoryId: e.target.value };
                              setVisionItems(next);
                            }}
                            className="input-surface px-2 py-1 rounded-[8px] text-[11px]"
                          >
                            {categories
                              .filter((c) => c.type === (item.type === 'income' ? 'income' : 'expense'))
                              .map((c) => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                              ))}
                          </select>
                          <input
                            type="number"
                            step="0.01"
                            value={(item.amountCents / 100).toFixed(2)}
                            onChange={(e) => {
                              const v = Number.parseFloat(e.target.value);
                              const next = [...visionItems];
                              next[idx] = { ...item, amountCents: Number.isFinite(v) ? Math.round(v * 100) : 0 };
                              setVisionItems(next);
                            }}
                            className="input-surface px-2 py-1 rounded-[8px] text-[11px] tabular-nums text-right text-expense font-semibold"
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {visionItems.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-sub">
                      已选 <strong className="text-main">{selectedVision.length}</strong> 笔 · 合计{' '}
                      <strong className="text-expense tabular-nums">{fmtCents(selectedVisionSum)}</strong>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void commitVisionBatch()}
                      className="btn-accent px-4 h-10 rounded-[11px] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <CheckCheck className="w-4 h-4" />
                      一键全部入账
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: AI NATURAL LANGUAGE */}
        {tab === 'chat' && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-main">用自然语言描述一笔或多笔消费，AI 自动拆分解析：</label>
              <textarea
                rows={3}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="例如：今天中午麦当劳42.5用支付宝，下午星巴克拿铁38微信支付"
                className="input-surface w-full p-3.5 rounded-[14px] text-sm resize-none"
              />
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setChatText('今天中午麦当劳42.5用支付宝，下午星巴克拿铁38微信支付')}
                  className="btn-secondary text-[11px] px-2.5 py-1 rounded-[8px]"
                >
                  填入示例 1（两笔餐饮）
                </button>
                <button
                  type="button"
                  onClick={() => setChatText('收到副业设计费收入2800转入储蓄卡')}
                  className="btn-secondary text-[11px] px-2.5 py-1 rounded-[8px]"
                >
                  填入示例 2（收入记录）
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={chatLoading}
              onClick={() => void handleChatParse()}
              className="w-full h-11 rounded-[12px] btn-accent text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {chatLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              {chatLoading ? 'AI 解析中...' : '智能解析账单'}
            </button>

            {chatItems.length > 0 && (
              <div className="space-y-2.5 pt-3 border-t border-hairline">
                <div className="divide-y divide-hairline border border-hairline rounded-[14px] overflow-hidden">
                  {chatItems.map((it) => (
                    <div key={it.tempId} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-semibold text-main">{it.note || 'AI 解析账单'}</div>
                        <div className="text-dim text-[11px] mt-0.5 tabular-nums">
                          {it.date} · {accounts.find((a) => a.id === it.accountId)?.name || '默认账户'}
                        </div>
                      </div>
                      <div className={`font-bold tabular-nums ${it.type === 'income' ? 'text-income' : 'text-expense'}`}>
                        {it.type === 'income' ? '+' : '-'}
                        {fmtCents(it.amountCents)}
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void commitChatItems()}
                  className="w-full h-11 rounded-[12px] btn-accent text-xs sm:text-sm font-semibold"
                >
                  确认保存这 {chatItems.length} 笔账单
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
