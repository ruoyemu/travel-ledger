import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, MessageSquareText, ScanLine, X } from 'lucide-react';
import { CURRENCY_SYMBOLS, type TransactionType } from '../../../shared/types';
import { useApp } from '../context/AppContext';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { todayIso } from '../utils/format';
import { DynamicIcon } from '../utils/icons';
import { SegmentedSlider } from './SegmentedSlider';
import { EntryChatTab, EntryVisionTab, type ChatCandidate, type VisionCandidate } from './entry/EntryAiTabs';
import { EntryManualBody } from './entry/EntryManualBody';
import {
  commitAiBatch,
  handleVisionFileUpload,
  parseAiChatInput,
  submitManualEntry,
} from './entry/entryActions';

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
  const [chatItems, setChatItems] = useState<ChatCandidate[]>([]);

  const accountsRef = useRef(accounts);
  const categoriesRef = useRef(categories);
  accountsRef.current = accounts;
  categoriesRef.current = categories;

  useModalBehavior(entryModal.open, closeEntryModal);

  useEffect(() => {
    if (!entryModal.open) return;
    setTab(entryModal.tab || 'manual');
    const curAccounts = accountsRef.current;
    const curCategories = categoriesRef.current;
    const firstAcc = curAccounts[0]?.id || '';
    const secondAcc = curAccounts[1]?.id || firstAcc;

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
      const firstCat = curCategories.find((c) => c.type === (initType === 'income' ? 'income' : 'expense'))?.id || 'other';
      setCategoryId(pf.categoryId || firstCat);
      setAccountId(pf.accountId || firstAcc);
      setToAccountId(pf.toAccountId || (pf.accountId && pf.accountId === secondAcc ? firstAcc : secondAcc));
      setDate(todayIso());
      setNote(pf.note || '');
      setIsRefund(Boolean(pf.isRefund));
    } else {
      const initType = entryModal.initialType || 'expense';
      setMType(initType);
      setAmount('');
      setToAmount('');
      const firstCat = curCategories.find((c) => c.type === (initType === 'income' ? 'income' : 'expense'))?.id || 'other';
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
  }, [entryModal]);

  if (!entryModal.open) return null;

  const activeAccount = accounts.find((a) => a.id === accountId) || accounts[0];
  const targetAccount = accounts.find((a) => a.id === toAccountId);
  const isCrossCurrencyTransfer = Boolean(
    mType === 'transfer' && activeAccount && targetAccount && activeAccount.currency !== targetAccount.currency
  );
  const visibleCats = categories.filter((c) => c.type === (mType === 'income' ? 'income' : 'expense'));
  const selectedCategory = visibleCats.find((c) => c.id === categoryId) || visibleCats[0];
  const receiptHeaderColor =
    mType === 'transfer'
      ? '#4f46e5'
      : selectedCategory?.color || (mType === 'income' ? '#3e8066' : '#8b5e3c');

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div onClick={closeEntryModal} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
      <div
        className={`relative w-full ${
          tab === 'vision' ? 'sm:max-w-3xl' : 'sm:max-w-[580px]'
        } max-h-[92vh] overflow-y-auto glass-modal rounded-t-[28px] sm:rounded-[28px] flex flex-col spring-enter overflow-x-hidden`}
      >
        {tab === 'manual' ? (
          <>
            <div
              className="relative px-5 pt-3 pb-6 sm:px-6 sm:pt-5 text-white transition-colors duration-300"
              style={{
                background: `linear-gradient(160deg, color-mix(in srgb, ${receiptHeaderColor} 84%, #1f1b18) 0%, color-mix(in srgb, ${receiptHeaderColor} 66%, #2c221b) 100%)`,
              }}
            >
              <div className="sm:hidden w-[42px] h-[5px] rounded-full bg-white/30 mx-auto mb-3" />

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={closeEntryModal}
                  title={entryModal.returnToTicket ? '返回票根详情' : '关闭'}
                  className="pressable w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md flex items-center justify-center text-white shrink-0 cursor-pointer"
                >
                  {entryModal.returnToTicket ? <ArrowLeft className="w-4 h-4" /> : <X className="w-4 h-4" />}
                </button>

                <SegmentedSlider<TransactionType>
                  variant="glass-dark"
                  ariaLabel="记账类型"
                  value={mType}
                  onChange={(next) => {
                    setMType(next);
                    if (next !== 'expense') setIsRefund(false);
                    if (next !== 'transfer') {
                      const first = categories.find((c) => c.type === next)?.id || (next === 'income' ? 'salary' : 'other');
                      setCategoryId(first);
                    }
                  }}
                  options={[
                    { value: 'expense', label: '支出' },
                    { value: 'income', label: '收入' },
                    { value: 'transfer', label: '转账' },
                  ]}
                  className="flex items-center gap-0.5 text-xs"
                  buttonClassName="px-3.5 py-1.5"
                />

                {!entryModal.editTx ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setTab('vision')}
                      title="切换 AI 识图批量记账"
                      className="pressable w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md flex items-center justify-center text-white cursor-pointer"
                    >
                      <ScanLine className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('chat')}
                      title="切换 AI 一句话记账"
                      className="pressable w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md flex items-center justify-center text-white cursor-pointer"
                    >
                      <MessageSquareText className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="w-9 shrink-0" />
                )}
              </div>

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

                <div className="mt-2 inline-flex items-baseline justify-center gap-1 max-w-[320px]">
                  <span className="text-2xl font-medium text-white/80 shrink-0">
                    {CURRENCY_SYMBOLS[activeAccount?.currency || 'CNY']}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    style={{ width: `${Math.max(4.6, (amount || '0.00').length + 0.9)}ch` }}
                    className="bg-transparent text-left text-4xl sm:text-[44px] font-bold tabular-nums text-white max-w-[260px] focus:outline-none placeholder:text-white/45"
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

            <div
              className="receipt-sawtooth -mt-[1px] shrink-0"
              style={{ background: `color-mix(in srgb, ${receiptHeaderColor} 66%, #2c221b)` }}
            >
              <svg viewBox="0 0 400 12" preserveAspectRatio="none" className="w-full h-[10px] block" aria-hidden="true">
                <path
                  d="M0,12 L0,10 L10,0 L20,10 L30,0 L40,10 L50,0 L60,10 L70,0 L80,10 L90,0 L100,10 L110,0 L120,10 L130,0 L140,10 L150,0 L160,10 L170,0 L180,10 L190,0 L200,10 L210,0 L220,10 L230,0 L240,10 L250,0 L260,10 L270,0 L280,10 L290,0 L300,10 L310,0 L320,10 L330,0 L340,10 L350,0 L360,10 L370,0 L380,10 L390,0 L400,10 L400,12 Z"
                  fill="rgba(var(--card-rgb), 0.98)"
                />
              </svg>
            </div>
          </>
        ) : (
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
                className="pressable w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center text-sub shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <SegmentedSlider<'manual' | 'vision' | 'chat'>
              variant="card"
              ariaLabel="记账方式"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'manual', label: '手动记账' },
                {
                  value: 'vision',
                  label: (
                    <span className="inline-flex items-center justify-center gap-1">
                      <ScanLine className="w-3.5 h-3.5" /> AI 识图
                    </span>
                  ),
                },
                {
                  value: 'chat',
                  label: (
                    <span className="inline-flex items-center justify-center gap-1">
                      <MessageSquareText className="w-3.5 h-3.5" /> 一句话
                    </span>
                  ),
                },
              ]}
              className="grid grid-cols-3 text-xs font-medium"
              buttonClassName="py-1.5"
            />
          </div>
        )}

        {tab === 'manual' && (
          <EntryManualBody
            mType={mType}
            isEditing={Boolean(entryModal.editTx)}
            visibleCats={visibleCats}
            categoryId={categoryId}
            setCategoryId={setCategoryId}
            date={date}
            setDate={setDate}
            todayStr={offsetDateIso(0)}
            yesterdayStr={offsetDateIso(-1)}
            beforeYesterdayStr={offsetDateIso(-2)}
            accounts={accounts}
            accountId={accountId}
            setAccountId={setAccountId}
            toAccountId={toAccountId}
            setToAccountId={setToAccountId}
            note={note}
            setNote={setNote}
            isCrossCurrencyTransfer={isCrossCurrencyTransfer}
            targetCurrency={targetAccount?.currency}
            toAmount={toAmount}
            setToAmount={setToAmount}
            saving={saving}
            onSubmit={(keepOpen) =>
              void submitManualEntry({
                isDemoMode,
                editTx: entryModal.editTx,
                mType,
                amount,
                toAmount,
                categoryId,
                accountId,
                toAccountId,
                isCrossCurrencyTransfer,
                isRefund,
                date,
                note,
                accounts,
                fxRates,
                keepOpen,
                setAccounts,
                setTransactions,
                setAmount,
                setToAmount,
                setNote,
                setSaving,
                closeEntryModal,
                refreshAll,
                showToast,
              })
            }
          />
        )}

        {tab === 'vision' && (
          <EntryVisionTab
            previewImg={previewImg}
            scanning={scanning}
            visionItems={visionItems}
            setVisionItems={setVisionItems}
            categories={categories}
            saving={saving}
            onUpload={(e) =>
              handleVisionFileUpload(e, {
                isDemoMode,
                accounts,
                setPreviewImg,
                setScanning,
                setVisionItems,
                showToast,
              })
            }
            onCommit={() =>
              void commitAiBatch({
                source: 'ai_vision',
                items: visionItems.filter((i) => i.selected && i.amountCents > 0),
                isDemoMode,
                accounts,
                fxRates,
                setAccounts,
                setTransactions,
                setSaving,
                closeEntryModal,
                refreshAll,
                showToast,
              })
            }
          />
        )}

        {tab === 'chat' && (
          <EntryChatTab
            chatText={chatText}
            setChatText={setChatText}
            chatLoading={chatLoading}
            chatItems={chatItems}
            accounts={accounts}
            saving={saving}
            onParse={() =>
              void parseAiChatInput({
                chatText,
                isDemoMode,
                accounts,
                setChatLoading,
                setChatItems,
                showToast,
              })
            }
            onCommit={() =>
              void commitAiBatch({
                source: 'ai_chat',
                items: chatItems,
                isDemoMode,
                accounts,
                fxRates,
                setAccounts,
                setTransactions,
                setSaving,
                closeEntryModal,
                refreshAll,
                showToast,
              })
            }
          />
        )}
      </div>
    </div>
  );
}
