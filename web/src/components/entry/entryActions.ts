import type { ChangeEvent, Dispatch, SetStateAction } from 'react';
import type { AccountItem, FxRateMap, TransactionItem, TransactionType } from '../../../../shared/types';
import { api } from '../../api/client';
import { convertCents, todayIso } from '../../utils/format';
import { applyTxBalanceDelta, createLocalId, isValidIsoDate } from '../../utils/ledgerMath';
import type { ChatCandidate, VisionCandidate } from './EntryAiTabs';

export interface EntryManualParams {
  isDemoMode: boolean;
  editTx?: TransactionItem | null;
  mType: TransactionType;
  amount: string;
  toAmount: string;
  categoryId: string;
  accountId: string;
  toAccountId: string;
  isCrossCurrencyTransfer: boolean;
  isRefund: boolean;
  date: string;
  note: string;
  accounts: AccountItem[];
  fxRates: FxRateMap;
  keepOpen: boolean;
  setAccounts: Dispatch<SetStateAction<AccountItem[]>>;
  setTransactions: Dispatch<SetStateAction<TransactionItem[]>>;
  setAmount: (v: string) => void;
  setToAmount: (v: string) => void;
  setNote: (v: string) => void;
  setSaving: (v: boolean) => void;
  closeEntryModal: () => void;
  refreshAll: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

export async function submitManualEntry(p: EntryManualParams): Promise<void> {
  const val = Number.parseFloat(p.amount);
  if (!Number.isFinite(val) || val <= 0) {
    p.showToast('请输入大于 0 的金额', 'error');
    return;
  }
  if (!p.accountId) {
    p.showToast('请先选择资金账户', 'error');
    return;
  }
  if (!isValidIsoDate(p.date)) {
    p.showToast('请选择有效的发生日期', 'error');
    return;
  }
  if (p.mType === 'transfer' && (!p.toAccountId || p.toAccountId === p.accountId)) {
    p.showToast('转入账户不能与转出账户相同', 'error');
    return;
  }

  p.setSaving(true);
  try {
    if (p.isDemoMode) {
      const acc = p.accounts.find((a) => a.id === p.accountId) || p.accounts[0];
      const toAcc = p.mType === 'transfer' ? p.accounts.find((a) => a.id === p.toAccountId) : undefined;
      const absCents = Math.round(val * 100);
      const signedCents = p.mType === 'expense' && p.isRefund ? -absCents : absCents;
      const rate = p.fxRates.rates[acc.currency] || 1;
      const baseCents = Math.round(signedCents * rate);
      const targetCents =
        p.mType === 'transfer'
          ? toAcc && acc.currency === toAcc.currency
            ? absCents
            : p.isCrossCurrencyTransfer && Number.parseFloat(p.toAmount) > 0
              ? Math.round(Number.parseFloat(p.toAmount) * 100)
              : convertCents(absCents, acc.currency, toAcc?.currency || 'CNY', p.fxRates.rates)
          : null;

      const newTx: TransactionItem = {
        id: p.editTx?.id || createLocalId('tx'),
        type: p.mType,
        categoryId: p.mType === 'transfer' ? 'transfer' : p.categoryId,
        accountId: p.accountId,
        toAccountId: p.mType === 'transfer' ? p.toAccountId : null,
        currency: acc.currency,
        amountCents: signedCents,
        fxRateToBase: rate,
        baseAmountCents: baseCents,
        toCurrency: toAcc?.currency || null,
        toAmountCents: targetCents,
        isRefund: p.mType === 'expense' ? p.isRefund : false,
        date: p.date,
        note: p.note.trim(),
        source: p.editTx?.source || 'manual',
        flagged: p.editTx?.flagged ?? null,
        deletedAt: null,
        createdAt: p.editTx?.createdAt || new Date().toISOString(),
      };

      if (p.editTx) {
        const old = p.editTx;
        p.setTransactions((prev) => prev.map((t) => (t.id === old.id ? newTx : t)));
        p.setAccounts((prev) => applyTxBalanceDelta(applyTxBalanceDelta(prev, old, -1), newTx, 1));
        p.showToast('已修改账单并同步账户余额', 'success');
      } else {
        p.setTransactions((prev) => [newTx, ...prev]);
        p.setAccounts((prev) => applyTxBalanceDelta(prev, newTx, 1));
        p.showToast('已保存这笔账单', 'success');
      }
      if (p.keepOpen && !p.editTx) {
        p.setAmount('');
        p.setToAmount('');
        p.setNote('');
      } else {
        p.closeEntryModal();
      }
      return;
    }

    const payload: Record<string, unknown> = {
      type: p.mType,
      accountId: p.accountId,
      toAccountId: p.mType === 'transfer' ? p.toAccountId : null,
      categoryId: p.mType === 'transfer' ? 'transfer' : p.categoryId,
      amountCents: Math.round(val * 100),
      toAmountCents:
        p.isCrossCurrencyTransfer && Number.parseFloat(p.toAmount) > 0
          ? Math.round(Number.parseFloat(p.toAmount) * 100)
          : null,
      isRefund: p.mType === 'expense' ? p.isRefund : false,
      date: p.date,
      note: p.note,
      source: 'manual',
    };

    if (p.editTx) {
      await api.updateTransaction(p.editTx.id, payload);
      p.showToast('账单已更新并同步账户余额', 'success');
    } else {
      await api.createTransaction(payload);
      p.showToast(p.isRefund ? '退款冲抵已入账' : '账单已保存', 'success');
    }
    await p.refreshAll();
    if (p.keepOpen && !p.editTx) {
      p.setAmount('');
      p.setToAmount('');
      p.setNote('');
    } else {
      p.closeEntryModal();
    }
  } catch (err) {
    p.showToast(err instanceof Error ? err.message : '保存失败', 'error');
  } finally {
    p.setSaving(false);
  }
}

export function handleVisionFileUpload(
  e: ChangeEvent<HTMLInputElement>,
  deps: {
    isDemoMode: boolean;
    accounts: AccountItem[];
    setPreviewImg: (v: string | null) => void;
    setScanning: (v: boolean) => void;
    setVisionItems: (items: VisionCandidate[]) => void;
    showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  }
): void {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    deps.showToast('图片请小于 8MB', 'error');
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = String(reader.result || '');
    deps.setPreviewImg(dataUrl);
    deps.setScanning(true);
    try {
      if (deps.isDemoMode) {
        await new Promise((r) => setTimeout(r, 900));
        const accId = deps.accounts[0]?.id || 'wechat';
        deps.setVisionItems([
          { tempId: 'dv1', type: 'expense', date: todayIso(), amountCents: 3800, accountId: accId, categoryId: 'food', note: '星巴克太妃榛果拿铁（示例识别）', isDuplicate: true, selected: false },
          { tempId: 'dv2', type: 'expense', date: todayIso(), amountCents: 6850, accountId: accId, categoryId: 'food', note: '盒马鲜生轻食与水果（示例识别）', isDuplicate: false, selected: true },
          { tempId: 'dv3', type: 'expense', date: todayIso(), amountCents: 2490, accountId: accId, categoryId: 'transport', note: '滴滴打车（示例识别）', isDuplicate: false, selected: true },
        ]);
        deps.showToast('本地智能识图解析完成（可在设置中配置自定义 AI 接口）', 'info');
        return;
      }
      const res = await api.visionAnalyze(dataUrl);
      deps.setVisionItems(res.candidates);
      if (res.candidates.length === 0) deps.showToast('未从图片中识别出账单记录', 'warning');
      else deps.showToast(`AI 识别出 ${res.candidates.length} 笔账单（原图阅后即焚）`, 'success');
    } catch (err) {
      deps.showToast(err instanceof Error ? err.message : 'AI 识图失败', 'error');
    } finally {
      deps.setScanning(false);
    }
  };
  reader.readAsDataURL(file);
}

export async function commitAiBatch(deps: {
  source: 'ai_vision' | 'ai_chat';
  items: Array<Pick<ChatCandidate, 'type' | 'date' | 'amountCents' | 'accountId' | 'categoryId' | 'note'>>;
  isDemoMode: boolean;
  accounts: AccountItem[];
  fxRates: FxRateMap;
  setAccounts: Dispatch<SetStateAction<AccountItem[]>>;
  setTransactions: Dispatch<SetStateAction<TransactionItem[]>>;
  setSaving: (v: boolean) => void;
  closeEntryModal: () => void;
  refreshAll: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}): Promise<void> {
  if (deps.items.length === 0) {
    deps.showToast(deps.source === 'ai_vision' ? '请至少勾选一笔账单' : '没有可保存的账单', 'warning');
    return;
  }
  deps.setSaving(true);
  try {
    if (deps.isDemoMode) {
      const nowIso = new Date().toISOString();
      const accMap = new Map(deps.accounts.map((a) => [a.id, a]));
      const fallbackAcc = deps.accounts[0];
      const created: TransactionItem[] = deps.items.map((i) => {
        const acc = accMap.get(i.accountId) || fallbackAcc;
        const currency = acc?.currency || 'CNY';
        const rate = deps.fxRates.rates[currency] || 1;
        return {
          id: createLocalId('tx'),
          type: i.type,
          categoryId: i.categoryId,
          accountId: acc?.id || i.accountId,
          toAccountId: null,
          currency,
          amountCents: i.amountCents,
          fxRateToBase: rate,
          baseAmountCents: Math.round(i.amountCents * rate),
          toCurrency: null,
          toAmountCents: null,
          isRefund: false,
          date: isValidIsoDate(i.date) ? i.date : todayIso(),
          note: i.note,
          source: deps.source,
          flagged: null,
          deletedAt: null,
          createdAt: nowIso,
        };
      });
      deps.setTransactions((prev) => [...created, ...prev]);
      deps.setAccounts((prev) => created.reduce((accList, tx) => applyTxBalanceDelta(accList, tx, 1), prev));
      deps.showToast(`已成功记入 ${created.length} 笔并同步账户余额`, 'success');
      deps.closeEntryModal();
      return;
    }
    const res = await api.batchCreateTransactions(
      deps.items.map((i) => ({
        type: i.type,
        accountId: i.accountId,
        categoryId: i.categoryId,
        amountCents: i.amountCents,
        date: i.date,
        note: i.note,
        source: deps.source,
      }))
    );
    deps.showToast(`已成功记入 ${res.count} 笔账单`, 'success');
    await deps.refreshAll();
    deps.closeEntryModal();
  } catch (err) {
    deps.showToast(err instanceof Error ? err.message : '入账失败', 'error');
  } finally {
    deps.setSaving(false);
  }
}

export async function parseAiChatInput(deps: {
  chatText: string;
  isDemoMode: boolean;
  accounts: AccountItem[];
  setChatLoading: (v: boolean) => void;
  setChatItems: (items: ChatCandidate[]) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}): Promise<void> {
  if (!deps.chatText.trim()) return;
  if (deps.isDemoMode) {
    const nums = deps.chatText.match(/\d+(?:\.\d{1,2})?/g) || [];
    if (nums.length === 0) {
      deps.showToast('请在句子中包含金额数字', 'warning');
      return;
    }
    const isInc = deps.chatText.includes('收入') || deps.chatText.includes('收到') || deps.chatText.includes('工资');
    const accId = deps.accounts[0]?.id || 'wechat';
    deps.setChatItems(
      nums.map((n, idx) => ({
        tempId: `dc_${Date.now()}_${idx}`,
        type: isInc ? 'income' : 'expense',
        date: todayIso(),
        amountCents: Math.round(Number.parseFloat(n) * 100),
        accountId: accId,
        categoryId: isInc ? 'freelance' : 'food',
        note: `${deps.chatText.slice(0, 28)}（体验解析）`,
      }))
    );
    deps.showToast('语义解析完成', 'info');
    return;
  }
  deps.setChatLoading(true);
  try {
    const res = await api.chatParse(deps.chatText.trim());
    deps.setChatItems(res.candidates);
    if (res.candidates.length === 0) deps.showToast('未能解析出账单，请补充金额与描述', 'warning');
  } catch (err) {
    deps.showToast(err instanceof Error ? err.message : '解析失败', 'error');
  } finally {
    deps.setChatLoading(false);
  }
}
