import { describe, expect, it } from 'vitest';
import { SimpleConfig } from '../../types/finance';
import { simulateSimplePlan } from '../simpleSimulator';

const FX = { BYN: 1, USD: 3.25 };
const TODAY = '2026-01-15';

function makeConfig(patch: Partial<SimpleConfig> = {}): SimpleConfig {
  return {
    currentCash: 2500,
    foreignStashUsd: 1000,
    monthlyIncome: 3800,
    monthlyExpense: 2600,
    safetyBuffer: 3000,
    horizonMonths: 12,
    purchaseName: 'Ноутбук',
    purchaseAmount: 0,
    purchaseInMonths: 3,
    goalName: 'Подушка',
    goalAmount: 0,
    ...patch,
  };
}

describe('simulateSimplePlan', () => {
  it('computes start balance with USD stash and monthly surplus trajectory', () => {
    const res = simulateSimplePlan(makeConfig(), 'BYN', FX, TODAY, 'ru');

    expect(res.foreignStashInBase).toBe(3250);
    expect(res.startBalance).toBe(5750);
    expect(res.monthlyNet).toBe(1200);
    expect(res.runwayMonths).toBe(2.2);
    expect(res.points).toHaveLength(13);
    expect(res.points[0].label).toBe('Сейчас');
    expect(res.endBaselineBalance).toBe(5750 + 1200 * 12);
    expect(res.firstNegativeMonth).toBeNull();
  });

  it('detects negative cashflow and first negative month', () => {
    const res = simulateSimplePlan(
      makeConfig({
        currentCash: 2000,
        foreignStashUsd: 0,
        monthlyIncome: 1500,
        monthlyExpense: 2500,
      }),
      'BYN',
      FX,
      TODAY,
      'ru',
    );

    expect(res.monthlyNet).toBe(-1000);
    expect(res.runwayMonths).toBe(0.8);
    expect(res.firstNegativeMonth).toBe(3);
    expect(res.endBaselineBalance).toBe(-10000);
  });

  it('evaluates purchase verdicts: ok, tight, and shortfall with safeMonthIndex', () => {
    const okRes = simulateSimplePlan(
      makeConfig({ purchaseAmount: 4000, purchaseInMonths: 3 }),
      'BYN',
      FX,
      TODAY,
    );
    expect(okRes.purchaseVerdict?.status).toBe('ok');
    expect(okRes.purchaseVerdict?.balanceBefore).toBe(5750 + 3600);
    expect(okRes.purchaseVerdict?.balanceAfter).toBe(5350);

    const tightRes = simulateSimplePlan(
      makeConfig({ purchaseAmount: 7000, purchaseInMonths: 3 }),
      'BYN',
      FX,
      TODAY,
    );
    expect(tightRes.purchaseVerdict?.status).toBe('tight');
    expect(tightRes.purchaseVerdict?.balanceAfter).toBe(2350);
    expect(tightRes.purchaseVerdict?.shortfallToBuffer).toBe(650);
    expect(tightRes.purchaseVerdict?.safeMonthIndex).toBe(4);

    const shortfallRes = simulateSimplePlan(
      makeConfig({ purchaseAmount: 10000, purchaseInMonths: 2 }),
      'BYN',
      FX,
      TODAY,
    );
    expect(shortfallRes.purchaseVerdict?.status).toBe('shortfall');
    expect(shortfallRes.purchaseVerdict?.cashDeficit).toBe(1850);
    expect(shortfallRes.purchaseVerdict?.safeMonthIndex).toBe(7);
  });

  it('calculates goal ETA with and without planned purchase, and returns null when monthlyNet <= 0', () => {
    const res = simulateSimplePlan(
      makeConfig({
        currentCash: 2500,
        foreignStashUsd: 0,
        monthlyIncome: 3000,
        monthlyExpense: 2000,
        goalAmount: 10500,
        purchaseAmount: 2000,
        purchaseInMonths: 2,
      }),
      'BYN',
      FX,
      TODAY,
    );

    expect(res.goalVerdict?.alreadyReached).toBe(false);
    expect(res.goalVerdict?.remaining).toBe(8000);
    expect(res.goalVerdict?.monthsToGoal).toBe(8);
    expect(res.goalVerdict?.reachedDateIso).toBe('2026-09-15');
    expect(res.goalVerdict?.monthsToGoalWithPurchase).toBe(10);

    const stalled = simulateSimplePlan(
      makeConfig({
        currentCash: 2000,
        foreignStashUsd: 0,
        monthlyIncome: 2000,
        monthlyExpense: 2200,
        goalAmount: 10000,
      }),
      'BYN',
      FX,
      TODAY,
    );
    expect(stalled.goalVerdict?.monthsToGoal).toBeNull();
    expect(stalled.goalVerdict?.reachedDateIso).toBeNull();
  });
});
