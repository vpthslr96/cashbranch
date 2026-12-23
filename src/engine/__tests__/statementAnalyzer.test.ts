import { describe, expect, it } from 'vitest';
import { createDemoData } from '../../data/demoData';
import { analyzeStatement, normalizeMerchant, stripBankBoilerplate } from '../statementAnalyzer';
import {
  createSampleStatementCsv,
  detectCsvStructure,
  extractTransactionsFromCsv,
  RawTransaction,
} from '../statementParser';

describe('statementAnalyzer', () => {
  it('normalizes merchant descriptions by stripping card masks and IDs', () => {
    expect(normalizeMerchant('ЕВРООПТ МИНСК ****4812 12345678')).toBe('евроопт');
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
    expect(analysis.categoryBreakdown.length).toBeGreaterThan(0);
  });

  it('strips generic bank boilerplate so distinct merchants do not collapse together', () => {
    expect(stripBankBoilerplate('Оплата товаров и услуг EVROOPT MINSK')).toBe('EVROOPT');
    expect(normalizeMerchant('Оплата товаров и услуг EVROOPT MINSK')).toBe('evroopt');
    expect(normalizeMerchant('Оплата товаров и услуг SPOTIFY')).toBe('spotify');
  });

  it('keeps variable supermarket trips in livingBuffer while detecting fixed recurring bills', () => {
    const txs: RawTransaction[] = [
      { id: '1', date: '2026-10-05', description: 'Оплата товаров и услуг ЕВРООПТ', amount: -18, currency: 'BYN' },
      { id: '2', date: '2026-10-14', description: 'Оплата товаров и услуг ЕВРООПТ', amount: -145, currency: 'BYN' },
      { id: '3', date: '2026-11-05', description: 'Оплата товаров и услуг ЕВРООПТ', amount: -62, currency: 'BYN' },
      { id: '4', date: '2026-10-12', description: 'Оплата товаров и услуг SPOTIFY', amount: -22.5, currency: 'BYN' },
      { id: '5', date: '2026-11-12', description: 'Оплата товаров и услуг SPOTIFY', amount: -22.5, currency: 'BYN' },
    ];
    const demo = createDemoData('2026-12-21');
    const res = analyzeStatement(txs, [], demo.baseCurrency, demo.fxRates);

    const recurringNames = res.recurringCandidates.map((c) => c.name.toLowerCase());
    expect(recurringNames).toContain('spotify');
    expect(recurringNames.some((n) => n.includes('евроопт'))).toBe(false);
    expect(res.livingBuffer.transactionCount).toBe(3);
    expect(res.categoryBreakdown.reduce((s, c) => s + c.total, 0)).toBe(270);
  });

  it('groups monthly salary payments even when month names and contract numbers differ', () => {
    const txs: RawTransaction[] = [
      {
        id: 's1',
        date: '2026-01-15',
        description: 'Зачисление Аванс (заработная плата) Январь, 2026 согл.дог. 1805 от 20.07.2022',
        amount: 730.8,
        currency: 'BYN',
      },
      {
        id: 's2',
        date: '2026-02-15',
        description: 'Зачисление Аванс (заработная плата) Февраль, 2026 согл.дог. 1805 от 20.07.2022',
        amount: 730.8,
        currency: 'BYN',
      },
    ];
    const demo = createDemoData('2026-12-21');
    const res = analyzeStatement(txs, [], demo.baseCurrency, demo.fxRates);

    expect(res.totalIncome).toBeCloseTo(1461.6, 2);
    expect(res.recurringCandidates.length).toBe(1);
    expect(res.recurringCandidates[0].kind).toBe('income');
    expect(res.recurringCandidates[0].category).toBe('salary');
    expect(res.recurringCandidates[0].amount).toBeCloseTo(730.8, 2);
  });
});
