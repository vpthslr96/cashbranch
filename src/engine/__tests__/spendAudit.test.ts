import { describe, expect, it } from 'vitest';
import { MerchantRule } from '../../types/finance';
import { buildSpendAudit, classifyExpense } from '../spendAudit';
import { RawTransaction } from '../statementParser';

const FX = { BYN: 1, USD: 3.25 };

describe('spendAudit engine', () => {
  it('applies 3-layer classification: user rule -> MCC -> builtin -> uncategorized', () => {
    const rules: MerchantRule[] = [
      {
        id: 'r1',
        pattern: 'ip ivanov',
        category: 'dining',
        tier: 'cuttable',
      },
      {
        id: 'r2',
        pattern: 'евроопт',
        category: 'marketplaces',
        tier: 'cuttable',
      },
    ];

    const txRuleOverride: RawTransaction = {
      id: 't1',
      date: '2026-02-01',
      description: 'ЕВРООПТ МИНСК ****1234',
      amount: -50,
      currency: 'BYN',
    };
    const res1 = classifyExpense(txRuleOverride, rules);
    expect(res1.source).toBe('rule');
    expect(res1.category).toBe('marketplaces');

    const txMcc: RawTransaction = {
      id: 't2',
      date: '2026-02-02',
      description: 'OOO NEIZVESTNOE MESTO',
      mcc: '5814',
      amount: -25,
      currency: 'BYN',
    };
    const res2 = classifyExpense(txMcc, rules);
    expect(res2.source).toBe('mcc');
    expect(res2.category).toBe('dining');
    expect(res2.tier).toBe('cuttable');

    const txBuiltin: RawTransaction = {
      id: 't3',
      date: '2026-02-03',
      description: 'WILDBERRIES WB MINSK',
      amount: -120,
      currency: 'BYN',
    };
    const res3 = classifyExpense(txBuiltin, rules);
    expect(res3.source).toBe('builtin');
    expect(res3.category).toBe('marketplaces');

    const txUnknown: RawTransaction = {
      id: 't4',
      date: '2026-02-04',
      description: 'PEREVOD CHASTNOMU LICU 9912',
      amount: -80,
      currency: 'BYN',
    };
    const res4 = classifyExpense(txUnknown, rules);
    expect(res4.source).toBe('uncategorized');
    expect(res4.category).toBe('uncategorized');
  });

  it('aggregates tier totals, top merchants, uncategorized count, and filters by month', () => {
    const txs: RawTransaction[] = [
      { id: '1', date: '2026-01-05', description: 'АРЕНДА КВАРТИРЫ', amount: -1000, currency: 'BYN' },
      { id: '2', date: '2026-01-10', description: 'ЕВРООПТ МИНСК', amount: -300, currency: 'BYN' },
      { id: '3', date: '2026-01-12', description: 'WILDBERRIES', amount: -200, currency: 'BYN' },
      { id: '4', date: '2026-02-03', description: 'YANDEX.GO TAXI', amount: -100, currency: 'BYN' },
      { id: '5', date: '2026-02-08', description: 'СТРАННЫЙ ПЛАТЁЖ XYZ', amount: -50, currency: 'BYN' },
      { id: '6', date: '2026-02-10', description: 'ЗАРПЛАТА', amount: 3000, currency: 'BYN' },
    ];

    const full = buildSpendAudit(txs, [], 'BYN', FX, 'all');
    expect(full.availableMonths).toEqual(['2026-01', '2026-02']);
    expect(full.totalExpense).toBe(1650);
    expect(full.tierTotals.fixed).toBe(1000);
    expect(full.tierTotals.essential_flex).toBe(300);
    expect(full.tierTotals.cuttable).toBe(300);
    expect(full.tierTotals.uncategorized).toBe(50);
    expect(full.uncategorizedCount).toBe(1);
    expect(full.topMerchants[0].total).toBe(1000);

    const feb = buildSpendAudit(txs, [], 'BYN', FX, '2026-02');
    expect(feb.totalExpense).toBe(150);
    expect(feb.tierTotals.cuttable).toBe(100);
    expect(feb.tierTotals.uncategorized).toBe(50);
  });

  it('classifies Belarus ATM/card transfers and personal_home merchants cleanly', () => {
    const txs: RawTransaction[] = [
      {
        id: 'b1',
        date: '2026-12-14',
        description: '20261211 MINSK Получение денег в банкомате RECATMALF HO272 IBA',
        amount: -150,
        currency: 'BYN',
      },
      {
        id: 'b2',
        date: '2026-12-15',
        description: '20261214 ONLINE SERVICE Popolnenie karti 34468211',
        amount: -100,
        currency: 'BYN',
      },
      {
        id: 'b3',
        date: '2026-12-16',
        description: '20261214 MINSK Покупка товара / получение услуг SHOP "MATERIK"',
        amount: -43.36,
        currency: 'BYN',
      },
      {
        id: 'b4',
        date: '2026-12-17',
        description: '20261215 MINSK Покупка товара / получение услуг LOFT STOLOVAYA',
        amount: -6,
        currency: 'BYN',
      },
    ];

    const cls1 = classifyExpense(txs[0], []);
    const cls2 = classifyExpense(txs[1], []);
    const cls3 = classifyExpense(txs[2], []);
    const cls4 = classifyExpense(txs[3], []);

    expect(cls1.category).toBe('cash_transfers');
    expect(cls2.category).toBe('cash_transfers');
    expect(cls3.category).toBe('personal_home');
    expect(cls4.category).toBe('dining');
    expect(cls4.cleanMerchant).toBe('loft stolovaya');
  });
});
