import { describe, expect, it } from 'vitest';
import { createDemoData } from '../../data/demoData';
import { buildDataFromQuickSetup } from '../quickSetup';
import { simulateScenario } from '../simulator';

describe('quickSetup', () => {
  it('filters zero-balance accounts/flows, rebases currency, and creates initial snapshot', () => {
    const today = '2026-12-23';
    const current = createDemoData(today);

    const next = buildDataFromQuickSetup(
      {
        baseCurrency: 'USD',
        safetyBuffer: 1500,
        accounts: [
          {
            name: 'Main Card',
            type: 'checking',
            currency: 'USD',
            balance: 2500,
            isLiquid: true,
          },
          {
            name: 'Empty Card',
            type: 'checking',
            currency: 'USD',
            balance: 0,
            isLiquid: true,
          },
        ],
        flows: [
          {
            name: 'Salary',
            kind: 'income',
            category: 'salary',
            amount: 3000,
            currency: 'USD',
            frequency: 'monthly',
            dayOfMonth: 25,
            essential: true,
          },
          {
            name: 'Unused Bill',
            kind: 'expense',
            category: 'other',
            amount: 0,
            currency: 'USD',
            frequency: 'monthly',
            dayOfMonth: 10,
            essential: false,
          },
        ],
        event: {
          name: 'Vacation',
          kind: 'expense',
          amount: 800,
          currency: 'USD',
          date: '2027-03-01',
        },
        goal: {
          name: 'Reserve',
          targetAmount: 10000,
          currency: 'USD',
          targetDate: '2027-12-01',
        },
        includeStressBranch: true,
      },
      current,
      today,
    );

    expect(next.baseCurrency).toBe('USD');
    expect(next.fxRates.USD).toBe(1);
    expect(next.accounts.length).toBe(1);
    expect(next.recurringFlows.length).toBe(1);
    expect(next.oneTimeEvents.length).toBe(1);
    expect(next.goals.length).toBe(1);
    expect(next.scenarios.length).toBe(2);
    expect(next.snapshots.length).toBe(1);
    expect(next.snapshots[0].date).toBe(today);
    expect(next.snapshots[0].liquidBalance).toBe(2500);

    const sim = simulateScenario(next, next.scenarios[0], today, '1y');
    expect(sim.currentLiquid).toBe(2500);
    expect(sim.endLiquid).toBeGreaterThan(2500);
  });
});
