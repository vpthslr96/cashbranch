import { describe, expect, it } from 'vitest';
import { createDemoData } from '../../data/demoData';
import { addDays } from '../dateUtils';
import { buildSnapshotFromState, computePlanVsActual } from '../snapshots';

describe('snapshots & plan-vs-actual', () => {
  it('builds a multi-currency snapshot from current accounts', () => {
    const today = '2026-12-21';
    const data = createDemoData(today);
    const snap = buildSnapshotFromState(data, today, 'Test snap');

    expect(snap.date).toBe(today);
    expect(snap.baseCurrency).toBe('BYN');
    expect(snap.liquidBalance).toBeGreaterThan(20000);
    expect(snap.debtBalance).toBe(950);
    expect(snap.netWorth).toBeGreaterThan(snap.liquidBalance);
    expect(snap.accounts.length).toBe(data.accounts.length);
  });

  it('handles empty and single snapshot arrays cleanly', () => {
    const today = '2026-12-21';
    const data = createDemoData(today);
    const base = data.scenarios[0];

    const empty = computePlanVsActual([], data, base, today);
    expect(empty.points.length).toBe(0);
    expect(empty.varianceLiquid).toBeNull();

    const single = computePlanVsActual([data.snapshots[0]], data, base, today);
    expect(single.points.length).toBe(1);
    expect(single.varianceLiquid).toBeNull();
    expect(single.daysSinceLatest).toBe(60);
  });

  it('hindcasts planned trajectory from anchor snapshot and computes variance', () => {
    const today = '2026-12-21';
    const data = createDemoData(today);
    const base = data.scenarios[0];

    const summary = computePlanVsActual(data.snapshots, data, base, today);
    expect(summary.points.length).toBe(3);
    expect(summary.points[0].varianceLiquid).toBe(0);
    expect(summary.varianceLiquid).not.toBeNull();
    expect(summary.actualGrowthLiquid).toBe(22649 - 17900);
    expect(summary.avgMonthlyActualGrowth).toBeGreaterThan(0);
    expect(summary.daysSinceLatest).toBe(0);

    // Ensure future/past anchor dates work cleanly
    const older = {
      ...data.snapshots[0],
      date: addDays(today, -90),
    };
    const res2 = computePlanVsActual([older, data.snapshots[2]], data, base, today);
    expect(res2.points.length).toBe(2);
    expect(res2.points[1].plannedLiquid).toBeGreaterThan(older.liquidBalance);
  });
});
