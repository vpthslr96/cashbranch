import { CurrencyCode, Locale, SimpleConfig } from '../types/finance';
import { addMonths, parseIsoDate } from './dateUtils';

const RU_MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'май',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export interface SimpleChartPoint {
  monthIndex: number;
  dateIso: string;
  label: string;
  baselineBalance: number;
  withPurchaseBalance: number;
}

export interface SimplePurchaseVerdict {
  status: 'ok' | 'tight' | 'shortfall';
  purchaseMonth: number;
  purchaseDateIso: string;
  balanceBefore: number;
  balanceAfter: number;
  minAfterPurchase: number;
  shortfallToBuffer: number;
  cashDeficit: number;
  safeMonthIndex: number | null;
  safeDateIso: string | null;
}

export interface SimpleGoalVerdict {
  targetAmount: number;
  progressPct: number;
  remaining: number;
  alreadyReached: boolean;
  monthsToGoal: number | null;
  reachedDateIso: string | null;
  monthsToGoalWithPurchase: number | null;
}

export interface SimpleSimulationResult {
  startBalance: number;
  foreignStashInBase: number;
  usdRate: number;
  monthlyNet: number;
  runwayMonths: number | null;
  endBaselineBalance: number;
  endWithPurchaseBalance: number;
  minBaselineBalance: number;
  firstNegativeMonth: number | null;
  points: SimpleChartPoint[];
  purchaseVerdict: SimplePurchaseVerdict | null;
  goalVerdict: SimpleGoalVerdict | null;
}

function formatMonthLabel(monthIndex: number, dateIso: string, locale: Locale): string {
  if (monthIndex === 0) {
    return locale === 'en' ? 'Now' : 'Сейчас';
  }
  const { year, month } = parseIsoDate(dateIso);
  const names = locale === 'en' ? EN_MONTHS_SHORT : RU_MONTHS_SHORT;
  const shortMonth = names[month - 1] ?? '';
  return `${shortMonth} ${String(year).slice(-2)}`;
}

export function simulateSimplePlan(
  config: SimpleConfig,
  baseCurrency: CurrencyCode,
  fxRates: Record<string, number>,
  todayIso: string,
  locale: Locale = 'ru',
): SimpleSimulationResult {
  const currentCash = Math.max(0, Number.isFinite(config.currentCash) ? config.currentCash : 0);
  const foreignStashUsd = Math.max(
    0,
    Number.isFinite(config.foreignStashUsd) ? config.foreignStashUsd : 0,
  );
  const monthlyIncome = Math.max(
    0,
    Number.isFinite(config.monthlyIncome) ? config.monthlyIncome : 0,
  );
  const monthlyExpense = Math.max(
    0,
    Number.isFinite(config.monthlyExpense) ? config.monthlyExpense : 0,
  );
  const safetyBuffer = Math.max(
    0,
    Number.isFinite(config.safetyBuffer) ? config.safetyBuffer : 0,
  );
  const horizonMonths = Math.max(1, config.horizonMonths || 12);

  const usdRate = baseCurrency === 'USD' ? 0 : Math.max(0, fxRates['USD'] ?? 3.25);
  const foreignStashInBase =
    baseCurrency === 'USD' ? 0 : Math.round(foreignStashUsd * usdRate);
  const startBalance = Math.round(currentCash + foreignStashInBase);
  const monthlyNet = Math.round(monthlyIncome - monthlyExpense);
  const runwayMonths =
    monthlyExpense > 0 ? Math.round((startBalance / monthlyExpense) * 10) / 10 : null;

  const purchaseAmount = Math.max(
    0,
    Number.isFinite(config.purchaseAmount) ? config.purchaseAmount : 0,
  );
  const purchaseMonth = Math.min(
    horizonMonths,
    Math.max(0, Math.round(config.purchaseInMonths || 0)),
  );

  const points: SimpleChartPoint[] = [];
  let minBaselineBalance = startBalance;
  let firstNegativeMonth: number | null = startBalance < 0 ? 0 : null;

  for (let m = 0; m <= horizonMonths; m++) {
    const dateIso = addMonths(todayIso, m);
    const baselineBalance = Math.round(startBalance + monthlyNet * m);
    const withPurchaseBalance =
      purchaseAmount > 0 && m >= purchaseMonth
        ? Math.round(baselineBalance - purchaseAmount)
        : baselineBalance;

    if (baselineBalance < minBaselineBalance) {
      minBaselineBalance = baselineBalance;
    }
    if (firstNegativeMonth === null && baselineBalance < 0) {
      firstNegativeMonth = m;
    }

    points.push({
      monthIndex: m,
      dateIso,
      label: formatMonthLabel(m, dateIso, locale),
      baselineBalance,
      withPurchaseBalance,
    });
  }

  const endPoint = points[points.length - 1];
  const endBaselineBalance = endPoint.baselineBalance;
  const endWithPurchaseBalance = endPoint.withPurchaseBalance;

  let purchaseVerdict: SimplePurchaseVerdict | null = null;
  if (purchaseAmount > 0) {
    const pPoint = points[purchaseMonth];
    const balanceBefore = pPoint.baselineBalance;
    const balanceAfter = pPoint.withPurchaseBalance;

    let minAfterPurchase = balanceAfter;
    for (let m = purchaseMonth; m <= horizonMonths; m++) {
      if (points[m].withPurchaseBalance < minAfterPurchase) {
        minAfterPurchase = points[m].withPurchaseBalance;
      }
    }

    const status: SimplePurchaseVerdict['status'] =
      balanceAfter < 0 || minAfterPurchase < 0
        ? 'shortfall'
        : balanceAfter < safetyBuffer || minAfterPurchase < safetyBuffer
          ? 'tight'
          : 'ok';

    const shortfallToBuffer = Math.max(0, safetyBuffer - minAfterPurchase);
    const cashDeficit = Math.max(0, -minAfterPurchase);

    let safeMonthIndex: number | null = null;
    for (let m = 0; m <= 120; m++) {
      const bal = startBalance + monthlyNet * m - purchaseAmount;
      if (bal >= safetyBuffer && (monthlyNet >= 0 || m === 0)) {
        safeMonthIndex = m;
        break;
      }
    }

    purchaseVerdict = {
      status,
      purchaseMonth,
      purchaseDateIso: pPoint.dateIso,
      balanceBefore,
      balanceAfter,
      minAfterPurchase,
      shortfallToBuffer,
      cashDeficit,
      safeMonthIndex,
      safeDateIso: safeMonthIndex !== null ? addMonths(todayIso, safeMonthIndex) : null,
    };
  }

  const goalAmount = Math.max(0, Number.isFinite(config.goalAmount) ? config.goalAmount : 0);
  let goalVerdict: SimpleGoalVerdict | null = null;
  if (goalAmount > 0) {
    const alreadyReached = startBalance >= goalAmount;
    const remaining = Math.max(0, goalAmount - startBalance);
    const progressPct = Math.min(100, Math.round((startBalance / goalAmount) * 100));
    const monthsToGoal = alreadyReached
      ? 0
      : monthlyNet > 0
        ? Math.ceil(remaining / monthlyNet)
        : null;

    let monthsToGoalWithPurchase: number | null = monthsToGoal;
    if (purchaseAmount > 0) {
      monthsToGoalWithPurchase = null;
      for (let m = 0; m <= 120; m++) {
        const bal =
          startBalance + monthlyNet * m - (m >= purchaseMonth ? purchaseAmount : 0);
        if (bal >= goalAmount) {
          monthsToGoalWithPurchase = m;
          break;
        }
      }
    }

    goalVerdict = {
      targetAmount: goalAmount,
      progressPct,
      remaining,
      alreadyReached,
      monthsToGoal,
      reachedDateIso: monthsToGoal !== null ? addMonths(todayIso, monthsToGoal) : null,
      monthsToGoalWithPurchase,
    };
  }

  return {
    startBalance,
    foreignStashInBase,
    usdRate,
    monthlyNet,
    runwayMonths,
    endBaselineBalance,
    endWithPurchaseBalance,
    minBaselineBalance,
    firstNegativeMonth,
    points,
    purchaseVerdict,
    goalVerdict,
  };
}
