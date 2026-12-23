import { describe, expect, it } from 'vitest';
import type { PdfRow } from '../pdfReader';
import {
  decodeFileBuffer,
  detectCsvStructure,
  detectTabularStructure,
  extractTransactionsFromCsv,
  extractTransactionsFromExcelLines,
  extractTransactionsFromPdfLines,
  extractTransactionsFromPdfRows,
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

  it('stitches multi-line wrapped PDF rows and uses column X coordinates for debit/credit', () => {
    const rows: PdfRow[] = [
      {
        page: 1,
        y: 700,
        text: 'Дата  Описание / Место  Расход  Приход  Остаток',
        items: [
          { str: 'Дата', x: 30, y: 700, width: 30 },
          { str: 'Описание / Место', x: 110, y: 700, width: 120 },
          { str: 'Расход', x: 330, y: 700, width: 45 },
          { str: 'Приход', x: 400, y: 700, width: 45 },
          { str: 'Остаток', x: 480, y: 700, width: 50 },
        ],
      },
      {
        page: 1,
        y: 675,
        text: '05.11.2026  Оплата товаров и услуг  125.40  2874.60',
        items: [
          { str: '05.11.2026', x: 30, y: 675, width: 60 },
          { str: 'Оплата товаров и услуг', x: 110, y: 675, width: 130 },
          { str: '125.40', x: 332, y: 675, width: 40 },
          { str: '2874.60', x: 482, y: 675, width: 45 },
        ],
      },
      {
        page: 1,
        y: 662,
        text: 'EVROOPT MINSK ****4812',
        items: [{ str: 'EVROOPT MINSK ****4812', x: 110, y: 662, width: 140 }],
      },
      {
        page: 1,
        y: 638,
        text: '10.11.2026  Зачисление  2200.00  5074.60',
        items: [
          { str: '10.11.2026', x: 30, y: 638, width: 60 },
          { str: 'Зачисление', x: 110, y: 638, width: 70 },
          { str: '2200.00', x: 402, y: 638, width: 45 },
          { str: '5074.60', x: 482, y: 638, width: 45 },
        ],
      },
      {
        page: 1,
        y: 625,
        text: 'Аванс ООО ТЕХСОФТ',
        items: [{ str: 'Аванс ООО ТЕХСОФТ', x: 110, y: 625, width: 120 }],
      },
    ];

    const parsed = extractTransactionsFromPdfRows(rows, 'BYN');
    expect(parsed.transactions.length).toBe(2);
    expect(parsed.transactions[0].amount).toBe(-125.4);
    expect(parsed.transactions[0].balanceAfter).toBe(2874.6);
    expect(parsed.transactions[0].description).toContain('EVROOPT MINSK');
    expect(parsed.transactions[1].amount).toBe(2200);
    expect(parsed.transactions[1].description).toContain('Аванс ООО ТЕХСОФТ');
  });

  it('parses 1-decimal amounts (730.8 BYN) and ignores embedded contract dates (20.07.2022)', () => {
    const rows: PdfRow[] = [
      {
        page: 1,
        y: 650,
        text: '15.01.2026  Зачисление Аванс (заработная плата) Январь, 2026 согл.дог. 1805 от 20. 07.2022  730.8 BYN  730.8 BYN',
        items: [
          { str: '15.01.2026', x: 30, y: 650, width: 60 },
          { str: 'Зачисление Аванс (заработная плата) Январь, 2026 согл.дог. 1805 от 20.', x: 100, y: 650, width: 200 },
          { str: '07.2022', x: 302, y: 650, width: 40 },
          { str: '730.8 BYN', x: 380, y: 650, width: 60 },
          { str: '730.8 BYN', x: 460, y: 650, width: 60 },
        ],
      },
    ];

    const parsed = extractTransactionsFromPdfRows(rows, 'BYN');
    expect(parsed.transactions.length).toBe(1);
    expect(parsed.transactions[0].date).toBe('2026-01-15');
    expect(parsed.transactions[0].amount).toBe(730.8);
    expect(parsed.transactions[0].balanceAfter).toBeUndefined();

    const lineTxs = extractTransactionsFromPdfLines(
      ['15.01.2026  Зачисление Аванс Январь, 2026 согл.дог. 1805 от 20.07.2022  730.8 BYN  730.8 BYN'],
      'BYN',
    );
    expect(lineTxs.length).toBe(1);
    expect(lineTxs[0].amount).toBe(730.8);
    expect(lineTxs[0].balanceAfter).toBeUndefined();
  });

  it('parses Excel tabular rows with preamble, typeCol, MCC, and serial dates', () => {
    const matrix: string[][] = [
      ['Выписка по счёту'],
      ['Клиент: Иван'],
      ['Период: 01.02.2026 - 28.02.2026'],
      ['Дата', 'Описание', 'Тип операции', 'Сумма', 'Валюта', 'MCC', 'Остаток'],
      ['46055', 'SANTA 104 MINSK', 'Списание', '45.60', 'BYN', '5411', '1954.40'],
      ['10.02.2026', 'Зарплата ООО ТехСофт', 'Зачисление', '2500.00', 'BYN', '', '4454.40'],
    ];

    const preview = detectTabularStructure(matrix, { sourceFormat: 'excel' });
    expect(preview.headerRowIndex).toBe(3);
    expect(preview.mapping.typeCol).toBe(2);
    expect(preview.mapping.mccCol).toBe(5);

    const txs = extractTransactionsFromCsv(preview, preview.mapping, 'BYN');
    expect(txs).toHaveLength(2);
    expect(txs[0].date).toBe('2026-02-02');
    expect(txs[0].amount).toBe(-45.6);
    expect(txs[0].mcc).toBe('5411');
    expect(txs[1].amount).toBe(2500);
    expect(txs[1].balanceAfter).toBe(4454.4);
  });

  it('rejects date-containing rows as headers and parses PDF-converted Excel in line mode', () => {
    const matrix: string[][] = [
      ['Выписка по счёту'],
      ['Период: 01.12.2026 - 23.12.2026'],
      ['21.12.2026 Зачисление Аванс (заработная плата) Декабрь, 2026 согл.дог. 1805 от 20.07.2022 730.8 BYN 730.8 BYN', ''],
      ['22.12.2026 Оплата товаров и услуг SANTA-104 MINSK 45.60 BYN', ''],
    ];

    const preview = detectTabularStructure(matrix, { sourceFormat: 'excel' });
    expect(preview.headerRowIndex).toBe(-1);

    const lineTxs = extractTransactionsFromExcelLines(matrix, 'BYN');
    expect(lineTxs).toHaveLength(2);
    expect(lineTxs[0].date).toBe('2026-12-21');
    expect(lineTxs[0].amount).toBe(730.8);
    expect(lineTxs[1].date).toBe('2026-12-22');
    expect(lineTxs[1].amount).toBe(-45.6);
  });

  it('infers date, description, and amount columns on headerless multi-column Excel', () => {
    const matrix: string[][] = [
      ['01.12.2026', 'SANTA-104 MINSK', '-45.60', '1954.40'],
      ['05.12.2026', 'EVROOPT MINSK', '-120.00', '1834.40'],
      ['10.12.2026', 'ЗАЧИСЛЕНИЕ АВАНС', '1500.00', '3334.40'],
    ];

    const preview = detectTabularStructure(matrix, { sourceFormat: 'excel' });
    expect(preview.headerRowIndex).toBe(-1);
    expect(preview.mapping.dateCol).toBe(0);
    expect(preview.mapping.descriptionCol).toBe(1);
    expect(preview.mapping.amountCol).toBe(2);

    const txs = extractTransactionsFromCsv(preview, preview.mapping, 'BYN');
    expect(txs).toHaveLength(3);
    expect(txs[0].amount).toBe(-45.6);
    expect(txs[2].amount).toBe(1500);
  });

  it('never picks "Сумма операции" as descriptionCol when a text description column exists', () => {
    const matrix: string[][] = [
      ['Дата операции', 'Дата отражения', 'Сумма операции', 'Валюта', 'Операция'],
      ['21.12.2026', '21.12.2026', '730.8 BYN', 'BYN', 'Зачисление Аванс (заработная плата)'],
      ['22.12.2026', '22.12.2026', '-45.60 BYN', 'BYN', 'Оплата товаров SANTA-104 MINSK'],
    ];

    const preview = detectTabularStructure(matrix, { sourceFormat: 'csv' });
    expect(preview.mapping.amountCol).toBe(2);
    expect(preview.mapping.descriptionCol).toBe(4);

    const txs = extractTransactionsFromCsv(preview, preview.mapping, 'BYN');
    expect(txs).toHaveLength(2);
    expect(txs[0].description).toContain('Зачисление Аванс');
    expect(txs[0].amount).toBe(730.8);
    expect(txs[1].description).toContain('SANTA-104');
    expect(txs[1].amount).toBe(-45.6);
  });

  it('parses ragged Tabula CSV with embedded CR headers, mid-file 9-col pages, continuation rows, and preamble ending balance', () => {
    const csv = [
      '"Клиент",ТЕСТОВЫЙ КЛИЕНТ',
      '"Баланс на конец\rпериода",557.38 BYN',
      '"Дата",Примечание,"Сумма в\rвалюте\rсчета","Сумма в\rвалюте\rоперации"',
      '23.12.2026,20261221 MINSK Покупка товара / получение услуг LOFT STOLOVAYA,-6 BYN,-6 BYN',
      '"",,,,,,,Сумма в,Сумма в',
      '"Дата",,,,Примечание,,,валюте,валюте',
      '"",,,,,,,счета,операции',
      '02.12.2026,20261128 GOROD,,MINSK,Покупка товара / получение услуг,BAR-KALYaNNAYa,,-40 BYN,-40 BYN',
      '"",MYaTA SPO,,,,,,,',
      '04.12.2026,"Зачисление Заработная плата за месяц Ноябрь, 2026","1756.22\rBYN",1756.22 BYN',
    ].join('\n');

    const preview = detectCsvStructure(csv, 'utf-8');
    expect(preview.delimiter).toBe(',');
    expect(preview.headerRowIndex).toBe(2);
    expect(preview.preambleEndingBalance).toEqual({ amount: 557.38, currency: 'BYN' });

    const txs = extractTransactionsFromCsv(preview, preview.mapping, 'BYN');
    expect(txs).toHaveLength(3);
    expect(txs[0].amount).toBe(-6);
    expect(txs[0].currency).toBe('BYN');
    expect(txs[1].amount).toBe(-40);
    expect(txs[1].description).toContain('BAR-KALYaNNAYa');
    expect(txs[1].description).toContain('MYaTA SPO');
    expect(txs[2].amount).toBe(1756.22);
  });
});
