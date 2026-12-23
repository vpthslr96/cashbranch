import {
  CurrencyCode,
  FlowCategory,
  FlowKind,
  RecurrenceFrequency,
  RecurringFlow,
} from '../types/finance';
import { convertToBase } from './currency';
import { diffDays, getDayOfWeek, parseIsoDate } from './dateUtils';
import { RawTransaction } from './statementParser';

export interface RecurringCandidate {
  id: string;
  merchantKey: string;
  name: string;
  kind: FlowKind;
  category: FlowCategory;
  amount: number;
  currency: CurrencyCode;
  frequency: RecurrenceFrequency;
  dayOfMonth?: number;
  dayOfWeek?: number;
  occurrences: number;
  avgIntervalDays: number;
  confidence: 'high' | 'medium';
  essential: boolean;
  alreadyExists: boolean;
}

export interface LivingBufferEstimate {
  periodDays: number;
  totalEverydayExpense: number;
  weeklyAverage: number;
  monthlyAverage: number;
  transactionCount: number;
  topMerchants: { name: string; total: number; count: number }[];
}

export interface CategoryBreakdownItem {
  category: FlowCategory;
  total: number;
  count: number;
  sharePct: number;
}

export interface StatementAnalysis {
  transactions: RawTransaction[];
  dateFrom: string | null;
  dateTo: string | null;
  totalIncome: number;
  totalExpense: number;
  transferCount: number;
  detectedEndingBalance: {
    amount: number;
    currency: CurrencyCode;
    date: string;
  } | null;
  recurringCandidates: RecurringCandidate[];
  livingBuffer: LivingBufferEstimate;
  categoryBreakdown: CategoryBreakdownItem[];
}

const BOILERPLATE_PATTERNS: RegExp[] = [
  /^\d{8}\s*/g,
  /(?<![\p{L}\p{N}])оплата\s+товаров\s+и\s+услуг(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])оплата\s+товаров\/услуг(?![\p{L}\p{N}])/giu,
  /покупка\s*товара\s*\/\s*получение\s*услуг/giu,
  /поступление\s+средств/giu,
  /[cс]писание\s+перевода[\\/]выплата/giu,
  /(?<![\p{L}\p{N}])online\s+service(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])безналичная\s+оплата(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])оплата\s+по\s+карте(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])операция\s+по\s+карте(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])списание\s+со\s+сч[её]та(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])списание\s+по\s+карте(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])покупка\s+в\s+торгово-сервисной\s+сети(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])расч[её]т\s+в\s+тсп(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])оплата\s+в\s+сети\s+интернет(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])плат[её]ж\s+в\s+системе\s+ерип(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])система\s+расч[её]т(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])зачисление\s+на\s+сч[её]т(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])безналичное\s+зачисление(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])место\s+проведения(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])назначение\s+платежа(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])контрагент(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])получатель(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])тип\s+операции(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])категория(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])(card\s+payment|retail\s+purchase|pos\s+purchase|purchase)(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])mcc\s*\d{4}(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])(gorod\s*minsk|g\.\s*minsk|minskiy\s*r-n|mn\s*fanipol|fanipol|mountain\s*view|minsk|blr|belarus|минск|беларусь)(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])согл\.?\s*дог\.?.*$/giu,
  /(?<![\p{L}\p{N}])плпр\s*no\s*\d+.*$/giu,
  /(?<![\p{L}\p{N}])список\s*no\s*\d+.*$/giu,
  /(?<![\p{L}\p{N}])на\s+основании\s+эл\.\s*с\s*ооб\s*щ\.?.*$/giu,
  /(?<![\p{L}\p{N}])эл\.\s*с\s*ооб\s*щ\.?.*$/giu,
  /(?<![\p{L}\p{N}])через\s+ак(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])(январ[ья]|феврал[ья]|март[а]?|апрел[ья]|ма[йя]|июн[ья]|июл[ья]|август[а]?|сентябр[ья]|октябр[ья]|ноябр[ья]|декабр[ья])(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])20\d{2}(?![\p{L}\p{N}])/giu,
];

export function stripBankBoilerplate(raw: string): string {
  let current = raw;
  for (const pat of BOILERPLATE_PATTERNS) {
    const candidate = current.replace(pat, ' ').replace(/\s+/g, ' ').trim();
    if ((candidate.match(/\p{L}/gu)?.length ?? 0) >= 2) {
      current = candidate;
    }
  }
  return current;
}

export function normalizeMerchant(raw: string): string {
  let s = stripBankBoilerplate(raw).toLowerCase();
  // Strip card masks like ****1234, xx1234, *1234
  s = s.replace(/(\*{2,}|xx+|#)\s*\d{4}\b/gi, ' ');
  s = s.replace(/\*\d{4}\b/g, ' ');
  // Strip long auth/transaction IDs (6+ digits)
  s = s.replace(/\b\d{6,}\b/g, ' ');
  // Strip dates & times
  s = s.replace(/\b\d{2}[.\-/]\d{2}[.\-/]\d{2,4}\b/g, ' ');
  s = s.replace(/\b\d{2}:\d{2}(?::\d{2})?\b/g, ' ');
  // Strip currency codes
  s = s.replace(/\b(byn|usd|eur|rub|rur|usdt|br)\b/gi, ' ');
  // Strip punctuation
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim() || 'операция';
}

function toDisplayTitle(raw: string): string {
  const norm = normalizeMerchant(raw);
  const words = norm.split(' ').slice(0, 6);
  return words
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

const INTERNAL_TRANSFER_RE =
  /(перевод между счетами|между своими|own account|перевод на копилку|пополнение с карты|перевод со счёта|transfer between|в\s+рамках\s+одного\s+фл)/i;

export function isInternalTransfer(description: string): boolean {
  return INTERNAL_TRANSFER_RE.test(description);
}

export function guessCategory(
  name: string,
  kind: FlowKind,
): { category: FlowCategory; essential: boolean } {
  const low = name.toLowerCase();
  if (kind === 'income') {
    if (/(зарплат|аванс|salary|payroll|оклад)/i.test(low)) {
      return { category: 'salary', essential: true };
    }
    if (/(фриланс|freelance|upwork|контракт|проект)/i.test(low)) {
      return { category: 'freelance', essential: true };
    }
    return { category: 'other', essential: true };
  }

  if (/(аренд|rent|жкх|коммунал|ерип|электро|водоканал|мингаз|вода|интернет|белтелеком|мтс|а1|life|связь|жиль|квартплат)/i.test(low)) {
    return { category: 'housing', essential: true };
  }
  if (/(кредит|рассроч|халва|черепаха|ипотек|овердрафт|loan|mortgage|долг|погашени[яе]\s+кредита)/i.test(low)) {
    return { category: 'debt', essential: true };
  }
  if (
    /(netflix|spotify|youtube|yandex|яндекс плюс|кинопоиск|ivi|okko|apple|icloud|google|chatgpt|openai|cursor|claude|подписк|subscription|patreon|twitch|telegram)/i.test(
      low,
    )
  ) {
    return { category: 'subscription', essential: false };
  }
  if (
    /(евроопт|evroopt|гиппо|корона|соседи|санта|грин|green|виталюр|алми|пятёрочк|магнит|вкусвилл|ozon|wildberries|wb|21vek|emall|такси|uber|bolt|кофейн|кафе|ресторан|kfc|burger|mak|додо|аптек)/i.test(
      low,
    )
  ) {
    return { category: 'living', essential: true };
  }
  return { category: 'living', essential: true };
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function modeNumber(nums: number[]): number | undefined {
  if (nums.length === 0) return undefined;
  const counts = new Map<number, number>();
  for (const n of nums) {
    counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  let best = nums[0];
  let bestCount = -1;
  for (const [val, cnt] of counts.entries()) {
    if (cnt > bestCount) {
      best = val;
      bestCount = cnt;
    }
  }
  return best;
}

export function analyzeStatement(
  rawTransactions: RawTransaction[],
  existingFlows: RecurringFlow[],
  baseCurrency: CurrencyCode,
  fxRates: Record<string, number>,
  fallbackEndingBalance?: { amount: number; currency: CurrencyCode; date?: string } | null,
): StatementAnalysis {
  if (rawTransactions.length === 0) {
    return {
      transactions: [],
      dateFrom: null,
      dateTo: null,
      totalIncome: 0,
      totalExpense: 0,
      transferCount: 0,
      detectedEndingBalance: null,
      recurringCandidates: [],
      livingBuffer: {
        periodDays: 0,
        totalEverydayExpense: 0,
        weeklyAverage: 0,
        monthlyAverage: 0,
        transactionCount: 0,
        topMerchants: [],
      },
      categoryBreakdown: [],
    };
  }

  // Detect original statement ordering to disambiguate ending balance on same latest date
  const isDescending =
    rawTransactions.length >= 2 &&
    rawTransactions[0].date > rawTransactions[rawTransactions.length - 1].date;

  const sorted = [...rawTransactions].sort((a, b) => a.date.localeCompare(b.date));
  const dateFrom = sorted[0].date;
  const dateTo = sorted[sorted.length - 1].date;

  // Find ending balance from chronologically latest date with balanceAfter
  let detectedEndingBalance: StatementAnalysis['detectedEndingBalance'] = null;
  const latestCandidates = rawTransactions.filter(
    (t) => t.date === dateTo && t.balanceAfter !== undefined,
  );
  if (latestCandidates.length > 0) {
    const chosen = isDescending
      ? latestCandidates[0]
      : latestCandidates[latestCandidates.length - 1];
    detectedEndingBalance = {
      amount: chosen.balanceAfter!,
      currency: chosen.currency,
      date: chosen.date,
    };
  } else {
    // Fallback to latest transaction overall that has balanceAfter
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (sorted[i].balanceAfter !== undefined) {
        detectedEndingBalance = {
          amount: sorted[i].balanceAfter!,
          currency: sorted[i].currency,
          date: sorted[i].date,
        };
        break;
      }
    }
  }
  if (!detectedEndingBalance && fallbackEndingBalance) {
    detectedEndingBalance = {
      amount: fallbackEndingBalance.amount,
      currency: fallbackEndingBalance.currency,
      date: fallbackEndingBalance.date ?? dateTo,
    };
  }

  let totalIncome = 0;
  let totalExpense = 0;
  let transferCount = 0;

  const nonTransferTxs: RawTransaction[] = [];
  for (const tx of sorted) {
    if (isInternalTransfer(tx.description)) {
      transferCount++;
      continue;
    }
    nonTransferTxs.push(tx);
    const baseAmt = convertToBase(Math.abs(tx.amount), tx.currency, baseCurrency, fxRates);
    if (tx.amount > 0) {
      totalIncome += baseAmt;
    } else {
      totalExpense += baseAmt;
    }
  }

  // Group by normalized merchant + kind
  const groups = new Map<string, { key: string; kind: FlowKind; txs: RawTransaction[] }>();
  for (const tx of nonTransferTxs) {
    const labelSource = tx.merchantRaw || tx.description;
    const key = normalizeMerchant(labelSource);
    const kind: FlowKind = tx.amount > 0 ? 'income' : 'expense';
    const gKey = `${kind}::${key}`;
    const existing = groups.get(gKey);
    if (existing) {
      existing.txs.push(tx);
    } else {
      groups.set(gKey, { key, kind, txs: [tx] });
    }
  }

  const recurringTxIds = new Set<string>();
  const recurringCandidates: RecurringCandidate[] = [];

  for (const group of groups.values()) {
    if (group.txs.length < 2) continue;
    if (!/\p{L}/u.test(group.key)) continue;

    const spanDays = diffDays(group.txs[0].date, group.txs[group.txs.length - 1].date);
    if (spanDays < 5) continue;

    const intervals: number[] = [];
    for (let i = 1; i < group.txs.length; i++) {
      const d = diffDays(group.txs[i - 1].date, group.txs[i].date);
      if (d > 0) intervals.push(d);
    }
    if (intervals.length === 0) continue;

    const medInterval = median(intervals);
    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;

    const absAmounts = group.txs.map((t) => Math.abs(t.amount));
    const medAmount = median(absAmounts);
    const maxDev =
      medAmount > 0
        ? Math.max(...absAmounts.map((a) => Math.abs(a - medAmount) / medAmount))
        : 0;

    let frequency: RecurrenceFrequency | null = null;
    if (medInterval >= 5 && medInterval <= 9) {
      frequency = 'weekly';
    } else if (medInterval >= 11 && medInterval <= 17) {
      frequency = 'biweekly';
    } else if (medInterval >= 24 && medInterval <= 36) {
      frequency = 'monthly';
    } else if (medInterval >= 20 && maxDev <= 0.15) {
      frequency = 'monthly';
    }

    if (!frequency) continue;

    const displayName = toDisplayTitle(group.txs[0].merchantRaw || group.txs[0].description);
    const { category, essential } = guessCategory(displayName, group.kind);

    // Variable everyday stores (e.g. supermarkets with 18 Br, 145 Br, 62 Br) belong in livingBuffer, not fixed recurring flows
    if (group.kind === 'expense' && category === 'living' && maxDev > 0.35) {
      continue;
    }

    const currency = group.txs[0].currency;

    const daysOfMonth = group.txs.map((t) => parseIsoDate(t.date).day);
    const daysOfWeek = group.txs.map((t) => getDayOfWeek(t.date));

    const confidence: 'high' | 'medium' =
      group.txs.length >= 3 || maxDev <= 0.05 ? 'high' : 'medium';

    const alreadyExists = existingFlows.some((ef) => {
      if (ef.kind !== group.kind || ef.currency !== currency) return false;
      const efNorm = ef.name.toLowerCase();
      const nameMatch =
        efNorm.includes(group.key.split(' ')[0] ?? '') ||
        group.key.includes(efNorm.split(' ')[0] ?? '');
      const amtClose =
        ef.amount > 0 && Math.abs(ef.amount - medAmount) / Math.max(ef.amount, medAmount) <= 0.15;
      return nameMatch || (ef.category === category && amtClose);
    });

    for (const tx of group.txs) {
      recurringTxIds.add(tx.id);
    }

    recurringCandidates.push({
      id: `cand-${group.kind}-${group.key.replace(/\s+/g, '-')}`,
      merchantKey: group.key,
      name: displayName,
      kind: group.kind,
      category,
      amount: Math.round(medAmount * 100) / 100,
      currency,
      frequency,
      dayOfMonth: frequency === 'monthly' ? modeNumber(daysOfMonth) : undefined,
      dayOfWeek: frequency === 'weekly' ? modeNumber(daysOfWeek) : undefined,
      occurrences: group.txs.length,
      avgIntervalDays: Math.round(avgInterval),
      confidence,
      essential,
      alreadyExists,
    });
  }

  recurringCandidates.sort((a, b) => {
    if (a.confidence !== b.confidence) return a.confidence === 'high' ? -1 : 1;
    return b.amount - a.amount;
  });

  // Living buffer from non-recurring everyday expenses
  const everydayExpenses = nonTransferTxs.filter(
    (t) => t.amount < 0 && !recurringTxIds.has(t.id),
  );
  let totalEverydayExpense = 0;
  const merchantTotals = new Map<string, { name: string; total: number; count: number }>();

  for (const tx of everydayExpenses) {
    const baseAmt = convertToBase(Math.abs(tx.amount), tx.currency, baseCurrency, fxRates);
    totalEverydayExpense += baseAmt;
    const labelSource = tx.merchantRaw || tx.description;
    const key = normalizeMerchant(labelSource);
    const existing = merchantTotals.get(key);
    if (existing) {
      existing.total += baseAmt;
      existing.count += 1;
    } else {
      merchantTotals.set(key, {
        name: toDisplayTitle(labelSource),
        total: baseAmt,
        count: 1,
      });
    }
  }

  // Category breakdown across all non-transfer expenses
  const categoryMap = new Map<FlowCategory, { total: number; count: number }>();
  for (const tx of nonTransferTxs) {
    if (tx.amount >= 0) continue;
    const baseAmt = convertToBase(Math.abs(tx.amount), tx.currency, baseCurrency, fxRates);
    const labelSource = tx.merchantRaw || tx.description;
    const { category } = guessCategory(normalizeMerchant(labelSource), 'expense');
    const prev = categoryMap.get(category) ?? { total: 0, count: 0 };
    categoryMap.set(category, { total: prev.total + baseAmt, count: prev.count + 1 });
  }
  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(categoryMap.entries())
    .map(([category, val]) => ({
      category,
      total: Math.round(val.total),
      count: val.count,
      sharePct: totalExpense > 0 ? Math.round((val.total / totalExpense) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const periodDays = Math.max(7, diffDays(dateFrom, dateTo) + 1);
  const weeklyAverage = (totalEverydayExpense / periodDays) * 7;
  const monthlyAverage = (totalEverydayExpense / periodDays) * 30.4375;

  const topMerchants = Array.from(merchantTotals.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 5)
    .map((m) => ({ ...m, total: Math.round(m.total) }));

  return {
    transactions: sorted,
    dateFrom,
    dateTo,
    totalIncome,
    totalExpense,
    transferCount,
    detectedEndingBalance,
    recurringCandidates,
    livingBuffer: {
      periodDays,
      totalEverydayExpense,
      weeklyAverage,
      monthlyAverage,
      transactionCount: everydayExpenses.length,
      topMerchants,
    },
    categoryBreakdown,
  };
}
