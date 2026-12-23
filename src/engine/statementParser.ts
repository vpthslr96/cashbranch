import { CurrencyCode } from '../types/finance';
import { addDays, addMonths, daysInMonth, formatIsoDate } from './dateUtils';
import type { PdfRow, PdfTextItem } from './pdfReader';

export interface RawTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  merchantRaw?: string;
  operationType?: string;
  mcc?: string;
  /** > 0 for income, < 0 for expense */
  amount: number;
  currency: CurrencyCode;
  balanceAfter?: number;
  rawRow?: string[];
}

export interface PdfParseResult {
  transactions: RawTransaction[];
  detectedColumns: string[];
  rawSampleLines: string[];
}

export interface CsvColumnMapping {
  dateCol: number;
  descriptionCol: number;
  amountCol: number | null;
  debitCol: number | null;
  creditCol: number | null;
  typeCol: number | null;
  currencyCol: number | null;
  balanceCol: number | null;
  mccCol: number | null;
}

export interface ParsedCsvPreview {
  encoding: 'utf-8' | 'windows-1251';
  delimiter: string;
  sourceFormat?: 'csv' | 'excel';
  allRows?: string[][];
  headerRowIndex: number;
  headers: string[];
  rows: string[][];
  mapping: CsvColumnMapping;
  preambleEndingBalance?: {
    amount: number;
    currency: CurrencyCode;
    date?: string;
  };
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

  // Excel serial date number (e.g. 45321 or 45321.5)
  if (/^\d{5}(?:\.\d+)?$/.test(cleaned)) {
    const serial = Number(cleaned);
    if (serial >= 35000 && serial <= 65000) {
      const wholeDays = Math.floor(serial);
      const utcMs = Date.UTC(1899, 11, 30) + wholeDays * 86_400_000;
      const dt = new Date(utcMs);
      return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    }
  }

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
      } else if (ch === '\r' && next === '\n') {
        cell += ' ';
        i++;
      } else if (ch === '\r' || ch === '\n') {
        cell += ' ';
      } else {
        cell += ch;
      }
      continue;
    }

    const pushCell = () => {
      row.push(cell.replace(/\s+/g, ' ').trim());
      cell = '';
    };

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      pushCell();
    } else if (ch === '\r' && next === '\n') {
      pushCell();
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      i++;
    } else if (ch === '\n' || ch === '\r') {
      pushCell();
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.replace(/\s+/g, ' ').trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }

  return rows;
}

function detectDelimiter(text: string): string {
  const sampleText = text.slice(0, 6000);
  const candidates = [';', ',', '\t'];
  let bestDelim = ';';
  let bestScore = -1;

  for (const delim of candidates) {
    const parsed = splitCsvLines(sampleText, delim).slice(0, 35);
    const multiColRows = parsed.filter((r) => r.length >= 2);
    if (multiColRows.length === 0) continue;
    const avg =
      multiColRows.reduce((a, r) => a + r.length, 0) / multiColRows.length;
    const score = multiColRows.length * avg;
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
  'примечан',
  'содержан',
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
  'тип',
  'направлен',
  'валюта',
  'currency',
  'остаток',
  'баланс',
  'balance',
  'mcc',
  'мсс',
];

function scoreHeaderRow(cells: string[]): number {
  const nonEmpty = cells.filter((c) => c.trim().length > 0);
  if (nonEmpty.length < 2) return -1;

  for (const c of nonEmpty) {
    const trimmed = c.trim();
    if (PDF_ROW_START_DATE_RE.test(trimmed) || parseFlexibleDate(trimmed) !== null) {
      return -1;
    }
  }

  let score = 0;
  for (const c of nonEmpty) {
    const low = c.toLowerCase();
    if (HEADER_KEYWORDS.some((kw) => low.includes(kw))) {
      score += 1;
    }
  }
  return score;
}

function isDateLikeColumn(colIdx: number, dataRows: string[][]): boolean {
  const sample = dataRows.slice(0, 25).map((r) => (r[colIdx] ?? '').trim()).filter(Boolean);
  if (sample.length === 0) return false;
  const hits = sample.filter((v) => parseFlexibleDate(v) !== null).length;
  return hits / sample.length >= 0.5;
}

function isAmountLikeColumn(colIdx: number, dataRows: string[][]): boolean {
  const sample = dataRows.slice(0, 25).map((r) => (r[colIdx] ?? '').trim()).filter(Boolean);
  if (sample.length === 0) return false;
  const hits = sample.filter(
    (v) => parseFlexibleAmount(v) !== null && parseFlexibleDate(v) === null,
  ).length;
  return hits / sample.length >= 0.5;
}

function isCurrencyLikeColumn(colIdx: number, dataRows: string[][]): boolean {
  const sample = dataRows.slice(0, 25).map((r) => (r[colIdx] ?? '').trim()).filter(Boolean);
  if (sample.length === 0) return false;
  const hits = sample.filter((v) => /^(BYN|USD|EUR|RUB|RUR|USDT|Br)$/i.test(v)).length;
  return hits / sample.length >= 0.5;
}

function avgLetterCount(colIdx: number, dataRows: string[][]): number {
  const sample = dataRows.slice(0, 25).map((r) => (r[colIdx] ?? '').trim()).filter(Boolean);
  if (sample.length === 0) return 0;
  let total = 0;
  for (const v of sample) {
    const withoutCur = v.replace(/\b(BYN|USD|EUR|RUB|RUR|USDT|Br)\b/gi, '');
    total += withoutCur.match(/\p{L}/gu)?.length ?? 0;
  }
  return total / sample.length;
}

const DESC_EXCLUDED_HEADER_RE =
  /(сумма|amount|дата|date|время|валют|currency|остаток|баланс|balance|дебет|кредит|debit|credit|mcc|мсс|^№$|^номер)/i;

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
    for (let c = 0; c < headers.length; c++) {
      if (isDateLikeColumn(c, dataRows)) {
        dateCol = c;
        break;
      }
    }
  }
  if (dateCol === null) dateCol = 0;

  const excludedForDesc: number[] = [dateCol];
  for (let c = 0; c < headers.length; c++) {
    if (c === dateCol) continue;
    const hdr = headers[c] ?? '';
    if (
      DESC_EXCLUDED_HEADER_RE.test(hdr) ||
      isAmountLikeColumn(c, dataRows) ||
      isDateLikeColumn(c, dataRows) ||
      isCurrencyLikeColumn(c, dataRows)
    ) {
      excludedForDesc.push(c);
    }
  }

  let descriptionCol = findCol(
    [
      'описание',
      'назначение',
      'содержан',
      'детали',
      'контрагент',
      'мерчант',
      'торгов',
      'место',
      'наименован',
      'получател',
      'информац',
      'комментар',
      'примечан',
      'description',
      'merchant',
      'memo',
      'details',
      'операц',
    ],
    excludedForDesc,
  );
  if (descriptionCol === null && headers.length > 1) {
    const candidates = headers
      .map((_, c) => c)
      .filter((c) => !excludedForDesc.includes(c));
    const pool =
      candidates.length > 0
        ? candidates
        : headers.map((_, c) => c).filter((c) => c !== dateCol);
    let bestCol = pool[0] ?? Math.min(1, Math.max(0, headers.length - 1));
    let bestLetters = -1;
    for (const c of pool) {
      const letters = avgLetterCount(c, dataRows);
      if (letters > bestLetters) {
        bestLetters = letters;
        bestCol = c;
      }
    }
    descriptionCol = bestCol;
  }
  if (descriptionCol === null) {
    descriptionCol = Math.min(1, Math.max(0, headers.length - 1));
  }

  const debitCol = findCol(
    ['дебет', 'списание', 'расход', 'debit', 'outflow'],
    [dateCol, descriptionCol],
  );
  const creditCol = findCol(
    ['кредит', 'зачисление', 'приход', 'credit', 'inflow'],
    [dateCol, descriptionCol],
  );

  let amountCol: number | null = null;
  if (debitCol === null || creditCol === null) {
    const amtPatterns = ['сумма в валюте сч', 'сумма по сч', 'сумма', 'amount', 'итого', 'sum'];
    for (const pat of amtPatterns) {
      const idx = lowHeaders.findIndex(
        (h, i) =>
          i !== dateCol &&
          i !== descriptionCol &&
          h.includes(pat) &&
          (dataRows.length === 0 || isAmountLikeColumn(i, dataRows)),
      );
      if (idx !== -1) {
        amountCol = idx;
        break;
      }
    }
    if (amountCol === null) {
      amountCol = findCol(amtPatterns, [dateCol, descriptionCol]);
    }
  }

  const typeCol = findCol(
    ['тип', 'направлен', 'вид операц', 'дт/кт', 'd/c', 'type', 'direction'],
    [dateCol, descriptionCol],
  );
  let currencyCol = findCol(['валюта', 'currency', 'вал'], [dateCol, descriptionCol]);
  if (currencyCol === null && dataRows.length > 0) {
    for (let c = 0; c < headers.length; c++) {
      if (c === dateCol || c === descriptionCol) continue;
      if (isCurrencyLikeColumn(c, dataRows)) {
        currencyCol = c;
        break;
      }
    }
  }
  let balanceCol = findCol(
    ['остаток', 'баланс', 'balance', 'исходящ'],
    [dateCol, descriptionCol],
  );
  const mccCol = findCol(['mcc', 'мсс'], [dateCol, descriptionCol]);

  // Fallback for headerless sheets: infer amountCol (and balanceCol) from numeric data columns
  if (amountCol === null && debitCol === null && creditCol === null && dataRows.length > 0) {
    const numericCols: number[] = [];
    for (let c = 0; c < headers.length; c++) {
      if (c === dateCol || c === descriptionCol || c === currencyCol || c === mccCol) continue;
      if (isAmountLikeColumn(c, dataRows)) numericCols.push(c);
    }
    if (numericCols.length > 0) {
      amountCol = numericCols[0];
      if (balanceCol === null && numericCols.length > 1) {
        balanceCol = numericCols[numericCols.length - 1];
      }
    }
  }

  return {
    dateCol,
    descriptionCol,
    amountCol,
    debitCol,
    creditCol,
    typeCol,
    currencyCol,
    balanceCol,
    mccCol,
  };
}

function extractPreambleEndingBalance(
  preambleRows: string[][],
): ParsedCsvPreview['preambleEndingBalance'] | undefined {
  let fallback: ParsedCsvPreview['preambleEndingBalance'] | undefined;
  for (const r of preambleRows) {
    const joined = r.join(' ');
    const isEndBal = /(баланс на конец|исходящий остаток|ending balance)/i.test(joined);
    const isAvailBal = /(доступный остаток|available balance)/i.test(joined);
    if (!isEndBal && !isAvailBal) continue;

    for (let i = 0; i < r.length; i++) {
      const cell = r[i].trim();
      if (!cell || /(остаток|баланс|balance)/i.test(cell)) continue;
      const amt = parseFlexibleAmount(cell);
      if (amt !== null) {
        const curMatch = cell.match(/\b(BYN|USD|EUR|RUB|RUR|USDT|Br)\b/i);
        const entry = {
          amount: amt,
          currency: normalizeCurrencyCode(curMatch?.[1], 'BYN'),
        };
        if (isEndBal) return entry;
        if (!fallback) fallback = entry;
      }
    }
  }
  return fallback;
}

export function detectTabularStructure(
  allRows: string[][],
  meta?: {
    encoding?: 'utf-8' | 'windows-1251';
    delimiter?: string;
    sourceFormat?: 'csv' | 'excel';
    forcedHeaderRowIndex?: number;
  },
): ParsedCsvPreview {
  let headerRowIndex = -1;
  if (meta?.forcedHeaderRowIndex !== undefined) {
    if (meta.forcedHeaderRowIndex === -1) {
      headerRowIndex = -1;
    } else if (meta.forcedHeaderRowIndex >= 0 && meta.forcedHeaderRowIndex < allRows.length) {
      headerRowIndex = meta.forcedHeaderRowIndex;
    }
  } else {
    let bestScore = 0;
    const scanLimit = Math.min(40, allRows.length);

    for (let i = 0; i < scanLimit; i++) {
      const score = scoreHeaderRow(allRows[i]);
      if (score > bestScore) {
        bestScore = score;
        headerRowIndex = i;
      }
    }
  }

  const maxCols = allRows.reduce((m, r) => Math.max(m, r.length), 0);
  const headers =
    headerRowIndex >= 0
      ? (allRows[headerRowIndex] ?? [])
      : Array.from({ length: maxCols }, (_, i) => `Кол. ${i + 1}`);
  const rows = headerRowIndex >= 0 ? allRows.slice(headerRowIndex + 1) : allRows;
  const mapping = guessMapping(headers, rows);
  const preambleEndingBalance =
    headerRowIndex > 0 ? extractPreambleEndingBalance(allRows.slice(0, headerRowIndex)) : undefined;

  return {
    encoding: meta?.encoding ?? 'utf-8',
    delimiter: meta?.delimiter ?? ';',
    sourceFormat: meta?.sourceFormat ?? 'csv',
    allRows,
    headerRowIndex,
    headers,
    rows,
    mapping,
    preambleEndingBalance,
  };
}

export function detectCsvStructure(
  text: string,
  encoding: 'utf-8' | 'windows-1251' = 'utf-8',
): ParsedCsvPreview {
  const delimiter = detectDelimiter(text);
  const allRows = splitCsvLines(text, delimiter);
  return detectTabularStructure(allRows, {
    encoding,
    delimiter,
    sourceFormat: 'csv',
  });
}

function normalizeCurrencyCode(raw: string | undefined, fallback: CurrencyCode): CurrencyCode {
  if (!raw) return fallback;
  const up = raw.trim().toUpperCase();
  if (up === 'BR' || up === 'BYR') return 'BYN';
  if (up === 'RUR') return 'RUB';
  if (/^[A-Z]{3,4}$/.test(up)) return up;
  return fallback;
}

const TYPE_INCOME_RE = /(зачисл|приход|пополн|кредит|credit|\bcr\b|^c$|^\+$)/i;
const TYPE_EXPENSE_RE = /(списан|расход|оплат|покуп|дебет|debit|\bdb\b|^d$|^-$)/i;

function isRepeatedHeaderOrSubheader(row: string[]): boolean {
  if (scoreHeaderRow(row) >= 2) return true;
  const joined = row.join(' ').trim().toLowerCase();
  if (!joined) return true;
  if (
    /^(дата|примечание|сумма в|валюте|счета|операции|\s)+$/i.test(joined) &&
    /(дата|примечание|сумма|валюте|счета|операции)/i.test(joined)
  ) {
    return true;
  }
  return false;
}

export function extractTransactionsFromCsv(
  preview: ParsedCsvPreview,
  mapping: CsvColumnMapping,
  fallbackCurrency: CurrencyCode,
): RawTransaction[] {
  // First stitch Tabula continuation rows (rows with empty dateCol that aren't repeated page headers)
  const stitchedRows: string[][] = [];
  for (const rawRow of preview.rows) {
    if (isRepeatedHeaderOrSubheader(rawRow)) continue;
    const dateCell = (rawRow[mapping.dateCol] ?? '').trim();
    const parsedDate = parseFlexibleDate(dateCell);
    if (parsedDate) {
      stitchedRows.push([...rawRow]);
    } else if (stitchedRows.length > 0) {
      const extraText = rawRow
        .map((c) => c.trim())
        .filter((c) => c.length > 0 && parseFlexibleAmount(c) === null)
        .join(' ');
      if (extraText) {
        const prev = stitchedRows[stitchedRows.length - 1];
        prev[mapping.descriptionCol] = [prev[mapping.descriptionCol] ?? '', extraText]
          .filter(Boolean)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
      }
    }
  }

  const result: RawTransaction[] = [];

  // Check if amountCol contains any explicit negative values across the dataset
  const amountColHasNegative =
    mapping.amountCol !== null &&
    stitchedRows.some((r) => {
      const val = parseFlexibleAmount(r[mapping.amountCol!] ?? '');
      return val !== null && val < 0;
    });

  stitchedRows.forEach((row, idx) => {
    const dateRaw = row[mapping.dateCol] ?? '';
    const date = parseFlexibleDate(dateRaw);
    if (!date) return;

    let amount: number | null = null;
    let resolvedAmountIdx: number | null = mapping.amountCol;
    let amountCellText = '';

    if (mapping.amountCol !== null) {
      const directCell = (row[mapping.amountCol] ?? '').trim();
      const directVal = parseFlexibleAmount(directCell);
      if (directVal !== null && directVal !== 0) {
        amount = directVal;
        amountCellText = directCell;
      } else if (row.length > preview.headers.length) {
        // Handle ragged Tabula rows where extra empty/split columns shifted amount cells rightwards
        const trailingAmountIndices: number[] = [];
        for (let c = mapping.dateCol + 1; c < row.length; c++) {
          const cell = (row[c] ?? '').trim();
          if (!cell || parseFlexibleDate(cell) !== null) continue;
          const val = parseFlexibleAmount(cell);
          if (val !== null && val !== 0) {
            trailingAmountIndices.push(c);
          }
        }
        if (trailingAmountIndices.length > 0) {
          // If there are 2 trailing amounts (account currency + operation currency), pick account currency (second-to-last)
          const chosenIdx =
            trailingAmountIndices.length >= 2
              ? trailingAmountIndices[trailingAmountIndices.length - 2]
              : trailingAmountIndices[trailingAmountIndices.length - 1];
          resolvedAmountIdx = chosenIdx;
          amountCellText = (row[chosenIdx] ?? '').trim();
          amount = parseFlexibleAmount(amountCellText);
        }
      }

      if (amount !== null && amount > 0) {
        if (mapping.typeCol !== null) {
          const typeVal = (row[mapping.typeCol] ?? '').trim();
          if (TYPE_EXPENSE_RE.test(typeVal)) {
            amount = -Math.abs(amount);
          } else if (TYPE_INCOME_RE.test(typeVal)) {
            amount = Math.abs(amount);
          }
        } else if (!amountColHasNegative) {
          const rowDesc = (row[mapping.descriptionCol] ?? '').trim();
          if (INCOME_HINT_RE.test(rowDesc)) {
            amount = Math.abs(amount);
          } else if (EXPENSE_HINT_RE.test(rowDesc)) {
            amount = -Math.abs(amount);
          } else {
            amount = -Math.abs(amount);
          }
        }
      }
    } else {
      const debit =
        mapping.debitCol !== null ? parseFlexibleAmount(row[mapping.debitCol] ?? '') : null;
      const credit =
        mapping.creditCol !== null ? parseFlexibleAmount(row[mapping.creditCol] ?? '') : null;
      if (credit !== null && credit !== 0) {
        amount = Math.abs(credit);
        amountCellText = row[mapping.creditCol!] ?? '';
      } else if (debit !== null && debit !== 0) {
        amount = -Math.abs(debit);
        amountCellText = row[mapping.debitCol!] ?? '';
      }
    }

    if (amount === null || amount === 0) return;

    let description = (row[mapping.descriptionCol] ?? '').trim();
    if (
      row.length > preview.headers.length &&
      resolvedAmountIdx !== null &&
      resolvedAmountIdx > mapping.dateCol + 1
    ) {
      const spanned = row
        .slice(mapping.dateCol + 1, resolvedAmountIdx)
        .map((c) => c.trim())
        .filter((c) => c.length > 0)
        .join(' ');
      if (spanned.length > description.length) {
        description = spanned;
      }
    }
    if (!description) description = 'Операция без описания';

    let currency: CurrencyCode = fallbackCurrency;
    if (mapping.currencyCol !== null) {
      currency = normalizeCurrencyCode(row[mapping.currencyCol], fallbackCurrency);
    } else if (amountCellText) {
      const cellCur = amountCellText.match(/\b(BYN|USD|EUR|RUB|RUR|USDT|Br)\b/i);
      if (cellCur) {
        currency = normalizeCurrencyCode(cellCur[1], fallbackCurrency);
      }
    }

    const balanceAfter =
      mapping.balanceCol !== null
        ? (parseFlexibleAmount(row[mapping.balanceCol] ?? '') ?? undefined)
        : undefined;

    let mcc: string | undefined;
    if (mapping.mccCol !== null && mapping.mccCol !== undefined) {
      const mccMatch = (row[mapping.mccCol] ?? '').match(/\b(\d{4})\b/);
      if (mccMatch) mcc = mccMatch[1];
    }
    if (!mcc) {
      const descMcc = description.match(/\bmcc\s*[:#]?\s*(\d{4})\b/i);
      if (descMcc) mcc = descMcc[1];
    }

    result.push({
      id: `tx-csv-${idx}`,
      date,
      description,
      mcc,
      amount,
      currency,
      balanceAfter,
      rawRow: row,
    });
  });

  return result;
}

const EXPENSE_HINT_RE = /(списан|оплата|покупка|комисс|платеж|платёж|выдача|снятие|расход|дебет)/i;
const INCOME_HINT_RE = /(зачисл|пополн|зарплат|аванс|возврат|кэшбэк|cashback|процент|приход|кредит)/i;
const PDF_PREAMBLE_RE =
  /^(выписка за период|выписка по сч[её]ту|период выписки|входящий остаток|исходящий остаток|итого за период|итого по|всего по дебету|всего по кредиту|обороты за период|страница\s+\d+|стр\.\s*\d+)/i;

const PDF_ROW_START_DATE_RE = /^\s*(\d{2}[.\-/]\d{2}[.\-/]\d{2,4}|\d{4}-\d{2}-\d{2})/;
const PDF_TIME_RE = /\b\d{2}:\d{2}(?::\d{2})?\b/g;
const PDF_PARTIAL_DATE_RE = /\b\d{1,2}\.\d{4}\b/g;
const PDF_AMOUNT_RE =
  /(?<![.\-/\d])[+\-\u2212]?\d[\d\s\u00a0\u202f]*(?:[.,]\d{1,2}(?![\d.\-/])(?:\s?(?:BYN|USD|EUR|RUB|RUR|USDT|Br|[$€₽]))?|\s+(?:BYN|USD|EUR|RUB|RUR|USDT|Br|[$€₽]))(?![\p{L}\d])/giu;

const PDF_HEADER_KEYWORDS = [
  'дата',
  'date',
  'операц',
  'описание',
  'назначение',
  'контрагент',
  'получатель',
  'место',
  'торгов',
  'категор',
  'детали',
  'дебет',
  'расход',
  'списание',
  'кредит',
  'приход',
  'зачисление',
  'сумма',
  'валюта',
  'остаток',
  'баланс',
];

interface PdfColumnCenters {
  debitX?: number;
  creditX?: number;
  amountX?: number;
  balanceX?: number;
  detailsX?: number;
  typeX?: number;
  detectedLabels: string[];
}

function detectPdfColumns(rows: PdfRow[]): {
  columns: PdfColumnCenters;
  headerTexts: Set<string>;
} {
  const headerTexts = new Set<string>();
  const columns: PdfColumnCenters = { detectedLabels: [] };

  for (const row of rows.slice(0, 35)) {
    const low = row.text.toLowerCase();
    const hits = PDF_HEADER_KEYWORDS.filter((kw) => low.includes(kw));
    if (hits.length < 2) continue;

    headerTexts.add(low);
    if (columns.detectedLabels.length === 0) {
      for (const item of row.items) {
        const s = item.str.trim();
        const sLow = s.toLowerCase();
        const centerX = item.x + item.width / 2;

        if (/(дебет|расход|списание)/i.test(sLow) && columns.debitX === undefined) {
          columns.debitX = centerX;
        } else if (/(кредит|приход|зачисл)/i.test(sLow) && columns.creditX === undefined) {
          columns.creditX = centerX;
        } else if (/(остаток|баланс|исходящ)/i.test(sLow) && columns.balanceX === undefined) {
          columns.balanceX = centerX;
        } else if (/(сумма|amount)/i.test(sLow) && columns.amountX === undefined) {
          columns.amountX = centerX;
        } else if (
          /(назначен|контрагент|получатель|место|торгов|детали|описание|мерчант)/i.test(sLow) &&
          columns.detailsX === undefined
        ) {
          columns.detailsX = centerX;
        } else if (/(тип\s+операц|вид\s+операц|операция)/i.test(sLow) && columns.typeX === undefined) {
          columns.typeX = centerX;
        }
        if (s) columns.detectedLabels.push(s);
      }
    }
  }

  return { columns, headerTexts };
}

function isPdfNoiseRow(text: string, headerTexts: Set<string>): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (PDF_PREAMBLE_RE.test(trimmed)) return true;
  if (headerTexts.has(trimmed.toLowerCase())) return true;
  return false;
}

function closestColumn(
  xCenter: number,
  candidates: { key: 'debit' | 'credit' | 'amount' | 'balance'; x: number }[],
): 'debit' | 'credit' | 'amount' | 'balance' | null {
  if (candidates.length === 0) return null;
  let best = candidates[0];
  let bestDist = Math.abs(xCenter - best.x);
  for (let i = 1; i < candidates.length; i++) {
    const dist = Math.abs(xCenter - candidates[i].x);
    if (dist < bestDist) {
      best = candidates[i];
      bestDist = dist;
    }
  }
  return best.key;
}

export function extractTransactionsFromPdfRows(
  rows: PdfRow[],
  fallbackCurrency: CurrencyCode,
): PdfParseResult {
  const { columns, headerTexts } = detectPdfColumns(rows);
  const blocks: { date: string; rows: PdfRow[] }[] = [];

  for (const row of rows) {
    if (isPdfNoiseRow(row.text, headerTexts)) continue;

    const dateMatch = row.text.match(PDF_ROW_START_DATE_RE);
    const parsedDate = dateMatch ? parseFlexibleDate(dateMatch[1]) : null;

    if (parsedDate) {
      blocks.push({ date: parsedDate, rows: [row] });
    } else if (blocks.length > 0) {
      const currentBlock = blocks[blocks.length - 1];
      const prevRow = currentBlock.rows[currentBlock.rows.length - 1];
      if (prevRow.page === row.page && prevRow.y - row.y <= 34) {
        currentBlock.rows.push(row);
      }
    }
  }

  const colCandidates: { key: 'debit' | 'credit' | 'amount' | 'balance'; x: number }[] = [];
  if (columns.debitX !== undefined) colCandidates.push({ key: 'debit', x: columns.debitX });
  if (columns.creditX !== undefined) colCandidates.push({ key: 'credit', x: columns.creditX });
  if (columns.amountX !== undefined) colCandidates.push({ key: 'amount', x: columns.amountX });
  if (columns.balanceX !== undefined) colCandidates.push({ key: 'balance', x: columns.balanceX });

  const transactions: RawTransaction[] = [];

  blocks.forEach((block, idx) => {
    const fullText = block.rows.map((r) => r.text).join(' ');
    const allItems: PdfTextItem[] = block.rows.flatMap((r) => r.items);

    const amountItems: { item: PdfTextItem; val: number; raw: string; hasCurrency: boolean }[] = [];
    for (const item of allItems) {
      const stripped = item.str
        .replace(/\d{2}[.\-/]\d{2}[.\-/]\d{2,4}|\d{4}-\d{2}-\d{2}/g, ' ')
        .replace(PDF_PARTIAL_DATE_RE, ' ')
        .replace(PDF_TIME_RE, ' ');
      const matches = Array.from(stripped.matchAll(PDF_AMOUNT_RE));
      for (const m of matches) {
        const val = parseFlexibleAmount(m[0]);
        if (val !== null && val !== 0) {
          amountItems.push({
            item,
            val,
            raw: m[0],
            hasCurrency: /(BYN|USD|EUR|RUB|RUR|USDT|Br|[$€₽])/i.test(m[0]),
          });
        }
      }
    }

    if (amountItems.length === 0) return;

    let amount: number | null = null;
    let balanceAfter: number | undefined = undefined;
    const consumedAmountRaws = new Set<string>();

    if (columns.debitX !== undefined || columns.creditX !== undefined) {
      for (const entry of amountItems) {
        const centerX = entry.item.x + entry.item.width / 2;
        const col = closestColumn(centerX, colCandidates);
        if (col === 'debit' && amount === null) {
          amount = -Math.abs(entry.val);
          consumedAmountRaws.add(entry.raw);
        } else if (col === 'credit' && amount === null) {
          amount = Math.abs(entry.val);
          consumedAmountRaws.add(entry.raw);
        } else if (col === 'balance') {
          balanceAfter = entry.val;
          consumedAmountRaws.add(entry.raw);
        } else if (col === 'amount' && amount === null) {
          amount = entry.val;
          consumedAmountRaws.add(entry.raw);
        }
      }
    }

    if (amount === null) {
      const currencyItems = amountItems.filter((a) => a.hasCurrency);
      const preferredPool = currencyItems.length > 0 ? currencyItems : amountItems;
      const first = preferredPool[0];
      amount = first.val;
      consumedAmountRaws.add(first.raw);

      const hasExplicitSign = /^[+\-\u2212]/.test(first.raw.trim());
      if (!hasExplicitSign) {
        if (INCOME_HINT_RE.test(fullText)) {
          amount = Math.abs(amount);
        } else if (EXPENSE_HINT_RE.test(fullText)) {
          amount = -Math.abs(amount);
        } else {
          amount = -Math.abs(amount);
        }
      }

      if (amountItems.length >= 2) {
        const last = amountItems[amountItems.length - 1];
        if (last !== first && Math.abs(Math.abs(last.val) - Math.abs(first.val)) > 0.01) {
          balanceAfter = last.val;
          consumedAmountRaws.add(last.raw);
        }
      }
    }

    const curMatch = fullText.match(/\b(BYN|USD|EUR|RUB|USDT)\b/i);
    const currency = normalizeCurrencyCode(curMatch?.[1], fallbackCurrency);

    const textParts: string[] = [];
    const merchantParts: string[] = [];
    const typeParts: string[] = [];

    for (const row of block.rows) {
      for (const item of row.items) {
        const cleanedItem = item.str
          .replace(/\d{2}[.\-/]\d{2}[.\-/]\d{2,4}|\d{4}-\d{2}-\d{2}/g, ' ')
          .replace(PDF_PARTIAL_DATE_RE, ' ')
          .replace(PDF_TIME_RE, ' ')
          .replace(PDF_AMOUNT_RE, ' ')
          .replace(/\s+/g, ' ')
          .trim();

        if (!cleanedItem || /^(BYN|USD|EUR|RUB|USDT|Br)$/i.test(cleanedItem)) continue;

        textParts.push(cleanedItem);
        const centerX = item.x + item.width / 2;
        if (
          columns.detailsX !== undefined &&
          (columns.typeX === undefined ||
            Math.abs(centerX - columns.detailsX) <= Math.abs(centerX - columns.typeX))
        ) {
          merchantParts.push(cleanedItem);
        } else if (columns.typeX !== undefined) {
          typeParts.push(cleanedItem);
        }
      }
    }

    const description = textParts.join(' ').replace(/\s+/g, ' ').trim() || 'Операция из PDF';
    const merchantRaw =
      merchantParts.length > 0 ? merchantParts.join(' ').replace(/\s+/g, ' ').trim() : undefined;
    const operationType =
      typeParts.length > 0 ? typeParts.join(' ').replace(/\s+/g, ' ').trim() : undefined;

    transactions.push({
      id: `tx-pdf-${idx}`,
      date: block.date,
      description,
      merchantRaw,
      operationType,
      amount,
      currency,
      balanceAfter,
    });
  });

  return {
    transactions,
    detectedColumns: columns.detectedLabels,
    rawSampleLines: rows.slice(0, 15).map((r) => r.text),
  };
}

export function extractTransactionsFromPdfLines(
  lines: string[],
  fallbackCurrency: CurrencyCode,
): RawTransaction[] {
  // Stitch non-date continuation lines onto preceding dated transaction lines
  const stitched: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || PDF_PREAMBLE_RE.test(trimmed)) continue;

    if (PDF_ROW_START_DATE_RE.test(trimmed)) {
      stitched.push(trimmed);
    } else if (stitched.length > 0) {
      stitched[stitched.length - 1] = `${stitched[stitched.length - 1]} ${trimmed}`;
    }
  }

  const result: RawTransaction[] = [];

  stitched.forEach((trimmed, idx) => {
    const dateMatch = trimmed.match(PDF_ROW_START_DATE_RE);
    if (!dateMatch) return;
    const date = parseFlexibleDate(dateMatch[1]);
    if (!date) return;

    const withoutDates = trimmed
      .replace(/\d{2}[.\-/]\d{2}[.\-/]\d{2,4}|\d{4}-\d{2}-\d{2}/g, ' ')
      .replace(PDF_PARTIAL_DATE_RE, ' ')
      .replace(PDF_TIME_RE, ' ');

    const amountMatches = Array.from(withoutDates.matchAll(PDF_AMOUNT_RE));
    if (amountMatches.length === 0) return;

    const parsedAmounts = amountMatches
      .map((m) => ({
        raw: m[0],
        index: m.index ?? 0,
        val: parseFlexibleAmount(m[0]),
        hasCurrency: /(BYN|USD|EUR|RUB|RUR|USDT|Br|[$€₽])/i.test(m[0]),
      }))
      .filter(
        (x): x is { raw: string; index: number; val: number; hasCurrency: boolean } =>
          x.val !== null && x.val !== 0,
      );

    if (parsedAmounts.length === 0) return;

    const currencyItems = parsedAmounts.filter((a) => a.hasCurrency);
    const preferredPool = currencyItems.length > 0 ? currencyItems : parsedAmounts;
    const txAmtObj = preferredPool[0];
    let amount = txAmtObj.val;

    const hasExplicitSign = /^[+\-\u2212]/.test(txAmtObj.raw.trim());
    if (!hasExplicitSign) {
      if (INCOME_HINT_RE.test(trimmed)) {
        amount = Math.abs(amount);
      } else if (EXPENSE_HINT_RE.test(trimmed)) {
        amount = -Math.abs(amount);
      } else {
        amount = -Math.abs(amount);
      }
    }

    const lastAmt = parsedAmounts[parsedAmounts.length - 1];
    const balanceAfter =
      parsedAmounts.length >= 2 &&
      lastAmt !== txAmtObj &&
      Math.abs(Math.abs(lastAmt.val) - Math.abs(txAmtObj.val)) > 0.01
        ? lastAmt.val
        : undefined;

    const curMatch = trimmed.match(/\b(BYN|USD|EUR|RUB|USDT)\b/i);
    const currency = normalizeCurrencyCode(curMatch?.[1], fallbackCurrency);

    const desc =
      withoutDates.replace(PDF_AMOUNT_RE, ' ').replace(/\s+/g, ' ').trim() || 'Операция из PDF';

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

export function extractTransactionsFromExcelLines(
  allRows: string[][],
  fallbackCurrency: CurrencyCode,
): RawTransaction[] {
  const lines: string[] = [];
  for (const row of allRows) {
    const joined = row
      .map((c) => c.trim())
      .filter((c) => c.length > 0)
      .join('  ');
    if (!joined) continue;
    for (const part of joined.split(/\r?\n/)) {
      const cleaned = part.trim();
      if (cleaned) lines.push(cleaned);
    }
  }
  return extractTransactionsFromPdfLines(lines, fallbackCurrency);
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
