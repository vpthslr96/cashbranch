import {
  ChartEventMarker,
  ChartPoint,
  CompareChartPoint,
  DailySnapshot,
  DayEventItem,
  FinanceData,
  FxImpactSummary,
  GoalProgress,
  HorizonKey,
  LedgerEntry,
  OneTimeEvent,
  RecurringFlow,
  Scenario,
  ScenarioComparison,
  SimulationResult,
} from '../types/finance';
import { convertToBase, computeCurrencyExposure } from './currency';
import {
  addDays,
  daysInMonth,
  diffDays,
  getDayOfWeek,
  parseIsoDate,
} from './dateUtils';

export const HORIZON_DAYS: Record<HorizonKey, number> = {
  '3m': 90,
  '1y': 365,
  '2y': 730,
  '5y': 1825,
  '10y': 3650,
};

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

export function formatShortRuDate(iso: string, includeYear: boolean = false): string {
  const { year, month, day } = parseIsoDate(iso);
  const m = RU_MONTHS_SHORT[month - 1] ?? '';
  return includeYear ? `${day} ${m} ${String(year).slice(-2)}` : `${day} ${m}`;
}

export function doesFlowOccurOnDate(flow: RecurringFlow, dateIso: string): boolean {
  if (dateIso < flow.startDate) return false;
  if (flow.endDate && dateIso > flow.endDate) return false;

  const start = parseIsoDate(flow.startDate);
  const curr = parseIsoDate(dateIso);

  switch (flow.frequency) {
    case 'daily':
      return true;
    case 'weekly': {
      const targetDow = flow.dayOfWeek ?? getDayOfWeek(flow.startDate);
      return getDayOfWeek(dateIso) === targetDow;
    }
    case 'biweekly': {
      const delta = diffDays(flow.startDate, dateIso);
      return delta >= 0 && delta % 14 === 0;
    }
    case 'monthly': {
      const targetDay = flow.dayOfMonth ?? start.day;
      const clamped = Math.min(targetDay, daysInMonth(curr.year, curr.month));
      return curr.day === clamped;
    }
    case 'quarterly': {
      const monthsSinceStart = (curr.year - start.year) * 12 + (curr.month - start.month);
      if (monthsSinceStart < 0 || monthsSinceStart % 3 !== 0) return false;
      const targetDay = flow.dayOfMonth ?? start.day;
      const clamped = Math.min(targetDay, daysInMonth(curr.year, curr.month));
      return curr.day === clamped;
    }
    case 'yearly': {
      const targetMonth = flow.monthOfYear ?? start.month;
      if (curr.month !== targetMonth) return false;
      const targetDay = flow.dayOfMonth ?? start.day;
      const clamped = Math.min(targetDay, daysInMonth(curr.year, curr.month));
      return curr.day === clamped;
    }
    default:
      return false;
  }
}

function estimateMonthlyMultiplier(freq: RecurringFlow['frequency']): number {
  switch (freq) {
    case 'daily':
      return 30.4375;
    case 'weekly':
      return 4.345;
    case 'biweekly':
      return 2.1725;
    case 'monthly':
      return 1;
    case 'quarterly':
      return 1 / 3;
    case 'yearly':
      return 1 / 12;
  }
}

function resolveScenarioFlows(data: FinanceData, scenario: Scenario): RecurringFlow[] {
  const disabledSet = new Set(scenario.overrides.disabledFlowIds);
  const amountOverrides = !scenario.isBase ? scenario.overrides.flowAmountOverrides : undefined;

  const baseFlows = data.recurringFlows
    .filter((f) => f.enabled && !disabledSet.has(f.id))
    .map((f) =>
      amountOverrides && amountOverrides[f.id] !== undefined
        ? { ...f, amount: amountOverrides[f.id] }
        : f,
    );
  const extraFlows = scenario.overrides.extraFlows.filter((f) => f.enabled);
  return [...baseFlows, ...extraFlows];
}

function resolveScenarioEvents(data: FinanceData, scenario: Scenario): OneTimeEvent[] {
  const disabledSet = new Set(scenario.overrides.disabledEventIds);
  const baseEvents = data.oneTimeEvents.filter(
    (e) => e.enabled && !disabledSet.has(e.id),
  );
  const extraEvents = scenario.overrides.extraEvents.filter((e) => e.enabled);
  return [...baseEvents, ...extraEvents];
}

function buildChartSeries(
  snapshots: DailySnapshot[],
  horizon: HorizonKey,
  minDayIndex: number,
  importantEventDays: Set<number>,
): ChartPoint[] {
  const totalDays = snapshots.length - 1;
  const includeYear = horizon === '2y' || horizon === '5y' || horizon === '10y';

  if (totalDays <= 180) {
    return snapshots.map((s) => ({
      dayIndex: s.dayIndex,
      date: s.date,
      label: formatShortRuDate(s.date, includeYear),
      liquidBalance: Math.round(s.liquidBalance),
      netWorth: Math.round(s.netWorth),
      events: s.events,
    }));
  }

  const targetPoints = 120;
  const step = Math.max(1, Math.floor(totalDays / targetPoints));

  const pickedIndices = new Set<number>([0, totalDays, minDayIndex]);
  for (let i = 0; i <= totalDays; i += step) {
    pickedIndices.add(i);
  }
  for (const d of importantEventDays) {
    if (d >= 0 && d <= totalDays) {
      pickedIndices.add(d);
    }
  }

  const sortedIndices = Array.from(pickedIndices).sort((a, b) => a - b);

  return sortedIndices.map((idx, pos) => {
    const s = snapshots[idx];
    // Aggregate events from previous picked index + 1 up to idx so tooltips stay rich
    const prevIdx = pos === 0 ? -1 : sortedIndices[pos - 1];
    const aggregatedEvents: DayEventItem[] = [];
    for (let k = prevIdx + 1; k <= idx; k++) {
      if (snapshots[k].events.length > 0) {
        for (const ev of snapshots[k].events) {
          if (aggregatedEvents.length < 6) {
            aggregatedEvents.push(ev);
          }
        }
      }
    }

    return {
      dayIndex: s.dayIndex,
      date: s.date,
      label: formatShortRuDate(s.date, includeYear),
      liquidBalance: Math.round(s.liquidBalance),
      netWorth: Math.round(s.netWorth),
      events: pos === 0 ? s.events : aggregatedEvents,
    };
  });
}

export interface SimulateOptions {
  skipFxBaseline?: boolean;
  overrideTotalDays?: number;
  includeDailyMap?: boolean;
}

export function simulateScenario(
  data: FinanceData,
  scenario: Scenario,
  todayIso: string,
  horizon: HorizonKey,
  options: SimulateOptions | boolean = {},
): SimulationResult {
  const opts: SimulateOptions =
    typeof options === 'boolean' ? { skipFxBaseline: options } : options;
  const { overrides } = scenario;
  const totalDays = opts.overrideTotalDays ?? HORIZON_DAYS[horizon];
  const includeYear = horizon === '2y' || horizon === '5y' || horizon === '10y';
  const flows = resolveScenarioFlows(data, scenario);
  const events = resolveScenarioEvents(data, scenario);

  let liquidBalance = 0;
  let investmentBalance = 0;
  let debtBalance = 0;
  let foreignLiquidBaseZeroShock = 0;
  let foreignLiquidBaseWithShock = 0;

  let liquidWeightedRateSum = 0;
  let invWeightedRateSum = 0;
  let debtWeightedRateSum = 0;

  for (const acc of data.accounts) {
    const baseVal = convertToBase(
      acc.balance,
      acc.currency,
      data.baseCurrency,
      data.fxRates,
      overrides.fxShockPct,
    );
    const rate = acc.annualRatePct ?? 0;

    if (acc.type === 'credit') {
      debtBalance += baseVal;
      debtWeightedRateSum += baseVal * rate;
    } else if (acc.isLiquid) {
      liquidBalance += baseVal;
      liquidWeightedRateSum += baseVal * rate;
      if (acc.currency !== data.baseCurrency) {
        foreignLiquidBaseWithShock += baseVal;
        foreignLiquidBaseZeroShock += convertToBase(
          acc.balance,
          acc.currency,
          data.baseCurrency,
          data.fxRates,
          0,
        );
      }
    } else {
      investmentBalance += baseVal;
      invWeightedRateSum += baseVal * rate;
    }
  }

  const avgLiquidApy =
    (liquidBalance > 0 ? liquidWeightedRateSum / liquidBalance : 0) +
    overrides.savingsYieldPct;
  const avgInvApy = investmentBalance > 0 ? invWeightedRateSum / investmentBalance : 0;
  const avgDebtApr = debtBalance > 0 ? debtWeightedRateSum / debtBalance : 0;

  const dailyLiquidRate = avgLiquidApy > -99 ? Math.pow(1 + avgLiquidApy / 100, 1 / 365) - 1 : 0;
  const dailyInvRate = avgInvApy > -99 ? Math.pow(1 + avgInvApy / 100, 1 / 365) - 1 : 0;
  const dailyDebtRate = avgDebtApr > 0 ? Math.pow(1 + avgDebtApr / 100, 1 / 365) - 1 : 0;

  const currentLiquid = liquidBalance;
  const currentDebt = debtBalance;
  const currentNetWorth = liquidBalance + investmentBalance - debtBalance;

  // Map one-time events by ISO date for O(1) lookup inside day loop
  const eventsByDate = new Map<string, OneTimeEvent[]>();
  const importantEventDays = new Set<number>();

  for (const ev of events) {
    const list = eventsByDate.get(ev.date) ?? [];
    list.push(ev);
    eventsByDate.set(ev.date, list);
    const dIdx = diffDays(todayIso, ev.date);
    if (dIdx >= 0 && dIdx <= totalDays) {
      importantEventDays.add(dIdx);
    }
  }

  const extraPurchaseDay =
    overrides.extraPurchaseAmount > 0 ? Math.max(0, Math.round(overrides.extraPurchaseInDays)) : -1;
  if (extraPurchaseDay >= 0 && extraPurchaseDay <= totalDays) {
    importantEventDays.add(extraPurchaseDay);
  }

  const pauseEndDay = Math.max(0, Math.round(overrides.incomePauseMonths * 30));

  const snapshots: DailySnapshot[] = [];
  const dailyMap: Record<string, { liquidBalance: number; netWorth: number }> | undefined =
    opts.includeDailyMap ? {} : undefined;
  const eventPostBalances: Record<string, number> = {};
  const eventMarkers: ChartEventMarker[] = [];
  const ledgerEntries: LedgerEntry[] = [];

  let cumulativeCashFlow = 0;
  let cumulativeInterest = 0;

  let minPoint = {
    dayIndex: 0,
    date: todayIso,
    liquidBalance,
  };
  let cashGapDate: string | null = liquidBalance < 0 ? todayIso : null;
  let bufferBreachDate: string | null = liquidBalance < data.safetyBuffer ? todayIso : null;

  const tacticalWindowDays = Math.min(totalDays, 365);
  let minLiquidInTacticalWindow = liquidBalance;

  for (let dayIndex = 0; dayIndex <= totalDays; dayIndex++) {
    const dateIso = dayIndex === 0 ? todayIso : addDays(todayIso, dayIndex);
    const yearsElapsed = dayIndex / 365;
    const dayEvents: DayEventItem[] = [];
    let dayNetChange = 0;

    // 1. Recurring flows (start from day 0? Day 0 represents today's remaining or scheduled flows if startDate <= today;
    // to avoid double-counting today's already calibrated balances, recurring flows fire for dayIndex >= 1,
    // while one-time events scheduled explicitly on todayIso also fire if dayIndex >= 0).
    if (dayIndex >= 1) {
      for (const flow of flows) {
        if (!doesFlowOccurOnDate(flow, dateIso)) continue;
        if (flow.kind === 'income' && dayIndex <= pauseEndDay) continue;

        let amount = convertToBase(
          flow.amount,
          flow.currency,
          data.baseCurrency,
          data.fxRates,
          overrides.fxShockPct,
        );

        if (flow.kind === 'income') {
          const growth = Math.pow(1 + (flow.annualGrowthPct ?? 0) / 100, yearsElapsed);
          amount = amount * growth * (1 + overrides.incomeDeltaPct / 100);
          liquidBalance += amount;
          dayNetChange += amount;
        } else {
          const annualEscalation = (flow.annualGrowthPct ?? 0) + overrides.inflationPct;
          const growth = Math.pow(1 + annualEscalation / 100, yearsElapsed);
          amount = amount * growth * (1 + overrides.expenseDeltaPct / 100);
          liquidBalance -= amount;
          dayNetChange -= amount;

          if (flow.category === 'debt' && debtBalance > 0) {
            debtBalance = Math.max(0, debtBalance - amount);
          }
        }

        dayEvents.push({
          name: flow.name,
          amount,
          kind: flow.kind,
        });
      }
    }

    // 2. One-time events on this date
    const matchingEvents = eventsByDate.get(dateIso);
    const pendingMarkers: { id: string; name: string; kind: 'income' | 'expense'; amountInBase: number }[] = [];
    if (matchingEvents) {
      for (const ev of matchingEvents) {
        let amount = convertToBase(
          ev.amount,
          ev.currency,
          data.baseCurrency,
          data.fxRates,
          overrides.fxShockPct,
        );
        if (ev.kind === 'expense' && yearsElapsed > 0.5 && overrides.inflationPct !== 0) {
          amount *= Math.pow(1 + overrides.inflationPct / 100, yearsElapsed);
        }

        if (ev.kind === 'income') {
          liquidBalance += amount;
          dayNetChange += amount;
        } else {
          liquidBalance -= amount;
          dayNetChange -= amount;
        }

        dayEvents.push({
          name: ev.name,
          amount,
          kind: ev.kind,
        });
        eventPostBalances[ev.id] = liquidBalance;
        pendingMarkers.push({
          id: ev.id,
          name: ev.name,
          kind: ev.kind,
          amountInBase: amount,
        });
      }
    }

    // 3. Quick "What-If" extra purchase
    if (dayIndex === extraPurchaseDay && overrides.extraPurchaseAmount > 0) {
      const amt = overrides.extraPurchaseAmount;
      liquidBalance -= amt;
      dayNetChange -= amt;
      dayEvents.push({
        name: 'Тестовая покупка (Что если)',
        amount: amt,
        kind: 'expense',
      });
    }

    cumulativeCashFlow += dayNetChange;

    // 4. Daily interest / investment compounding (for dayIndex >= 1)
    if (dayIndex >= 1) {
      if (liquidBalance > 0 && dailyLiquidRate !== 0) {
        const interest = liquidBalance * dailyLiquidRate;
        liquidBalance += interest;
        cumulativeInterest += interest;
      }
      if (investmentBalance > 0 && dailyInvRate !== 0) {
        const interest = investmentBalance * dailyInvRate;
        investmentBalance += interest;
        cumulativeInterest += interest;
      }
      if (debtBalance > 0 && dailyDebtRate > 0) {
        debtBalance *= 1 + dailyDebtRate;
      }
    }

    const netWorth = liquidBalance + investmentBalance - debtBalance;

    for (const pm of pendingMarkers) {
      eventMarkers.push({
        id: pm.id,
        name: pm.name,
        date: dateIso,
        label: formatShortRuDate(dateIso, includeYear),
        kind: pm.kind,
        amountInBase: pm.amountInBase,
        liquidBalance: Math.round(liquidBalance),
        netWorth: Math.round(netWorth),
      });
    }

    if (liquidBalance < minPoint.liquidBalance) {
      minPoint = { dayIndex, date: dateIso, liquidBalance };
    }
    if (dayIndex <= tacticalWindowDays && liquidBalance < minLiquidInTacticalWindow) {
      minLiquidInTacticalWindow = liquidBalance;
    }
    if (cashGapDate === null && liquidBalance < 0) {
      cashGapDate = dateIso;
    }
    if (bufferBreachDate === null && liquidBalance < data.safetyBuffer) {
      bufferBreachDate = dateIso;
    }

    snapshots.push({
      dayIndex,
      date: dateIso,
      liquidBalance,
      investmentBalance,
      debtBalance,
      netWorth,
      netChange: dayNetChange,
      events: dayEvents,
    });

    if (dailyMap) {
      dailyMap[dateIso] = { liquidBalance, netWorth };
    }

    if (dayEvents.length > 0 && ledgerEntries.length < 60) {
      ledgerEntries.push({
        dayIndex,
        date: dateIso,
        liquidBalance,
        netWorth,
        netChange: dayNetChange,
        events: dayEvents,
      });
    }
  }

  // Monthly essential burn for Runway calculation
  let monthlyEssentialBurn = 0;
  for (const flow of flows) {
    if (flow.kind !== 'expense' || !flow.essential) continue;
    const baseAmount = convertToBase(
      flow.amount,
      flow.currency,
      data.baseCurrency,
      data.fxRates,
      overrides.fxShockPct,
    );
    monthlyEssentialBurn +=
      baseAmount * estimateMonthlyMultiplier(flow.frequency) * (1 + overrides.expenseDeltaPct / 100);
  }

  const runwayMonths =
    monthlyEssentialBurn > 0 ? Math.max(0, currentLiquid) / monthlyEssentialBurn : null;

  const safeToSpend = minLiquidInTacticalWindow - data.safetyBuffer;
  const lastSnap = snapshots[snapshots.length - 1];

  // Goal progress computation
  const goalProgress: GoalProgress[] = (data.goals ?? [])
    .filter((g) => g.enabled)
    .map((g) => {
      const targetInBase = convertToBase(
        g.targetAmount,
        g.currency,
        data.baseCurrency,
        data.fxRates,
        overrides.fxShockPct,
      );
      const currentProgressPct =
        targetInBase > 0 ? Math.min(100, Math.max(0, (currentLiquid / targetInBase) * 100)) : 100;
      const reachedSnap = snapshots.find((s) => s.liquidBalance >= targetInBase);
      const reachedDate = reachedSnap ? reachedSnap.date : null;
      const daysToGoal = reachedSnap ? reachedSnap.dayIndex : null;
      const onTrack = g.targetDate
        ? reachedDate !== null && reachedDate <= g.targetDate
        : null;

      return {
        goalId: g.id,
        name: g.name,
        targetInBase,
        currentProgressPct,
        reachedDate,
        daysToGoal,
        color: g.color,
        onTrack,
      };
    });

  // FX Impact summary
  let endFxEffect = 0;
  if (!opts.skipFxBaseline && overrides.fxShockPct !== 0) {
    const zeroShockScenario: Scenario = {
      ...scenario,
      overrides: {
        ...overrides,
        fxShockPct: 0,
      },
    };
    const zeroShockSim = simulateScenario(data, zeroShockScenario, todayIso, horizon, {
      skipFxBaseline: true,
    });
    endFxEffect = lastSnap.liquidBalance - zeroShockSim.endLiquid;
  }

  const fxImpact: FxImpactSummary = {
    immediateFxEffect: foreignLiquidBaseWithShock - foreignLiquidBaseZeroShock,
    endFxEffect,
    sensitivityPer10PctFx: foreignLiquidBaseZeroShock * 0.1,
    foreignLiquidSharePct:
      currentLiquid > 0 ? Math.min(100, Math.max(0, (foreignLiquidBaseWithShock / currentLiquid) * 100)) : 0,
    cumulativeCashFlow,
    cumulativeInterest,
  };

  return {
    scenarioId: scenario.id,
    horizon,
    currentLiquid,
    currentNetWorth,
    currentDebt,
    endLiquid: lastSnap.liquidBalance,
    endNetWorth: lastSnap.netWorth,
    minPoint,
    cashGapDate,
    bufferBreachDate,
    safeToSpend,
    tacticalWindowDays,
    monthlyEssentialBurn,
    runwayMonths,
    currencyExposure: computeCurrencyExposure(
      data.accounts,
      data.baseCurrency,
      data.fxRates,
      overrides.fxShockPct,
    ),
    eventPostBalances,
    goalProgress,
    eventMarkers,
    fxImpact,
    chartSeries: buildChartSeries(snapshots, horizon, minPoint.dayIndex, importantEventDays),
    ledgerEntries,
    dailyMap,
  };
}

export function compareSimulations(
  active: SimulationResult,
  compare: SimulationResult,
): ScenarioComparison {
  const compareMap = new Map<number, ChartPoint>();
  for (const pt of compare.chartSeries) {
    compareMap.set(pt.dayIndex, pt);
  }

  const activeMap = new Map<number, ChartPoint>();
  for (const pt of active.chartSeries) {
    activeMap.set(pt.dayIndex, pt);
  }

  const allDays = Array.from(
    new Set([
      ...active.chartSeries.map((p) => p.dayIndex),
      ...compare.chartSeries.map((p) => p.dayIndex),
    ]),
  ).sort((a, b) => a - b);

  let lastActiveLiquid = active.currentLiquid;
  let lastActiveNw = active.currentNetWorth;
  let lastCompareLiquid = compare.currentLiquid;
  let lastCompareNw = compare.currentNetWorth;

  const chartSeries: CompareChartPoint[] = allDays.map((dayIndex) => {
    const a = activeMap.get(dayIndex);
    const c = compareMap.get(dayIndex);
    if (a) {
      lastActiveLiquid = a.liquidBalance;
      lastActiveNw = a.netWorth;
    }
    if (c) {
      lastCompareLiquid = c.liquidBalance;
      lastCompareNw = c.netWorth;
    }
    const ref = a ?? c!;
    return {
      dayIndex,
      date: ref.date,
      label: ref.label,
      activeLiquid: a ? a.liquidBalance : Math.round(lastActiveLiquid),
      compareLiquid: c ? c.liquidBalance : Math.round(lastCompareLiquid),
      activeNetWorth: a ? a.netWorth : Math.round(lastActiveNw),
      compareNetWorth: c ? c.netWorth : Math.round(lastCompareNw),
      events: a?.events ?? [],
    };
  });

  return {
    endLiquidDelta: active.endLiquid - compare.endLiquid,
    endNetWorthDelta: active.endNetWorth - compare.endNetWorth,
    minLiquidDelta: active.minPoint.liquidBalance - compare.minPoint.liquidBalance,
    safeToSpendDelta: active.safeToSpend - compare.safeToSpend,
    chartSeries,
  };
}
