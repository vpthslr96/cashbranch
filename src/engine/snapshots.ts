import {
  Account,
  BalanceSnapshot,
  FinanceData,
  Scenario,
  SnapshotAccountEntry,
} from '../types/finance';
import { convertToBase } from './currency';
import { diffDays } from './dateUtils';
import { formatShortRuDate, simulateScenario } from './simulator';

export interface PlanVsActualPoint {
  id: string;
  date: string;
  label: string;
  actualLiquid: number;
  plannedLiquid: number;
  actualNetWorth: number;
  plannedNetWorth: number;
  varianceLiquid: number;
  note?: string;
  accountsCount: number;
}

export interface PlanVsActualSummary {
  points: PlanVsActualPoint[];
  latestSnapshot: BalanceSnapshot | null;
  daysSinceLatest: number | null;
  varianceLiquid: number | null;
  variancePct: number | null;
  actualGrowthLiquid: number | null;
  avgMonthlyActualGrowth: number | null;
}

export function buildSnapshotFromState(
  data: FinanceData,
  dateIso: string,
  note?: string,
): BalanceSnapshot {
  let liquidBalance = 0;
  let investmentBalance = 0;
  let debtBalance = 0;
  const accounts: SnapshotAccountEntry[] = [];

  for (const acc of data.accounts) {
    const baseVal = convertToBase(acc.balance, acc.currency, data.baseCurrency, data.fxRates, 0);
    if (acc.type === 'credit') {
      debtBalance += baseVal;
    } else if (acc.isLiquid) {
      liquidBalance += baseVal;
    } else {
      investmentBalance += baseVal;
    }

    accounts.push({
      accountId: acc.id,
      name: acc.name,
      currency: acc.currency,
      balance: acc.balance,
      type: acc.type,
      isLiquid: acc.isLiquid,
    });
  }

  const netWorth = liquidBalance + investmentBalance - debtBalance;

  return {
    id: `snap-${dateIso}-${Date.now().toString(36)}`,
    date: dateIso,
    baseCurrency: data.baseCurrency,
    liquidBalance: Math.round(liquidBalance * 100) / 100,
    netWorth: Math.round(netWorth * 100) / 100,
    debtBalance: Math.round(debtBalance * 100) / 100,
    note: note?.trim() || undefined,
    accounts,
  };
}

function buildSyntheticAccountsFromSnapshot(
  anchor: BalanceSnapshot,
  targetBaseCurrency: string,
  fxRates: Record<string, number>,
): Account[] {
  if (anchor.accounts.length > 0) {
    return anchor.accounts.map((a) => ({
      id: a.accountId,
      name: a.name,
      type: a.type,
      currency: a.currency,
      balance: a.balance,
      isLiquid: a.isLiquid,
      annualRatePct: 0,
      updatedAt: anchor.date,
    }));
  }

  const liquidInBase = convertToBase(
    anchor.liquidBalance,
    anchor.baseCurrency,
    targetBaseCurrency,
    fxRates,
    0,
  );
  const netWorthInBase = convertToBase(
    anchor.netWorth,
    anchor.baseCurrency,
    targetBaseCurrency,
    fxRates,
    0,
  );
  const debtInBase = convertToBase(
    anchor.debtBalance,
    anchor.baseCurrency,
    targetBaseCurrency,
    fxRates,
    0,
  );

  const synthetic: Account[] = [
    {
      id: 'snap-synth-liq',
      name: 'Снимок (ликвидность)',
      type: 'checking',
      currency: targetBaseCurrency,
      balance: Math.max(0, liquidInBase),
      isLiquid: true,
      annualRatePct: 0,
      updatedAt: anchor.date,
    },
  ];

  const nonLiquidNet = netWorthInBase - liquidInBase + debtInBase;
  if (nonLiquidNet > 0) {
    synthetic.push({
      id: 'snap-synth-inv',
      name: 'Снимок (долгосрочные)',
      type: 'investment',
      currency: targetBaseCurrency,
      balance: nonLiquidNet,
      isLiquid: false,
      annualRatePct: 0,
      updatedAt: anchor.date,
    });
  }
  if (debtInBase > 0) {
    synthetic.push({
      id: 'snap-synth-debt',
      name: 'Снимок (долги)',
      type: 'credit',
      currency: targetBaseCurrency,
      balance: debtInBase,
      isLiquid: false,
      annualRatePct: 0,
      updatedAt: anchor.date,
    });
  }

  return synthetic;
}

export function computePlanVsActual(
  snapshots: BalanceSnapshot[],
  data: FinanceData,
  baseScenario: Scenario,
  todayIso: string,
): PlanVsActualSummary {
  if (!snapshots || snapshots.length === 0) {
    return {
      points: [],
      latestSnapshot: null,
      daysSinceLatest: null,
      varianceLiquid: null,
      variancePct: null,
      actualGrowthLiquid: null,
      avgMonthlyActualGrowth: null,
    };
  }

  const sorted = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
  const latestSnapshot = sorted[sorted.length - 1];
  const daysSinceLatest = diffDays(latestSnapshot.date, todayIso);

  const convertSnap = (val: number, snapCurrency: string) =>
    convertToBase(val, snapCurrency, data.baseCurrency, data.fxRates, 0);

  if (sorted.length === 1) {
    const s = sorted[0];
    const actualLiquid = Math.round(convertSnap(s.liquidBalance, s.baseCurrency));
    const actualNetWorth = Math.round(convertSnap(s.netWorth, s.baseCurrency));
    return {
      points: [
        {
          id: s.id,
          date: s.date,
          label: formatShortRuDate(s.date, true),
          actualLiquid,
          plannedLiquid: actualLiquid,
          actualNetWorth,
          plannedNetWorth: actualNetWorth,
          varianceLiquid: 0,
          note: s.note,
          accountsCount: s.accounts.length,
        },
      ],
      latestSnapshot,
      daysSinceLatest,
      varianceLiquid: null,
      variancePct: null,
      actualGrowthLiquid: null,
      avgMonthlyActualGrowth: null,
    };
  }

  const anchor = sorted[0];
  const totalDays = Math.max(1, diffDays(anchor.date, latestSnapshot.date));

  const syntheticData: FinanceData = {
    ...data,
    accounts: buildSyntheticAccountsFromSnapshot(anchor, data.baseCurrency, data.fxRates),
    recurringFlows: data.recurringFlows.map((f) => ({
      ...f,
      startDate: f.startDate > anchor.date ? anchor.date : f.startDate,
    })),
    oneTimeEvents: [],
  };

  const sim = simulateScenario(syntheticData, baseScenario, anchor.date, data.horizon, {
    skipFxBaseline: true,
    overrideTotalDays: totalDays,
    includeDailyMap: true,
  });

  const points: PlanVsActualPoint[] = sorted.map((s, idx) => {
    const actualLiquid = Math.round(convertSnap(s.liquidBalance, s.baseCurrency));
    const actualNetWorth = Math.round(convertSnap(s.netWorth, s.baseCurrency));
    const planned =
      idx === 0 || !sim.dailyMap?.[s.date]
        ? { liquidBalance: actualLiquid, netWorth: actualNetWorth }
        : sim.dailyMap[s.date];
    const plannedLiquid = Math.round(planned.liquidBalance);
    const plannedNetWorth = Math.round(planned.netWorth);

    return {
      id: s.id,
      date: s.date,
      label: formatShortRuDate(s.date, true),
      actualLiquid,
      plannedLiquid,
      actualNetWorth,
      plannedNetWorth,
      varianceLiquid: actualLiquid - plannedLiquid,
      note: s.note,
      accountsCount: s.accounts.length,
    };
  });

  const first = points[0];
  const last = points[points.length - 1];
  const varianceLiquid = last.actualLiquid - last.plannedLiquid;
  const variancePct =
    last.plannedLiquid !== 0 ? (varianceLiquid / Math.abs(last.plannedLiquid)) * 100 : null;
  const actualGrowthLiquid = last.actualLiquid - first.actualLiquid;
  const spanDays = Math.max(1, diffDays(first.date, last.date));
  const avgMonthlyActualGrowth = (actualGrowthLiquid / spanDays) * 30.4375;

  return {
    points,
    latestSnapshot,
    daysSinceLatest,
    varianceLiquid,
    variancePct,
    actualGrowthLiquid,
    avgMonthlyActualGrowth,
  };
}
