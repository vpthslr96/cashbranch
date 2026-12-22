import { Account, CurrencyCode, CurrencyExposure } from '../types/finance';

export function convertToBase(
  amount: number,
  currency: CurrencyCode,
  baseCurrency: CurrencyCode,
  fxRates: Record<string, number>,
  fxShockPct: number = 0,
): number {
  if (currency === baseCurrency) {
    return amount;
  }
  const rate = fxRates[currency] ?? 1;
  const shockMultiplier = 1 + fxShockPct / 100;
  return amount * rate * shockMultiplier;
}

export function rebaseFxRates(
  fxRates: Record<string, number>,
  oldBase: CurrencyCode,
  newBase: CurrencyCode,
): Record<string, number> {
  if (oldBase === newBase) {
    return { ...fxRates, [newBase]: 1 };
  }
  const oldBasePerNewBase = fxRates[newBase];
  if (!oldBasePerNewBase || oldBasePerNewBase <= 0) {
    return { ...fxRates, [newBase]: 1 };
  }
  const next: Record<string, number> = {};
  for (const [code, rate] of Object.entries(fxRates)) {
    if (code === newBase) {
      next[code] = 1;
    } else if (code === oldBase) {
      next[code] = Number((1 / oldBasePerNewBase).toFixed(6));
    } else {
      next[code] = Number((rate / oldBasePerNewBase).toFixed(6));
    }
  }
  next[newBase] = 1;
  return next;
}

export function computeCurrencyExposure(
  accounts: Account[],
  baseCurrency: CurrencyCode,
  fxRates: Record<string, number>,
  fxShockPct: number = 0,
): CurrencyExposure[] {
  const byCurrency = new Map<CurrencyCode, { nativeAmount: number; baseAmount: number }>();

  for (const acc of accounts) {
    if (!acc.isLiquid || acc.type === 'credit' || acc.balance <= 0) continue;
    const baseVal = convertToBase(acc.balance, acc.currency, baseCurrency, fxRates, fxShockPct);
    const existing = byCurrency.get(acc.currency) ?? { nativeAmount: 0, baseAmount: 0 };
    byCurrency.set(acc.currency, {
      nativeAmount: existing.nativeAmount + acc.balance,
      baseAmount: existing.baseAmount + baseVal,
    });
  }

  const totalBase = Array.from(byCurrency.values()).reduce((sum, v) => sum + v.baseAmount, 0);
  if (totalBase <= 0) return [];

  const sorted = Array.from(byCurrency.entries())
    .map(([currency, val]) => {
      const sharePct = (val.baseAmount / totalBase) * 100;
      return {
        currency,
        nativeAmount: val.nativeAmount,
        baseAmount: val.baseAmount,
        sharePct,
        displayPct: Math.floor(sharePct),
        remainder: sharePct - Math.floor(sharePct),
      };
    })
    .sort((a, b) => b.baseAmount - a.baseAmount);

  // Largest-remainder method so integer displayPct always sums to 100
  const floorSum = sorted.reduce((s, item) => s + item.displayPct, 0);
  const diff = 100 - floorSum;
  if (diff > 0) {
    const byRemainder = [...sorted].sort((a, b) => b.remainder - a.remainder);
    for (let i = 0; i < diff && i < byRemainder.length; i++) {
      byRemainder[i].displayPct += 1;
    }
  }

  return sorted.map(({ remainder: _rem, ...rest }) => rest);
}

export async function fetchLiveFxRates(
  baseCurrency: CurrencyCode,
  existingCurrencies: CurrencyCode[],
): Promise<Record<string, number>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const queryBase = baseCurrency === 'USDT' ? 'USD' : baseCurrency;
    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(queryBase)}`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };
    if (json.result !== 'success' || !json.rates) {
      throw new Error('Некорректный ответ API курсов');
    }

    const updated: Record<string, number> = { [baseCurrency]: 1 };
    for (const code of existingCurrencies) {
      if (code === baseCurrency) {
        updated[code] = 1;
        continue;
      }
      const lookupCode = code === 'USDT' ? 'USD' : code;
      const apiRate = json.rates[lookupCode];
      if (typeof apiRate === 'number' && apiRate > 0) {
        updated[code] = Number((1 / apiRate).toFixed(4));
      }
    }
    return updated;
  } finally {
    clearTimeout(timeoutId);
  }
}
