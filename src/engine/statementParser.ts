import { CurrencyCode } from '../types/finance';
import { addDays, addMonths, daysInMonth, formatIsoDate } from './dateUtils';

export interface RawTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  /** > 0 for income, < 0 for expense */
  amount: number;
  currency: CurrencyCode;
  balanceAfter?: number;
  rawRow?: string[];
}

export interface CsvColumnMapping {
  dateCol: number;
  descriptionCol: number;
  amountCol: number | null;
  debitCol: number | null;
  creditCol: number | null;
  currencyCol: number | null;
  balanceCol: number | null;
}

export interface ParsedCsvPreview {
  encoding: 'utf-8' | 'windows-1251';
  delimiter: string;
  headerRowIndex: number;
  headers: string[];
  rows: string[][];
  mapping: CsvColumnMapping;
}

export function decodeFileBuffer(buffer: ArrayBuffer): {
  text: string;
  encoding: 'utf-8' | 'windows-1251';
} {
  const bytes = new Uint8Array(buffer);
  // Strip UTF-8 BOM if present
  const hasUtf8Bom =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const slice = hasUtf8Bom ? bytes.subarray(3) : bytes;

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    return { text: decoder.decode(slice), encoding: 'utf-8' };
  } catch {
    const cp1251 = new TextDecoder('windows-1251');
    return { text: cp1251.decode(slice), encoding: 'windows-1251' };
  }
}

export function parseFlexibleDate(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  // YYYY-MM-DD (optionally followed by time)
  const isoMatch = cleaned.match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)) {
      return formatIsoDate(y, m, d);
    }
    return null;
  }

  // DD.MM.YYYY or DD/MM/YYYY or DD-MM-YYYY or DD.MM.YY
  const dmyMatch = cleaned.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})(?:\s.*)?$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    let y = Number(dmyMatch[3]);
    if (y < 100) y += 2000;
    if (y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)) {
      return formatIsoDate(y, m, d);
    }
  }

  return null;
}

export function parseFlexibleAmount(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;

  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  // Normalize unicode minus
  s = s.replace(/\u2212/g, '-').replace(/\u00a0/g, ' ').replace(/\u202f/g, ' ');
  // Strip currency codes and symbols
  s = s.replace(/\b(BYN|USD|EUR|RUB|RUR|USDT|Br)\b/gi, '').replace(/[$€₽]/g, '').trim();

  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }

  // Remove spaces used as thousand separators
  s = s.replace(/\s+/g, '');
  if (!s || !/\d/.test(s)) return null;

  // Handle comma vs dot decimal separators
  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    // Whichever comes last is the decimal separator
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    // If multiple commas or 3 digits after comma with >= 1 digits before? Usually CIS uses comma as decimal: 1250,50
    const parts = s.split(',');
    if (parts.length > 2) {
      s = s.replace(/,/g, '');
    } else {
      s = s.replace(',', '.');
    }
  }

  const num = Number(s);
  if (Number.isNaN(num) || !Number.isFinite(num)) return null;
  return negative ? -Math.abs(num) : num;
}

function splitCsvLines(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }

  return rows;
}

function detectDelimiter(text: string): string {
  const sampleLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 20);

  const candidates = [';', ',', '\t'];
  let bestDelim = ';';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((l) => splitCsvLines(l, delim)[0]?.length ?? 1);
    const multiColLines = counts.filter((c) => c >= 3);
    if (multiColLines.length === 0) continue;
    const avg = multiColLines.reduce((a, b) => a + b, 0) / multiColLines.length;
    const score = multiColLines.length * avg;
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }

  return bestDelim;
}

const HEADER_KEYWORDS = [
  'дата',
  'date',
  'описание',
  'операц',
  'назначение',
  'детали',
  'контрагент',
  'description',
  'merchant',
  'сумма',
  'amount',
  'дебет',
  'кредит',
  'списание',
  'зачисление',
  'расход',
  'приход',
  'валюта',
  'currency',
  'остаток',
  'баланс',
  'balance',
];

function scoreHeaderRow(cells: string[]): number {
  let score = 0;
  for (const c of cells) {
    const low = c.toLowerCase();
    if (HEADER_KEYWORDS.some((kw) => low.includes(kw))) {
      score += 1;
    }
  }
  return score;
}

function guessMapping(headers: string[], dataRows: string[][]): CsvColumnMapping {
  const lowHeaders = headers.map((h) => h.toLowerCase());

  const findCol = (patterns: string[], exclude: number[] = []): number | null => {
    for (const pat of patterns) {
      const idx = lowHeaders.findIndex((h, i) => !exclude.includes(i) && h.includes(pat));
      if (idx !== -1) return idx;
    }
    return null;
  };

  let dateCol = findCol(['дата', 'date', 'время']);
  if (dateCol === null && dataRows.length > 0) {
    // Fallback: first column that parses as a date in sample rows
    for (let c = 0; c < headers.length; c++) {
      if (dataRows.slice(0, 5).some((r) => parseFlexibleDate(r[c] ?? '') !== null)) {
        dateCol = c;
        break;
      }
    }
  }
  if (dateCol === null) dateCol = 0;

  let descriptionCol = findCol(
    ['описание', 'назначение', 'операц', 'детали', 'контрагент', 'description', 'merchant', 'memo'],
    [dateCol],
  );
  if (descriptionCol === null) {
    descriptionCol = Math.min(1, Math.max(0, headers.length - 1));
  }

  const debitCol = findCol(['дебет', 'списание', 'расход', 'debit', 'outflow'], [dateCol, descriptionCol]);
  const creditCol = findCol(['кредит', 'зачисление', 'приход', 'credit', 'inflow'], [dateCol, descriptionCol]);
  const amountCol =
    debitCol !== null && creditCol !== null
      ? null
      : findCol(['сумма', 'amount', 'итого', 'sum'], [dateCol, descriptionCol]);

  const currencyCol = findCol(['валюта', 'currency', 'вал'], [dateCol, descriptionCol]);
  const balanceCol = findCol(['остаток', 'баланс', 'balance', 'исходящ'], [dateCol, descriptionCol]);

  return {
    dateCol,
    descriptionCol,
    amountCol,
    debitCol,
    creditCol,
    currencyCol,
    balanceCol,
  };
}

export function detectCsvStructure(
  text: string,
  encoding: 'utf-8' | 'windows-1251' = 'utf-8',
): ParsedCsvPreview {
  const delimiter = detectDelimiter(text);
  const allRows = splitCsvLines(text, delimiter);

  let headerRowIndex = 0;
  let bestScore = -1;
  const scanLimit = Math.min(15, allRows.length);

  for (let i = 0; i < scanLimit; i++) {
    const score = scoreHeaderRow(allRows[i]);
    if (score > bestScore && allRows[i].length >= 2) {
      bestScore = score;
      headerRowIndex = i;
    }
  }

  const headers = allRows[headerRowIndex] ?? [];
  const rows = allRows.slice(headerRowIndex + 1);
  const mapping = guessMapping(headers, rows);

  return {
    encoding,
    delimiter,
    headerRowIndex,
    headers,
    rows,
    mapping,
  };
}

function normalizeCurrencyCode(raw: string | undefined, fallback: CurrencyCode): CurrencyCode {
  if (!raw) return fallback;
  const up = raw.trim().toUpperCase();
  if (up === 'BR' || up === 'BYR') return 'BYN';
  if (up === 'RUR') return 'RUB';
  if (/^[A-Z]{3,4}$/.test(up)) return up;
  return fallback;
}

export function extractTransactionsFromCsv(
  preview: ParsedCsvPreview,
  mapping: CsvColumnMapping,
  fallbackCurrency: CurrencyCode,
): RawTransaction[] {
  const result: RawTransaction[] = [];

  preview.rows.forEach((row, idx) => {
    const dateRaw = row[mapping.dateCol] ?? '';
    const date = parseFlexibleDate(dateRaw);
    if (!date) return;

    const description = (row[mapping.descriptionCol] ?? '').trim() || 'Операция без описания';

    let amount: number | null = null;
    if (mapping.amountCol !== null) {
      amount = parseFlexibleAmount(row[mapping.amountCol] ?? '');
    } else {
      const debit = mapping.debitCol !== null ? parseFlexibleAmount(row[mapping.debitCol] ?? '') : null;
      const credit =
        mapping.creditCol !== null ? parseFlexibleAmount(row[mapping.creditCol] ?? '') : null;
      if (credit !== null && credit !== 0) {
        amount = Math.abs(credit);
      } else if (debit !== null && debit !== 0) {
        amount = -Math.abs(debit);
      }
    }

    if (amount === null || amount === 0) return;

    const currency =
      mapping.currencyCol !== null
        ? normalizeCurrencyCode(row[mapping.currencyCol], fallbackCurrency)
        : fallbackCurrency;

    const balanceAfter =
      mapping.balanceCol !== null
        ? (parseFlexibleAmount(row[mapping.balanceCol] ?? '') ?? undefined)
        : undefined;

    result.push({
      id: `tx-csv-${idx}`,
      date,
      description,
      amount,
      currency,
      balanceAfter,
      rawRow: row,
    });
  });

  return result;
}

const EXPENSE_HINT_RE = /(списан|оплата|покупка|комисс|платеж|платёж|выдача|снятие)/i;
const INCOME_HINT_RE = /(зачисл|пополн|зарплат|аванс|возврат|кэшбэк|cashback|процент)/i;
const PDF_PREAMBLE_RE = /^(выписка за период|период выписки|входящий остаток|исходящий остаток|итого по)/i;

export function extractTransactionsFromPdfLines(
  lines: string[],
  fallbackCurrency: CurrencyCode,
): RawTransaction[] {
  const result: RawTransaction[] = [];
  const dateRegex = /(\d{2}[.\-/]\d{2}[.\-/]\d{2,4}|\d{4}-\d{2}-\d{2})/;
  const amountRegex =
    /[+\-\u2212]?\d[\d\s\u00a0\u202f]*(?:[.,]\d{2})(?![.\-/]\d)(?:\s?(?:BYN|USD|EUR|RUB|USDT|Br|[$€₽]))?/g;

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || PDF_PREAMBLE_RE.test(trimmed)) return;

    const dateMatch = trimmed.match(dateRegex);
    if (!dateMatch) return;
    const date = parseFlexibleDate(dateMatch[1]);
    if (!date) return;

    // Strip all date substrings before scanning for monetary amounts so dates like 30.11.2026 never match as 30.11
    const withoutDates = trimmed.replace(
      /\d{2}[.\-/]\d{2}[.\-/]\d{2,4}|\d{4}-\d{2}-\d{2}/g,
      ' ',
    );

    const amountMatches = Array.from(withoutDates.matchAll(amountRegex));
    if (amountMatches.length === 0) return;

    const parsedAmounts = amountMatches
      .map((m) => ({
        raw: m[0],
        index: m.index ?? 0,
        val: parseFlexibleAmount(m[0]),
      }))
      .filter((x): x is { raw: string; index: number; val: number } => x.val !== null && x.val !== 0);

    if (parsedAmounts.length === 0) return;

    const txAmtObj = parsedAmounts[0];
    let amount = txAmtObj.val;

    // Infer sign if raw number had no explicit +/-
    const hasExplicitSign = /^[+\-\u2212]/.test(txAmtObj.raw.trim());
    if (!hasExplicitSign) {
      if (INCOME_HINT_RE.test(trimmed)) {
        amount = Math.abs(amount);
      } else if (EXPENSE_HINT_RE.test(trimmed)) {
        amount = -Math.abs(amount);
      } else {
        // Default bank statement line without '+' is usually an expense
        amount = -Math.abs(amount);
      }
    }

    const balanceAfter =
      parsedAmounts.length >= 2 ? parsedAmounts[parsedAmounts.length - 1].val : undefined;

    const curMatch = trimmed.match(/\b(BYN|USD|EUR|RUB|USDT)\b/i);
    const currency = normalizeCurrencyCode(curMatch?.[1], fallbackCurrency);

    // Build clean description by removing date and amounts
    let desc = trimmed
      .replace(dateMatch[0], ' ')
      .replace(txAmtObj.raw, ' ');
    if (parsedAmounts.length >= 2) {
      desc = desc.replace(parsedAmounts[parsedAmounts.length - 1].raw, ' ');
    }
    desc = desc.replace(/\s+/g, ' ').trim() || 'Операция из PDF';

    result.push({
      id: `tx-pdf-${idx}`,
      date,
      description: desc,
      amount,
      currency,
      balanceAfter,
    });
  });

  return result;
}

function toRuDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function createSampleStatementCsv(todayIso: string): string {
  const m2 = addMonths(todayIso, -2);
  const m1 = addMonths(todayIso, -1);
  const rows: [string, string, string, string, string][] = [];

  let balance = 2400;
  const push = (iso: string, desc: string, amt: number) => {
    balance = Math.round((balance + amt) * 100) / 100;
    const amtStr = amt.toFixed(2).replace('.', ',');
    const balStr = balance.toFixed(2).replace('.', ',');
    rows.push([toRuDate(iso), desc, amtStr, 'BYN', balStr]);
  };

  // Month -2
  push(m2.slice(0, 8) + '05', 'АРЕНДА КВАРТИРЫ (ОПЛАТА) ****4812', -1450);
  push(m2.slice(0, 8) + '07', 'ЕВРООПТ МИНСК ****4812', -112.4);
  push(m2.slice(0, 8) + '10', 'ЗАЧИСЛЕНИЕ АВАНС ООО ТЕХСОФТ', 2200);
  push(m2.slice(0, 8) + '12', 'SPOTIFY AB *SUBSCRIPTION', -22.5);
  push(m2.slice(0, 8) + '14', 'КОФЕЙНЯ ЗЕРНО МИНСК ****4812', -18.5);
  push(m2.slice(0, 8) + '16', 'ГИППО СУПЕРМАРКЕТ ****4812', -134.8);
  push(m2.slice(0, 8) + '18', 'ЕРИП МТС СВЯЗЬ И ИНТЕРНЕТ', -65);
  push(m2.slice(0, 8) + '21', 'ЯНДЕКС ТАКСИ ****4812', -24.2);
  push(m2.slice(0, 8) + '25', 'ЗАЧИСЛЕНИЕ ЗАРПЛАТА ООО ТЕХСОФТ', 4600);
  push(m2.slice(0, 8) + '27', 'ПЕРЕВОД МЕЖДУ СЧЕТАМИ НА КОПИЛКУ', -1000);

  // Month -1
  push(m1.slice(0, 8) + '05', 'АРЕНДА КВАРТИРЫ (ОПЛАТА) ****4812', -1450);
  push(m1.slice(0, 8) + '08', 'КОРОНА ТЦ МИНСК ****4812', -145.6);
  push(m1.slice(0, 8) + '10', 'ЗАЧИСЛЕНИЕ АВАНС ООО ТЕХСОФТ', 2200);
  push(m1.slice(0, 8) + '12', 'SPOTIFY AB *SUBSCRIPTION', -22.5);
  push(m1.slice(0, 8) + '15', 'ЯНДЕКС ТАКСИ ****4812', -31.0);
  push(m1.slice(0, 8) + '18', 'ЕРИП МТС СВЯЗЬ И ИНТЕРНЕТ', -65);
  push(m1.slice(0, 8) + '20', 'ЕВРООПТ МИНСК ****4812', -126.9);
  push(m1.slice(0, 8) + '25', 'ЗАЧИСЛЕНИЕ ЗАРПЛАТА ООО ТЕХСОФТ', 4600);
  push(m1.slice(0, 8) + '28', 'АПТЕКА ПЛАНЕТА ЗДОРОВЬЯ ****4812', -48.3);

  // Current month
  push(addDays(todayIso, -18), 'АРЕНДА КВАРТИРЫ (ОПЛАТА) ****4812', -1450);
  push(addDays(todayIso, -14), 'ЗАЧИСЛЕНИЕ АВАНС ООО ТЕХСОФТ', 2200);
  push(addDays(todayIso, -11), 'SPOTIFY AB *SUBSCRIPTION', -22.5);
  push(addDays(todayIso, -8), 'ЕРИП МТС СВЯЗЬ И ИНТЕРНЕТ', -65);
  push(addDays(todayIso, -5), 'СОСЕДИ СУПЕРМАРКЕТ ****4812', -98.4);
  push(addDays(todayIso, -2), 'КОФЕЙНЯ ЗЕРНО МИНСК ****4812', -16.0);
  push(todayIso, 'ЗАЧИСЛЕНИЕ ЗАРПЛАТА ООО ТЕХСОФТ', 4600);

  const header = 'Выписка по карт-счёту №BY86ALFA301400001234\nПериод: 3 месяца\nДата;Описание операции;Сумма;Валюта;Остаток';
  const body = rows.map((r) => r.join(';')).join('\n');
  return `${header}\n${body}`;
}
