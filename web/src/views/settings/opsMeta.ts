import type { WebhookProvider } from '../../../../shared/types';

export const SNAPSHOT_STORAGE_KEY = 'travel_ledger_snapshot_v1';
export const OPS_META_KEY = 'travel_ledger_ops_meta_v1';

export interface OpsMeta {
  localSnapshotOk: boolean;
  localSnapshotAttemptAt: string | null;
  localSnapshotSuccessAt: string | null;
  gdriveConfigured: boolean;
  gdriveLabel: string;
  gdriveAttemptAt: string | null;
  gdriveSuccessAt: string | null;
  verifyStatus: 'idle' | 'passed' | 'failed';
  verifyAttemptAt: string | null;
  verifySuccessAt: string | null;
  verifyDetail: string;
}

export const WEBHOOK_PROVIDER_NAMES: Record<WebhookProvider, string> = {
  none: '未配置',
  bark: 'Bark (iOS)',
  feishu: '飞书机器人',
  wecom: '企业微信',
  telegram: 'Telegram Bot',
  generic: '通用 Webhook',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateSlash(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
}

export function formatDateTimeSlash(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

export function getUtcOffsetLabel(): string {
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `UTC${sign}${h}` : `UTC${sign}${h}:${pad2(m)}`;
}

export function loadOpsMeta(): OpsMeta {
  try {
    const raw = localStorage.getItem(OPS_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OpsMeta>;
      return {
        localSnapshotOk: Boolean(parsed.localSnapshotOk),
        localSnapshotAttemptAt: parsed.localSnapshotAttemptAt ?? null,
        localSnapshotSuccessAt: parsed.localSnapshotSuccessAt ?? null,
        gdriveConfigured: Boolean(parsed.gdriveConfigured),
        gdriveLabel: typeof parsed.gdriveLabel === 'string' ? parsed.gdriveLabel : '',
        gdriveAttemptAt: parsed.gdriveAttemptAt ?? null,
        gdriveSuccessAt: parsed.gdriveSuccessAt ?? null,
        verifyStatus:
          parsed.verifyStatus === 'passed' || parsed.verifyStatus === 'failed' ? parsed.verifyStatus : 'idle',
        verifyAttemptAt: parsed.verifyAttemptAt ?? null,
        verifySuccessAt: parsed.verifySuccessAt ?? null,
        verifyDetail: typeof parsed.verifyDetail === 'string' ? parsed.verifyDetail : '',
      };
    }
  } catch {
    // ignore storage parse failure
  }
  let hasSnapshot = false;
  try {
    hasSnapshot = Boolean(localStorage.getItem(SNAPSHOT_STORAGE_KEY));
  } catch {
    hasSnapshot = false;
  }
  return {
    localSnapshotOk: hasSnapshot,
    localSnapshotAttemptAt: null,
    localSnapshotSuccessAt: null,
    gdriveConfigured: false,
    gdriveLabel: '',
    gdriveAttemptAt: null,
    gdriveSuccessAt: null,
    verifyStatus: 'idle',
    verifyAttemptAt: null,
    verifySuccessAt: null,
    verifyDetail: '',
  };
}
