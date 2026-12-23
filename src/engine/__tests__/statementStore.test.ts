import { describe, expect, it } from 'vitest';
import { RawTransaction } from '../statementParser';
import { mergeStoredTransactions } from '../statementStore';

describe('statementStore deduplication', () => {
  it('preserves identical same-day transactions within one file and skips duplicates on re-import', () => {
    const batch1: RawTransaction[] = [
      {
        id: 'tx-1',
        date: '2026-12-07',
        description: 'ONLINE SERVICE Popolnenie karti 34468211',
        amount: -50,
        currency: 'BYN',
      },
      {
        id: 'tx-2',
        date: '2026-12-07',
        description: 'ONLINE SERVICE Popolnenie karti 34468211',
        amount: -50,
        currency: 'BYN',
      },
    ];

    const first = mergeStoredTransactions([], batch1, 'dec.csv');
    expect(first.added).toBe(2);
    expect(first.skippedDuplicates).toBe(0);
    expect(first.merged).toHaveLength(2);

    // Re-importing the exact same file skips both duplicates
    const second = mergeStoredTransactions(first.merged, batch1, 'dec.csv');
    expect(second.added).toBe(0);
    expect(second.skippedDuplicates).toBe(2);
    expect(second.merged).toHaveLength(2);

    // Importing an overlapping file with 1 new tx adds only the new one
    const batch2: RawTransaction[] = [
      ...batch1,
      {
        id: 'tx-3',
        date: '2026-12-08',
        description: 'LOFT STOLOVAYA',
        amount: -6,
        currency: 'BYN',
      },
    ];
    const third = mergeStoredTransactions(first.merged, batch2, 'dec-updated.csv');
    expect(third.added).toBe(1);
    expect(third.skippedDuplicates).toBe(2);
    expect(third.merged).toHaveLength(3);
  });
});
