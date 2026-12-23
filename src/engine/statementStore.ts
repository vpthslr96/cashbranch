import { CurrencyCode, StoredTransaction } from '../types/finance';
import { RawTransaction } from './statementParser';

function buildBaseDedupeKey(tx: RawTransaction): string {
  const descKey = tx.description
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, 80);
  return `${tx.date}|${tx.amount.toFixed(2)}|${tx.currency}|${descKey}`;
}

export function buildStoredTransactions(
  rawTxs: RawTransaction[],
  sourceFile?: string,
): StoredTransaction[] {
  const counts = new Map<string, number>();

  return rawTxs.map((tx, idx) => {
    const baseKey = buildBaseDedupeKey(tx);
    const occ = (counts.get(baseKey) ?? 0) + 1;
    counts.set(baseKey, occ);
    const dedupeKey = `${baseKey}#${occ}`;

    return {
      id: `stx-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      dedupeKey,
      date: tx.date,
      description: tx.description,
      merchantRaw: tx.merchantRaw,
      mcc: tx.mcc,
      amount: tx.amount,
      currency: tx.currency,
      balanceAfter: tx.balanceAfter,
      sourceFile,
    };
  });
}

export function mergeStoredTransactions(
  existing: StoredTransaction[],
  incomingRaw: RawTransaction[],
  sourceFile?: string,
): {
  merged: StoredTransaction[];
  added: number;
  skippedDuplicates: number;
  addedIds: string[];
} {
  const existingKeys = new Set(existing.map((t) => t.dedupeKey));
  const candidates = buildStoredTransactions(incomingRaw, sourceFile);

  const toAdd: StoredTransaction[] = [];
  const addedIds: string[] = [];
  let skippedDuplicates = 0;

  for (const item of candidates) {
    if (existingKeys.has(item.dedupeKey)) {
      skippedDuplicates++;
      continue;
    }
    existingKeys.add(item.dedupeKey);
    toAdd.push(item);
    addedIds.push(item.id);
  }

  const merged = [...existing, ...toAdd].sort((a, b) => a.date.localeCompare(b.date));
  return {
    merged,
    added: toAdd.length,
    skippedDuplicates,
    addedIds,
  };
}

export function storedToRawTransactions(stored: StoredTransaction[]): RawTransaction[] {
  return stored.map((s) => ({
    id: s.id,
    date: s.date,
    description: s.description,
    merchantRaw: s.merchantRaw,
    mcc: s.mcc,
    amount: s.amount,
    currency: s.currency as CurrencyCode,
    balanceAfter: s.balanceAfter,
  }));
}
