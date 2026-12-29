import {
  CURRENCY_SYMBOLS,
  DEFAULT_RATES_TO_CNY,
  type CurrencyCode,
  type SubscriptionCycle,
} from '../../../shared/types';

export function isCapacitorNative(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    )
  );
}

export function subscriptionMonthlyCents(amountCents: number, cycle: SubscriptionCycle): number {
  if (cycle === '每年') return Math.round(amountCents / 12);
  if (cycle === '每季') return Math.round(amountCents / 3);
  return amountCents;
}

export function convertCents(
  cents: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  ratesToCny?: Partial<Record<CurrencyCode, number>>
): number {
  if (fromCurrency === toCurrency || cents === 0) return cents;
  const fromRate = ratesToCny?.[fromCurrency] || DEFAULT_RATES_TO_CNY[fromCurrency] || 1;
  const toRate = ratesToCny?.[toCurrency] || DEFAULT_RATES_TO_CNY[toCurrency] || 1;
  return Math.round((cents * fromRate) / toRate);
}

export function getCrossRate(
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  ratesToCny?: Partial<Record<CurrencyCode, number>>
): number {
  if (fromCurrency === toCurrency) return 1;
  const fromRate = ratesToCny?.[fromCurrency] || DEFAULT_RATES_TO_CNY[fromCurrency] || 1;
  const toRate = ratesToCny?.[toCurrency] || DEFAULT_RATES_TO_CNY[toCurrency] || 1;
  return fromRate / toRate;
}

export function fmtCents(
  cents: number,
  currency: CurrencyCode = 'CNY',
  opts?: { showSign?: boolean; masked?: boolean }
): string {
  if (opts?.masked) return '••••••';
  const sym = CURRENCY_SYMBOLS[currency] || '¥';
  const zeroDec = currency === 'JPY' || currency === 'KRW';
  const absVal = (Math.abs(cents) / 100).toLocaleString('zh-CN', {
    minimumFractionDigits: zeroDec ? 0 : 2,
    maximumFractionDigits: zeroDec ? 0 : 2,
  });
  if (opts?.showSign) {
    return `${cents < 0 ? '-' : '+'}${sym}${absVal}`;
  }
  return `${cents < 0 ? '-' : ''}${sym}${absVal}`;
}

export function formatDateIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayIso(): string {
  return formatDateIso(new Date());
}

/** Returns Monday..Sunday range (ISO strings + Date objects) containing (year, month, day). */
export function getWeekRange(year: number, month: number, day: number): {
  start: Date;
  end: Date;
  startIso: string;
  endIso: string;
  days: Array<{ date: Date; iso: string; weekdayLabel: string }>;
} {
  const anchor = new Date(year, month - 1, day);
  const dow = (anchor.getDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - dow);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  const weekdayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const days = weekdayNames.map((weekdayLabel, idx) => {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + idx);
    return { date: dt, iso: formatDateIso(dt), weekdayLabel };
  });
  return {
    start,
    end,
    startIso: formatDateIso(start),
    endIso: formatDateIso(end),
    days,
  };
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = new Date(fromIso + 'T00:00:00').getTime();
  const b = new Date(toIso + 'T00:00:00').getTime();
  return Math.round((b - a) / 86400000);
}

export const PRESET_WALLPAPERS: Record<string, string> = {
  mesh1: 'linear-gradient(125deg, #0ea5e9, #6366f1, #ec4899)',
  mesh2: 'linear-gradient(135deg, #064e3b, #0f766e, #0284c7)',
  mesh3: 'linear-gradient(135deg, #fde68a, #fca5a5, #c4b5fd)',
};

// Local IndexedDB storage for custom uploaded wallpaper (stays on user's device, zero server disk cost)
const IDB_NAME = 'moneybook_local_prefs';
const IDB_STORE = 'kv';

function openPrefsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalWallpaper(value: { kind: 'preset' | 'image'; data: string } | null): Promise<boolean> {
  let db: IDBDatabase | null = null;
  try {
    db = await openPrefsDb();
    const opened = db;
    await new Promise<void>((resolve, reject) => {
      const tx = opened.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      if (value === null) {
        store.delete('wallpaper');
      } else {
        store.put(value, 'wallpaper');
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB 写入中止'));
    });
    return true;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

export async function loadLocalWallpaper(): Promise<{ kind: 'preset' | 'image'; data: string } | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openPrefsDb();
    const opened = db;
    return await new Promise((resolve) => {
      const tx = opened.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get('wallpaper');
      req.onsuccess = () => resolve((req.result as { kind: 'preset' | 'image'; data: string }) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}
