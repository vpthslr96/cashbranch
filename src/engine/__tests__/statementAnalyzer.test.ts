import { describe, expect, it } from 'vitest';
import { createDemoData } from '../../data/demoData';
import { analyzeStatement, normalizeMerchant } from '../statementAnalyzer';
import {
  createSampleStatementCsv,
  detectCsvStructure,
  extractTransactionsFromCsv,
} from '../statementParser';

describe('statementAnalyzer', () => {
  it('normalizes merchant descriptions by stripping card masks and IDs', () => {
    expect(normalizeMerchant('ЕВРООПТ МИНСК ****4812 12345678')).toBe('евроопт минск');
    expect(normalizeMerchant('SPOTIFY AB *SUBSCRIPTION')).toBe('spotify ab subscription');
  });

  it('detects recurring flows, excludes internal transfers, and estimates living buffer', () => {
    const today = '2026-12-21';
    const csv = createSampleStatementCsv(today);
    const preview = detectCsvStructure(csv, 'utf-8');
    const txs = extractTransactionsFromCsv(preview, preview.mapping, 'BYN');

    const demo = createDemoData(today);
    const analysis = analyzeStatement(txs, [], demo.baseCurrency, demo.fxRates);

    expect(analysis.transferCount).toBe(1);
    expect(analysis.detectedEndingBalance).not.toBeNull();
    expect(analysis.detectedEndingBalance?.date).toBe(today);

    const names = analysis.recurringCandidates.map((c) => c.name.toLowerCase());
    expect(names.some((n) => n.includes('аренда'))).toBe(true);
    expect(names.some((n) => n.includes('зарплата'))).toBe(true);
    expect(names.some((n) => n.includes('spotify'))).toBe(true);
    expect(names.some((n) => n.includes('мтс'))).toBe(true);

    expect(analysis.livingBuffer.weeklyAverage).toBeGreaterThan(0);
    expect(analysis.livingBuffer.monthlyAverage).toBeGreaterThan(
      analysis.livingBuffer.weeklyAverage,
    );
    expect(analysis.livingBuffer.topMerchants.length).toBeGreaterThan(0);
  });
});
