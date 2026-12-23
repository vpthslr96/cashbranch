import { describe, expect, it } from 'vitest';
import { createDefaultOverrides, createDemoData, createEmptySimpleConfig } from '../../data/demoData';
import { FinanceData, RecurringFlow } from '../../types/finance';
import { convertToBase, computeCurrencyExposure, rebaseFxRates } from '../currency';
import * as dateUtils from '../dateUtils';
import { compareSimulations, doesFlowOccurOnDate as flowOccurs, simulateScenario } from '../simulator';

describe('dateUtils & recurrence matching', () => {
  it('clamps monthly dayOfMonth=31 to Feb 28 in non-leap year and Feb 29 in leap year', () => {
    const flow: RecurringFlow = {
      id: 'f1',
      name: 'End of month',
      kind: 'income',
      category: 'salary',
      amount: 1000,
      currency: 'BYN',
      frequency: 'monthly',
      dayOfMonth: 31,
      startDate: '2026-01-01',
      essential: true,
      enabled: true,
    };

    expect(flowOccurs(flow, '2026-02-28')).toBe(true);
    expect(flowOccurs(flow, '2026-02-27')).toBe(false);
    expect(flowOccurs(flow, '2028-02-28')).toBe(false);
    expect(flowOccurs(flow, '2028-02-29')).toBe(true);
  });

  it('respects startDate and endDate boundaries', () => {
    const flow: RecurringFlow = {
      id: 'f2',
      name: 'Limited',
      kind: 'expense',
      category: 'debt',
      amount: 200,
      currency: 'BYN',
      frequency: 'monthly',
      dayOfMonth: 15,
      startDate: '2026-03-01',
      endDate: '2026-05-15',
      essential: true,
      enabled: true,
    };

    expect(flowOccurs(flow, '2026-02-15')).toBe(false);
    expect(flowOccurs(flow, '2026-03-15')).toBe(true);
    expect(flowOccurs(flow, '2026-05-15')).toBe(true);
    expect(flowOccurs(flow, '2026-06-15')).toBe(false);
  });

  it('handles UTC date arithmetic cleanly', () => {
    expect(dateUtils.addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(dateUtils.addMonths('2026-01-31', 1)).toBe('2026-02-28');
  });
});

describe('currency & FX shock', () => {
  it('applies fxShockPct only to foreign currencies', () => {
    const rates = { BYN: 1, USD: 3.25 };
    expect(convertToBase(100, 'BYN', 'BYN', rates, 20)).toBe(100);
    expect(convertToBase(100, 'USD', 'BYN', rates, 20)).toBeCloseTo(390, 5);
  });

  it('rebases fxRates accurately when switching baseCurrency', () => {
    const rates = { BYN: 1, USD: 3.25, EUR: 3.52 };
    const rebased = rebaseFxRates(rates, 'BYN', 'USD');
    expect(rebased.USD).toBe(1);
    expect(rebased.BYN).toBeCloseTo(1 / 3.25, 4);
    expect(rebased.EUR).toBeCloseTo(3.52 / 3.25, 4);
  });
});

describe('cash-flow simulator', () => {
  it('detects cashGapDate and calculates safeToSpend accurately', () => {
    const data: FinanceData = {
      version: 1,
      locale: 'ru',
      uiMode: 'pro',
      simpleConfig: createEmptySimpleConfig(),
      baseCurrency: 'BYN',
      fxRates: { BYN: 1 },
      fxUpdatedAt: '2026-01-01',
      safetyBuffer: 500,
      accounts: [
        {
          id: 'a1',
          name: 'Card',
          type: 'checking',
          currency: 'BYN',
          balance: 1000,
          isLiquid: true,
          updatedAt: '2026-01-01',
        },
      ],
      recurringFlows: [],
      oneTimeEvents: [
        {
          id: 'e1',
          name: 'Big purchase',
          kind: 'expense',
          amount: 1200,
          currency: 'BYN',
          date: '2026-01-11',
          enabled: true,
        },
      ],
      goals: [],
      snapshots: [],
      merchantRules: [],
      scenarios: [
        {
          id: 'sc-base',
          name: 'Base',
          color: '#10b981',
          isBase: true,
          overrides: createDefaultOverrides(),
        },
      ],
      activeScenarioId: 'sc-base',
      compareScenarioId: null,
      horizon: '3m',
      theme: 'dark',
    };

    const res = simulateScenario(data, data.scenarios[0], '2026-01-01', '3m');
    expect(res.cashGapDate).toBe('2026-01-11');
    expect(res.minPoint.liquidBalance).toBe(-200);
    expect(res.safeToSpend).toBe(-700); // -200 - 500 safetyBuffer
  });

  it('zeroes out income during incomePauseMonths while expenses continue', () => {
    const data = createDemoData('2026-01-01');
    const baseRes = simulateScenario(data, data.scenarios[0], '2026-01-01', '1y');
    const stressRes = simulateScenario(data, data.scenarios[1], '2026-01-01', '1y');

    expect(stressRes.endLiquid).toBeLessThan(baseRes.endLiquid);
    const cmp = compareSimulations(stressRes, baseRes);
    expect(cmp.endLiquidDelta).toBeLessThan(0);
    expect(cmp.chartSeries.length).toBeGreaterThan(10);
  });

  it('reduces debtBalance when debt flow is paid so Net Worth reflects principal payoff', () => {
    const data: FinanceData = {
      version: 1,
      locale: 'ru',
      uiMode: 'pro',
      simpleConfig: createEmptySimpleConfig(),
      baseCurrency: 'BYN',
      fxRates: { BYN: 1 },
      fxUpdatedAt: '2026-01-01',
      safetyBuffer: 0,
      accounts: [
        {
          id: 'a1',
          name: 'Cash',
          type: 'checking',
          currency: 'BYN',
          balance: 2000,
          isLiquid: true,
          updatedAt: '2026-01-01',
        },
        {
          id: 'c1',
          name: 'Debt',
          type: 'credit',
          currency: 'BYN',
          balance: 500,
          isLiquid: false,
          updatedAt: '2026-01-01',
        },
      ],
      recurringFlows: [
        {
          id: 'f-debt',
          name: 'Debt payment',
          kind: 'expense',
          category: 'debt',
          amount: 250,
          currency: 'BYN',
          frequency: 'monthly',
          dayOfMonth: 10,
          startDate: '2026-01-01',
          endDate: '2026-02-20',
          essential: true,
          enabled: true,
        },
      ],
      oneTimeEvents: [],
      goals: [],
      snapshots: [],
      merchantRules: [],
      scenarios: [
        {
          id: 'sc-base',
          name: 'Base',
          color: '#10b981',
          isBase: true,
          overrides: createDefaultOverrides(),
        },
      ],
      activeScenarioId: 'sc-base',
      compareScenarioId: null,
      horizon: '3m',
      theme: 'dark',
    };

    const res = simulateScenario(data, data.scenarios[0], '2026-01-01', '3m');
    expect(res.currentLiquid).toBe(2000);
    expect(res.currentNetWorth).toBe(1500);
    // Paid 250 twice -> liquid = 1500, debt = 0, netWorth still 1500
    expect(res.endLiquid).toBeCloseTo(1500, 2);
    expect(res.endNetWorth).toBeCloseTo(1500, 2);
  });

  it('isolates branch disabledFlowIds from base scenario', () => {
    const data = createDemoData('2026-01-01');
    const branch = {
      ...data.scenarios[1],
      overrides: {
        ...createDefaultOverrides(),
        disabledFlowIds: ['flow-subs'],
      },
    };
    const baseRes = simulateScenario(data, data.scenarios[0], '2026-01-01', '1y');
    const branchRes = simulateScenario(data, branch, '2026-01-01', '1y');

    expect(branchRes.endLiquid).toBeGreaterThan(baseRes.endLiquid);
  });

  it('applies branch flowAmountOverrides without mutating base scenario', () => {
    const data = createDemoData('2026-01-01');
    const branch = {
      ...data.scenarios[1],
      overrides: {
        ...createDefaultOverrides(),
        flowAmountOverrides: {
          'flow-salary': 6000,
        },
      },
    };
    const baseRes = simulateScenario(data, data.scenarios[0], '2026-01-01', '1y');
    const branchRes = simulateScenario(data, branch, '2026-01-01', '1y');

    expect(branchRes.endLiquid).toBeGreaterThan(baseRes.endLiquid);
  });

  it('calculates goalProgress, eventMarkers, and fxImpact accurately', () => {
    const data = createDemoData('2026-01-01');
    const baseRes = simulateScenario(data, data.scenarios[0], '2026-01-01', '1y');
    const stressRes = simulateScenario(data, data.scenarios[1], '2026-01-01', '1y');

    expect(baseRes.goalProgress.length).toBe(1);
    expect(baseRes.goalProgress[0].reachedDate).not.toBeNull();
    expect(baseRes.eventMarkers.length).toBe(3);
    expect(baseRes.fxImpact.sensitivityPer10PctFx).toBeGreaterThan(0);
    expect(stressRes.fxImpact.immediateFxEffect).toBeGreaterThan(0);
    expect(stressRes.fxImpact.endFxEffect).not.toBe(0);
  });

  it('ensures computeCurrencyExposure displayPct always sums to 100', () => {
    const data = createDemoData('2026-01-01');
    const exposure = computeCurrencyExposure(data.accounts, data.baseCurrency, data.fxRates, 0);
    const sum = exposure.reduce((acc, item) => acc + item.displayPct, 0);
    expect(sum).toBe(100);
  });
});
