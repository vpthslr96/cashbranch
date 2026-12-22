import { describe, expect, it } from 'vitest';
import {
  decodeFileBuffer,
  detectCsvStructure,
  extractTransactionsFromCsv,
  extractTransactionsFromPdfLines,
  parseFlexibleAmount,
  parseFlexibleDate,
} from '../statementParser';

describe('statementParser', () => {
  it('parses flexible date formats cleanly', () => {
    expect(parseFlexibleDate('2026-12-21')).toBe('2026-12-21');
    expect(parseFlexibleDate('21.12.2026 14:35:00')).toBe('2026-12-21');
    expect(parseFlexibleDate('05/03/26')).toBe('2026-03-05');
    expect(parseFlexibleDate('31.02.2026')).toBeNull();
  });

  it('parses flexible CIS & international amounts cleanly', () => {
    expect(parseFlexibleAmount('-1 250,50 BYN')).toBeCloseTo(-1250.5, 2);
    expect(parseFlexibleAmount('1,250.50 USD')).toBeCloseTo(1250.5, 2);
    expect(parseFlexibleAmount('(450.00)')).toBeCloseTo(-450, 2);
    expect(parseFlexibleAmount('+2 200,00 Br')).toBeCloseTo(2200, 2);
  });

  it('decodes UTF-8 and falls back to Windows-1251', () => {
    const utf8Bytes = new TextEncoder().encode('Дата;Сумма\n01.12.2026;100,00');
    const utf8Res = decodeFileBuffer(utf8Bytes.buffer);
    expect(utf8Res.encoding).toBe('utf-8');
    expect(utf8Res.text).toContain('Дата');

    // Windows-1251 bytes for "Дата" = [0xC4, 0xE0, 0xF2, 0xE0]
    const cp1251Bytes = new Uint8Array([0xc4, 0xe0, 0xf2, 0xe0, 0x3b, 0x31, 0x30, 0x30]);
    const cpRes = decodeFileBuffer(cp1251Bytes.buffer);
    expect(cpRes.encoding).toBe('windows-1251');
    expect(cpRes.text).toBe('Дата;100');
  });

  it('skips bank metadata preamble and extracts CSV transactions with separate debit/credit', () => {
    const rawCsv = [
      'Выписка по счёту BY12ALFA30140000',
      'Клиент: Иванов И.И.',
      'Дата операции;Описание;Расход;Приход;Валюта;Остаток',
      '05.11.2026;Аренда квартиры;1 450,00;;BYN;2 350,00',
      '10.11.2026;Зачисление Аванс;;2 200,00;BYN;4 550,00',
    ].join('\n');

    const preview = detectCsvStructure(rawCsv, 'utf-8');
    expect(preview.headerRowIndex).toBe(2);
    expect(preview.delimiter).toBe(';');

    const txs = extractTransactionsFromCsv(preview, preview.mapping, 'BYN');
    expect(txs.length).toBe(2);
    expect(txs[0].amount).toBe(-1450);
    expect(txs[0].balanceAfter).toBe(2350);
    expect(txs[1].amount).toBe(2200);
    expect(txs[1].balanceAfter).toBe(4550);
  });

  it('extracts transactions from PDF text lines', () => {
    const lines = [
      'Выписка за период 01.11.2026 - 30.11.2026',
      '05.11.2026  Оплата Аренда квартиры  -1 450.00 BYN  3 100.00',
      '10.11.2026  Зачисление Зарплата  4 600.00 BYN  7 700.00',
    ];

    const txs = extractTransactionsFromPdfLines(lines, 'BYN');
    expect(txs.length).toBe(2);
    expect(txs[0].date).toBe('2026-11-05');
    expect(txs[0].amount).toBe(-1450);
    expect(txs[0].balanceAfter).toBe(3100);
    expect(txs[1].amount).toBe(4600);
    expect(txs[1].balanceAfter).toBe(7700);
  });
});
