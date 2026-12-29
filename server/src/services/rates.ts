import { getDb } from '../db/connection.js';
import { DEFAULT_RATES_TO_CNY, type CurrencyCode, type FxRateMap } from '../../../shared/types.js';

export function getCachedFxRates(): FxRateMap {
  const db = getDb();
  const rows = db.prepare('SELECT currency, rate_to_cny, source, updated_at FROM fx_rates').all() as Array<{
    currency: string;
    rate_to_cny: number;
    source: string;
    updated_at: string;
  }>;

  const rates: Record<CurrencyCode, number> = { ...DEFAULT_RATES_TO_CNY };
  let updatedAt = new Date().toISOString();
  let source = 'default';

  for (const r of rows) {
    if (r.currency in rates && Number.isFinite(r.rate_to_cny) && r.rate_to_cny > 0) {
      rates[r.currency as CurrencyCode] = Number(r.rate_to_cny);
      if (r.currency === 'USD') {
        updatedAt = r.updated_at;
        source = r.source;
      }
    }
  }
  return { rates, updatedAt, source };
}

export function getRateToBase(currency: CurrencyCode): number {
  if (currency === 'CNY') return 1;
  const map = getCachedFxRates();
  return map.rates[currency] || DEFAULT_RATES_TO_CNY[currency] || 1;
}

export async function refreshFxRatesFromPublicApi(): Promise<{ ok: boolean; updated: boolean; error?: string }> {
  try {
    // Free, no-key ECB/Frankfurter API for all 6 fiat foreign currencies -> CNY
    const symbols = ['USD', 'EUR', 'JPY', 'HKD', 'GBP', 'KRW'] as const;
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=CNY&symbols=${symbols.join(',')}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return { ok: false, updated: false, error: `HTTP ${res.status}` };
    }
    const json = (await res.json()) as { rates?: Record<string, number> };
    const usdPerCny = json.rates?.USD;
    if (!usdPerCny || usdPerCny <= 0) {
      return { ok: false, updated: false, error: '返回汇率字段缺失' };
    }

    const now = new Date().toISOString();
    const db = getDb();
    const upsert = db.prepare(`
      INSERT INTO fx_rates (currency, rate_to_cny, source, updated_at)
      VALUES (?, ?, 'frankfurter', ?)
      ON CONFLICT(currency) DO UPDATE SET rate_to_cny = excluded.rate_to_cny, source = excluded.source, updated_at = excluded.updated_at
    `);
    upsert.run('CNY', 1, now);
    for (const code of symbols) {
      const perCny = json.rates?.[code];
      if (perCny && Number.isFinite(perCny) && perCny > 0) {
        const rateToCny = Number((1 / perCny).toFixed(6));
        upsert.run(code, rateToCny, now);
      }
    }
    const usdToCny = Number((1 / usdPerCny).toFixed(4));
    const usdtToCny = Number((usdToCny + 0.01).toFixed(4)); // USDT pegged closely to USD
    upsert.run('USDT', usdtToCny, now);

    return { ok: true, updated: true };
  } catch (err) {
    return { ok: false, updated: false, error: err instanceof Error ? err.message : '拉取汇率失败' };
  }
}
