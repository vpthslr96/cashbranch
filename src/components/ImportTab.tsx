import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Landmark,
  PieChart,
  Plus,
  Repeat,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { getTodayIso } from '../engine/dateUtils';
import type { ExcelWorkbookData } from '../engine/excelReader';
import {
  buildSpendAudit,
  getDefaultTierForCategory,
  SPEND_CATEGORIES,
  SPEND_CATEGORY_MAP,
  SPEND_TIER_LABELS,
} from '../engine/spendAudit';
import {
  analyzeStatement,
  guessCategory,
  normalizeMerchant,
  RecurringCandidate,
} from '../engine/statementAnalyzer';
import {
  createSampleStatementCsv,
  CsvColumnMapping,
  decodeFileBuffer,
  detectCsvStructure,
  detectTabularStructure,
  extractTransactionsFromCsv,
  extractTransactionsFromExcelLines,
  extractTransactionsFromPdfRows,
  ParsedCsvPreview,
  RawTransaction,
} from '../engine/statementParser';
import { storedToRawTransactions } from '../engine/statementStore';
import { useFinanceStore } from '../store/useFinanceStore';
import { RecurrenceFrequency, Scenario, SimulationResult, SpendCategory } from '../types/finance';
import { formatFullRuDate, formatMoney } from '../utils/format';

interface ImportTabProps {
  activeScenario: Scenario;
  sim: SimulationResult;
}

const FREQ_LABELS: Record<RecurrenceFrequency, string> = {
  daily: 'Ежедневно',
  weekly: 'Раз в неделю',
  biweekly: 'Раз в 2 нед.',
  monthly: 'Ежемесячно',
  quarterly: 'Раз в квартал',
  yearly: 'Раз в год',
};

const RU_MONTH_NAMES = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
];

function formatMonthPill(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  return `${RU_MONTH_NAMES[idx] ?? m} ${y}`;
}

export const ImportTab: React.FC<ImportTabProps> = ({ activeScenario, sim }) => {
  const {
    data,
    addFlow,
    updateFlow,
    calibrateAccountBalance,
    upsertMerchantRule,
    deleteMerchantRule,
    mergeImportedTransactions,
    replaceLastImportBatch,
    clearImportedTransactions,
    applyLeakSavingsToScenario,
  } = useFinanceStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [sourceKind, setSourceKind] = useState<'tabular' | 'pdf' | null>(null);
  const [parseMode, setParseMode] = useState<'columns' | 'lines'>('columns');
  const [excelWorkbook, setExcelWorkbook] = useState<ExcelWorkbookData | null>(null);
  const [activeSheet, setActiveSheet] = useState<string>('');
  const [csvPreview, setCsvPreview] = useState<ParsedCsvPreview | null>(null);
  const [mapping, setMapping] = useState<CsvColumnMapping | null>(null);
  const [lastAddedIds, setLastAddedIds] = useState<string[]>([]);
  const [pdfMeta, setPdfMeta] = useState<{
    detectedColumns: string[];
    rawSampleLines: string[];
  } | null>(null);

  const [auditMonth, setAuditMonth] = useState<string>('all');
  const [cutPct, setCutPct] = useState<number>(30);
  const [txSearch, setTxSearch] = useState('');
  const [txFilter, setTxFilter] = useState<
    'all' | 'expense' | 'income' | 'uncategorized' | 'cuttable'
  >('all');
  const [categoryOverrides, setCategoryOverrides] = useState<Record<string, SpendCategory>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [addedTxIds, setAddedTxIds] = useState<Set<string>>(new Set());
  const [targetAccountId, setTargetAccountId] = useState<string>(data.accounts[0]?.id ?? '');
  const [feedback, setFeedback] = useState<string | null>(null);
  const opsSectionRef = useRef<HTMLDetailsElement>(null);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const currentUploadTxs = useMemo(() => {
    if (sourceKind === 'tabular' && parseMode === 'lines' && csvPreview?.allRows) {
      return extractTransactionsFromExcelLines(csvPreview.allRows, data.baseCurrency);
    }
    if (sourceKind === 'tabular' && csvPreview && mapping) {
      return extractTransactionsFromCsv(csvPreview, mapping, data.baseCurrency);
    }
    return [];
  }, [sourceKind, parseMode, csvPreview, mapping, data.baseCurrency]);

  const transactions = useMemo(
    () => storedToRawTransactions(data.importedTransactions ?? []),
    [data.importedTransactions],
  );

  const analysis = useMemo(
    () =>
      analyzeStatement(
        transactions,
        data.recurringFlows,
        data.baseCurrency,
        data.fxRates,
        csvPreview?.preambleEndingBalance ?? data.lastStatementEndingBalance,
      ),
    [
      transactions,
      data.recurringFlows,
      data.baseCurrency,
      data.fxRates,
      csvPreview?.preambleEndingBalance,
      data.lastStatementEndingBalance,
    ],
  );

  const merchantRules = data.merchantRules ?? [];

  const audit = useMemo(
    () =>
      buildSpendAudit(
        analysis.transactions,
        merchantRules,
        data.baseCurrency,
        data.fxRates,
        auditMonth,
      ),
    [analysis.transactions, merchantRules, data.baseCurrency, data.fxRates, auditMonth],
  );

  const syncDefaultSelection = (candidates: RecurringCandidate[]) => {
    const next = new Set<string>();
    for (const c of candidates) {
      if (!c.alreadyExists) next.add(c.id);
    }
    setSelectedIds(next);
    setAddedTxIds(new Set());
    setCategoryOverrides({});
    setAuditMonth('all');
    setTxFilter('all');
  };

  const persistAndAnalyze = (
    incomingTxs: RawTransaction[],
    sourceFileLabel: string,
    preambleBal?: ParsedCsvPreview['preambleEndingBalance'],
    replacePrevIds?: string[],
  ) => {
    const endingBal = preambleBal
      ? {
          amount: preambleBal.amount,
          currency: preambleBal.currency,
          date:
            preambleBal.date ??
            incomingTxs[incomingTxs.length - 1]?.date ??
            getTodayIso(),
        }
      : undefined;

    const saveRes =
      replacePrevIds !== undefined
        ? replaceLastImportBatch(replacePrevIds, incomingTxs, sourceFileLabel, endingBal)
        : mergeImportedTransactions(incomingTxs, sourceFileLabel, endingBal);

    setLastAddedIds(saveRes.addedIds);
    showToast(
      `Сохранено: +${saveRes.added} опер.${
        saveRes.skippedDuplicates > 0 ? ` (дублей пропущено: ${saveRes.skippedDuplicates})` : ''
      }`,
    );

    const res = analyzeStatement(
      incomingTxs,
      data.recurringFlows,
      data.baseCurrency,
      data.fxRates,
      endingBal,
    );
    syncDefaultSelection(res.recurringCandidates);
  };

  const applyTabularPreview = (
    preview: ParsedCsvPreview,
    sourceFileLabel: string,
    replacePrevIds?: string[],
  ) => {
    setSourceKind('tabular');
    setCsvPreview(preview);
    setMapping(preview.mapping);
    setPdfMeta(null);

    const colTxs = extractTransactionsFromCsv(preview, preview.mapping, data.baseCurrency);
    const lineTxs = preview.allRows
      ? extractTransactionsFromExcelLines(preview.allRows, data.baseCurrency)
      : [];

    const useLines =
      (colTxs.length === 0 && lineTxs.length > 0) ||
      (lineTxs.length > 0 && lineTxs.length > colTxs.length * 2);

    setParseMode(useLines ? 'lines' : 'columns');
    const chosenTxs = useLines ? lineTxs : colTxs;
    persistAndAnalyze(chosenTxs, sourceFileLabel, preview.preambleEndingBalance, replacePrevIds);
  };

  const updateActiveMapping = (nextMapping: CsvColumnMapping) => {
    setMapping(nextMapping);
    if (csvPreview) {
      const txs = extractTransactionsFromCsv(csvPreview, nextMapping, data.baseCurrency);
      const res = replaceLastImportBatch(
        lastAddedIds,
        txs,
        fileName ?? undefined,
        csvPreview.preambleEndingBalance
          ? {
              amount: csvPreview.preambleEndingBalance.amount,
              currency: csvPreview.preambleEndingBalance.currency,
              date:
                csvPreview.preambleEndingBalance.date ??
                txs[txs.length - 1]?.date ??
                getTodayIso(),
            }
          : undefined,
      );
      setLastAddedIds(res.addedIds);
    }
  };

  const switchParseMode = (mode: 'columns' | 'lines') => {
    setParseMode(mode);
    if (!csvPreview) return;
    const txs =
      mode === 'lines' && csvPreview.allRows
        ? extractTransactionsFromExcelLines(csvPreview.allRows, data.baseCurrency)
        : mapping
          ? extractTransactionsFromCsv(csvPreview, mapping, data.baseCurrency)
          : [];
    const res = replaceLastImportBatch(lastAddedIds, txs, fileName ?? undefined);
    setLastAddedIds(res.addedIds);
  };

  const processFile = async (file: File) => {
    setError(null);
    setLoading(true);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const lowerName = file.name.toLowerCase();
      const isPdf = lowerName.endsWith('.pdf') || file.type === 'application/pdf';
      const isExcel =
        lowerName.endsWith('.xlsx') ||
        lowerName.endsWith('.xls') ||
        lowerName.endsWith('.ods') ||
        file.type.includes('spreadsheet') ||
        file.type.includes('excel');

      if (isPdf) {
        const { readPdfRows } = await import('../engine/pdfReader');
        const rows = await readPdfRows(buffer);
        const parsed = extractTransactionsFromPdfRows(rows, data.baseCurrency);
        if (parsed.transactions.length === 0) {
          setError(
            'Не удалось найти операции в PDF. Рекомендуем выгрузить выписку в Excel (.xlsx) или CSV.',
          );
        }
        setSourceKind('pdf');
        setExcelWorkbook(null);
        setActiveSheet('');
        setCsvPreview(null);
        setMapping(null);
        setPdfMeta({
          detectedColumns: parsed.detectedColumns,
          rawSampleLines: parsed.rawSampleLines,
        });
        persistAndAnalyze(parsed.transactions, file.name);
      } else if (isExcel) {
        const { readExcelWorkbook } = await import('../engine/excelReader');
        const wb = await readExcelWorkbook(buffer);
        setExcelWorkbook(wb);
        setActiveSheet(wb.defaultSheet);
        const sheetRows = wb.sheets[wb.defaultSheet] ?? [];
        const preview = detectTabularStructure(sheetRows, { sourceFormat: 'excel' });
        applyTabularPreview(preview, file.name);
      } else {
        setExcelWorkbook(null);
        setActiveSheet('');
        const { text, encoding } = decodeFileBuffer(buffer);
        const preview = detectCsvStructure(text, encoding);
        applyTabularPreview(preview, file.name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка чтения файла');
    } finally {
      setLoading(false);
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!excelWorkbook) return;
    setActiveSheet(sheetName);
    const sheetRows = excelWorkbook.sheets[sheetName] ?? [];
    const preview = detectTabularStructure(sheetRows, { sourceFormat: 'excel' });
    applyTabularPreview(preview, fileName ?? 'excel', lastAddedIds);
  };

  const handleHeaderRowChange = (newHeaderIdx: number) => {
    if (!csvPreview?.allRows) return;
    const nextPreview = detectTabularStructure(csvPreview.allRows, {
      encoding: csvPreview.encoding,
      delimiter: csvPreview.delimiter,
      sourceFormat: csvPreview.sourceFormat,
      forcedHeaderRowIndex: newHeaderIdx,
    });
    setCsvPreview(nextPreview);
    updateActiveMapping(nextPreview.mapping);
  };

  const handleLoadSample = () => {
    setError(null);
    setExcelWorkbook(null);
    setActiveSheet('');
    const today = getTodayIso();
    const csvText = createSampleStatementCsv(today);
    const preview = detectCsvStructure(csvText, 'utf-8');
    setFileName('sample-bank-statement-3m.csv');
    applyTabularPreview(preview, 'sample-bank-statement-3m.csv');
  };

  const toggleCandidate = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleImportFlows = () => {
    const chosen = analysis.recurringCandidates.filter((c) => selectedIds.has(c.id));
    if (chosen.length === 0) return;
    const today = getTodayIso();
    for (const c of chosen) {
      addFlow(
        {
          name: c.name,
          kind: c.kind,
          category: c.category,
          amount: c.amount,
          currency: c.currency,
          frequency: c.frequency,
          dayOfMonth: c.dayOfMonth,
          dayOfWeek: c.dayOfWeek,
          startDate: today,
          annualGrowthPct: 0,
          essential: c.essential,
          enabled: true,
        },
        !activeScenario.isBase,
      );
    }
    showToast(`Добавлено потоков в модель: ${chosen.length}`);
  };

  const handleApplyLivingBuffer = () => {
    const weekly = Math.round(analysis.livingBuffer.weeklyAverage);
    if (weekly <= 0) return;
    const existingLiving = data.recurringFlows.find(
      (f) => f.kind === 'expense' && f.category === 'living' && f.frequency === 'weekly',
    );
    if (existingLiving) {
      updateFlow(existingLiving.id, { amount: weekly });
      showToast(
        `Обновлён поток «${existingLiving.name}»: ${formatMoney(weekly, data.baseCurrency)}/нед`,
      );
    } else {
      addFlow({
        name: 'Еда и повседневные траты',
        kind: 'expense',
        category: 'living',
        amount: weekly,
        currency: data.baseCurrency,
        frequency: 'weekly',
        dayOfWeek: 1,
        startDate: getTodayIso(),
        annualGrowthPct: 5,
        essential: true,
        enabled: true,
      });
      showToast(`Создан еженедельный буфер: ${formatMoney(weekly, data.baseCurrency)}/нед`);
    }
  };

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return analysis.transactions.filter((tx) => {
      if (auditMonth !== 'all' && tx.amount < 0 && !tx.date.startsWith(auditMonth)) return false;
      if (txFilter === 'income' && tx.amount <= 0) return false;
      if (txFilter === 'expense' && tx.amount >= 0) return false;
      if (txFilter === 'uncategorized') {
        if (tx.amount >= 0) return false;
        const cls = audit.classifiedMap[tx.id];
        if (!cls || cls.category !== 'uncategorized') return false;
      }
      if (txFilter === 'cuttable') {
        if (tx.amount >= 0) return false;
        const cls = audit.classifiedMap[tx.id];
        if (!cls || cls.tier !== 'cuttable') return false;
      }
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        (tx.merchantRaw?.toLowerCase().includes(q) ?? false) ||
        tx.date.includes(q)
      );
    });
  }, [analysis.transactions, txSearch, txFilter, auditMonth, audit.classifiedMap]);

  const handleSaveRuleForTx = (tx: RawTransaction, category: SpendCategory) => {
    const labelSource = tx.merchantRaw || tx.description;
    const clean = normalizeMerchant(labelSource);
    const pattern = clean.split(' ').slice(0, 3).join(' ').trim() || clean;
    const tier = getDefaultTierForCategory(category);
    upsertMerchantRule({
      pattern,
      category,
      tier,
      label: pattern,
    });
    showToast(`Правило сохранено: «${pattern}» → ${SPEND_CATEGORY_MAP[category].label}`);
  };

  const handlePromoteTxToFlow = (tx: RawTransaction) => {
    const labelSource = tx.merchantRaw || tx.description;
    const cleanName = normalizeMerchant(labelSource);
    const title = cleanName
      .split(' ')
      .slice(0, 5)
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
      .join(' ');
    const kind = tx.amount >= 0 ? 'income' : 'expense';
    const { category, essential } = guessCategory(title, kind);
    const day = Number(tx.date.slice(8, 10)) || 15;

    addFlow(
      {
        name: title || tx.description,
        kind,
        category,
        amount: Math.round(Math.abs(tx.amount) * 100) / 100,
        currency: tx.currency,
        frequency: 'monthly',
        dayOfMonth: day,
        startDate: getTodayIso(),
        annualGrowthPct: 0,
        essential,
        enabled: true,
      },
      !activeScenario.isBase,
    );
    setAddedTxIds((prev) => new Set(prev).add(tx.id));
    showToast(`Добавлен ежемесячный поток «${title || tx.description}»`);
  };

  const handleCalibrateAccount = () => {
    if (!analysis.detectedEndingBalance || !targetAccountId) return;
    calibrateAccountBalance(targetAccountId, analysis.detectedEndingBalance.amount);
    const acc = data.accounts.find((a) => a.id === targetAccountId);
    showToast(
      `Остаток счёта «${acc?.name ?? ''}» обновлён до ${formatMoney(analysis.detectedEndingBalance.amount, analysis.detectedEndingBalance.currency)}`,
    );
  };

  const jumpToUncategorized = () => {
    setTxFilter('uncategorized');
    if (opsSectionRef.current) {
      opsSectionRef.current.open = true;
      opsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const monthlyCutSavings = Math.round((audit.tierTotals.cuttable * cutPct) / 100);
  const monthsInScope = auditMonth === 'all' ? Math.max(1, audit.availableMonths.length) : 1;
  const perMonthCutSavings = Math.round(monthlyCutSavings / monthsInScope);

  const colSamples = useMemo(() => {
    if (!csvPreview) return [];
    return csvPreview.headers.map((_, idx) => {
      for (const row of csvPreview.rows.slice(0, 12)) {
        const val = (row[idx] ?? '').trim();
        if (val) return val.length > 26 ? `${val.slice(0, 26)}…` : val;
      }
      return '';
    });
  }, [csvPreview]);

  const formatColOption = (header: string, idx: number) => {
    const base = header || `Кол. ${idx + 1}`;
    const sample = colSamples[idx];
    return sample ? `${base} (напр.: «${sample}»)` : base;
  };

  const descLooksNumeric = useMemo(() => {
    if (sourceKind !== 'tabular' || parseMode !== 'columns' || currentUploadTxs.length === 0) {
      return false;
    }
    const sample = currentUploadTxs.slice(0, 20);
    const numOnlyCount = sample.filter((tx) => {
      const stripped = tx.description.replace(/\b(BYN|USD|EUR|RUB|RUR|USDT|Br)\b/gi, '');
      return (stripped.match(/\p{L}/gu)?.length ?? 0) < 2;
    }).length;
    return numOnlyCount / sample.length >= 0.6;
  }, [sourceKind, parseMode, currentUploadTxs]);

  const firstActiveGoal = sim.goalProgress[0] ?? null;

  const handleApplyLeakSavings = () => {
    if (perMonthCutSavings <= 0) return;
    applyLeakSavingsToScenario(perMonthCutSavings, cutPct);
    showToast(
      `Создана ветка «Экономия −${cutPct}% утечек» (+${formatMoney(perMonthCutSavings, data.baseCurrency)}/мес)`,
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-5">
      {/* Dropzone & Privacy */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void processFile(file);
        }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
          dragOver
            ? 'border-emerald-500 bg-emerald-500/10'
            : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900/60'
        }`}
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <FileSpreadsheet className="h-6 w-6" />
        </div>

        <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
          Импорт банковской выписки (Excel .xlsx/.xls, CSV, PDF)
        </h3>
        <p className="mx-auto mt-1 max-w-xl text-xs text-slate-500 dark:text-slate-400">
          Перетащите Excel или CSV из банка. Если шапка таблицы начинается не с 1-й строки или суммы
          без знака «−» — вы сможете указать колонки в 2 клика.
        </p>

        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          100% локально в браузере — файлы никуда не отправляются
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {loading ? 'Читаю файл...' : 'Выбрать файл (.xlsx / .xls / .csv / .pdf)'}
          </button>

          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-4 w-4 text-amber-500" />
            Попробовать на тестовой выписке
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.ods,.csv,.tsv,.txt,.pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,application/pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void processFile(file);
            e.target.value = '';
          }}
        />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {feedback && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-slate-900/95 px-4 py-3 text-xs font-semibold text-emerald-300 shadow-2xl backdrop-blur-md">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Universal Tabular Column Mapper (Excel / CSV) */}
      {sourceKind === 'tabular' && csvPreview && mapping && (
        <details
          open={transactions.length === 0 || descLooksNumeric}
          className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70"
        >
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-500" />
              Универсальная настройка колонок: {fileName}
            </span>
            <span className="text-[11px] font-normal text-slate-500">
              {csvPreview.sourceFormat === 'excel'
                ? `Excel · Лист «${activeSheet}»`
                : `CSV (${csvPreview.encoding.toUpperCase()})`}{' '}
              · {parseMode === 'lines' ? 'Построчный разбор' : csvPreview.headerRowIndex >= 0 ? `Строка заголовков: ${csvPreview.headerRowIndex + 1}` : 'Без шапки'} · Операций: {transactions.length}
            </span>
          </summary>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Режим разбора таблицы:
            </span>
            <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => switchParseMode('columns')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  parseMode === 'columns'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                По колонкам (таблица)
              </button>
              <button
                type="button"
                onClick={() => switchParseMode('lines')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  parseMode === 'lines'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Построчно (Excel из PDF)
              </button>
            </div>
          </div>

          {descLooksNumeric && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <span>
                Похоже, в поле <strong>«Описание / Мерчант»</strong> сейчас выбрана колонка с
                числами (суммами). Выберите ниже колонку, где указано название магазина или
                назначение платежа.
              </span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {excelWorkbook && excelWorkbook.sheetNames.length > 1 && (
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Лист Excel
                </label>
                <select
                  value={activeSheet}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {excelWorkbook.sheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {csvPreview.allRows && csvPreview.allRows.length > 1 && (
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Строка заголовков
                </label>
                <select
                  value={csvPreview.headerRowIndex}
                  onChange={(e) => handleHeaderRowChange(Number(e.target.value))}
                  className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value={-1}>Нет шапки (данные с 1-й строки)</option>
                  {csvPreview.allRows.slice(0, 40).map((row, idx) => (
                    <option key={idx} value={idx}>
                      Строка {idx + 1}: {row.filter(Boolean).slice(0, 3).join(' | ').slice(0, 36)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Дата
              </label>
              <select
                value={mapping.dateCol}
                onChange={(e) => updateActiveMapping({ ...mapping, dateCol: Number(e.target.value) })}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                    {csvPreview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {formatColOption(h, i)}
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Описание / Мерчант
              </label>
              <select
                value={mapping.descriptionCol}
                onChange={(e) =>
                  updateActiveMapping({ ...mapping, descriptionCol: Number(e.target.value) })
                }
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                    {csvPreview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {formatColOption(h, i)}
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Сумма (общая)
              </label>
              <select
                value={mapping.amountCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updateActiveMapping({ ...mapping, amountCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>— (раздельно Дебет/Кредит)</option>
                    {csvPreview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {formatColOption(h, i)}
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Тип (Приход / Расход)
              </label>
              <select
                value={mapping.typeCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updateActiveMapping({ ...mapping, typeCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>Определять по знаку / тексту</option>
                    {csvPreview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {formatColOption(h, i)}
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Расход (Дебет)
              </label>
              <select
                value={mapping.debitCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updateActiveMapping({ ...mapping, debitCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>Нет</option>
                    {csvPreview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {formatColOption(h, i)}
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Приход (Кредит)
              </label>
              <select
                value={mapping.creditCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updateActiveMapping({ ...mapping, creditCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>Нет</option>
                    {csvPreview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {formatColOption(h, i)}
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Валюта
              </label>
              <select
                value={mapping.currencyCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updateActiveMapping({ ...mapping, currencyCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>Базовая ({data.baseCurrency})</option>
                    {csvPreview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {formatColOption(h, i)}
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                MCC-код
              </label>
              <select
                value={mapping.mccCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updateActiveMapping({ ...mapping, mccCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>Нет</option>
                    {csvPreview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {formatColOption(h, i)}
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Остаток
              </label>
              <select
                value={mapping.balanceCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updateActiveMapping({ ...mapping, balanceCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>Нет</option>
                    {csvPreview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {formatColOption(h, i)}
                      </option>
                    ))}
              </select>
            </div>
          </div>

          {transactions.length === 0 && csvPreview.allRows && csvPreview.allRows.length > 0 && (
            <div className="mt-4 space-y-2">
              <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                Сырые строки из файла (первые 8) — проверьте, в каких колонках лежат дата, описание и сумма:
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
                <table className="w-full text-left text-[11px]">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {csvPreview.allRows.slice(0, 8).map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td className="whitespace-nowrap px-2 py-1 text-slate-400">#{rIdx + 1}</td>
                        {row.slice(0, 8).map((cell, cIdx) => (
                          <td key={cIdx} className="max-w-[200px] truncate px-2 py-1 text-slate-700 dark:text-slate-300">
                            {cell || '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {transactions.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Дата</th>
                    <th className="px-3 py-2 font-medium">Описание</th>
                    <th className="px-3 py-2 text-right font-medium">Сумма</th>
                    <th className="px-3 py-2 text-right font-medium">Остаток</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {transactions.slice(0, 5).map((tx) => (
                    <tr key={tx.id}>
                      <td className="whitespace-nowrap px-3 py-1.5 text-slate-600 dark:text-slate-300">
                        {tx.date}
                      </td>
                      <td className="max-w-xs truncate px-3 py-1.5 text-slate-800 dark:text-slate-200">
                        {tx.description}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 py-1.5 text-right font-semibold tabular-nums ${
                          tx.amount >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {formatMoney(tx.amount, tx.currency, { signed: true, decimals: 2 })}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-slate-500">
                        {tx.balanceAfter !== undefined
                          ? formatMoney(tx.balanceAfter, tx.currency, { decimals: 2 })
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </details>
      )}

      {/* Analysis Results */}
      {transactions.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/50">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              Сохранено в локальной базе: <strong className="text-slate-900 dark:text-white">{transactions.length}</strong> опер.
            </span>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Очистить всю сохранённую историю операций?')) {
                  clearImportedTransactions();
                  setLastAddedIds([]);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Очистить историю
            </button>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
              <div className="text-xs text-slate-500 dark:text-slate-400">Период выписки</div>
              <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {analysis.dateFrom ? formatFullRuDate(analysis.dateFrom) : '—'} —{' '}
                {analysis.dateTo ? formatFullRuDate(analysis.dateTo) : '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Операций: {transactions.length}
                {analysis.transferCount > 0
                  ? ` · отфильтровано переводов: ${analysis.transferCount}`
                  : ''}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
              <div className="text-xs text-slate-500 dark:text-slate-400">Поступления</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                +{formatMoney(analysis.totalIncome, data.baseCurrency)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">Без внутренних переводов</div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
              <div className="text-xs text-slate-500 dark:text-slate-400">Расходы</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
                −{formatMoney(analysis.totalExpense, data.baseCurrency)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">Регулярные + повседневные</div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
              <div className="text-xs text-slate-500 dark:text-slate-400">Остаток на конец</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {analysis.detectedEndingBalance
                  ? formatMoney(
                      analysis.detectedEndingBalance.amount,
                      analysis.detectedEndingBalance.currency,
                    )
                  : 'Не найден'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {analysis.detectedEndingBalance
                  ? `На ${formatFullRuDate(analysis.detectedEndingBalance.date)}`
                  : 'Нет колонки остатка'}
              </div>
            </div>
          </div>

          {/* Куда уходят деньги и что урезать (Spend Leak Audit) */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <PieChart className="h-4 w-4 text-emerald-500" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Куда уходят деньги и что можно урезать
                  </h4>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    Разобрано {audit.categorizedPct}%
                  </span>
                  {audit.uncategorizedCount > 0 && (
                    <button
                      type="button"
                      onClick={jumpToUncategorized}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-600 hover:bg-amber-500/25 dark:text-amber-300"
                    >
                      <AlertCircle className="h-3 w-3" />
                      Неразобранное: {audit.uncategorizedCount}
                    </button>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Разделение по срезаемости: обязательная база, гибкие нужды и чистые «утечки».
                </p>
              </div>

              {/* Month filter pills */}
              {audit.availableMonths.length > 1 && (
                <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setAuditMonth('all')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      auditMonth === 'all'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                  >
                    Весь период
                  </button>
                  {audit.availableMonths.map((ym) => (
                    <button
                      key={ym}
                      type="button"
                      onClick={() => setAuditMonth(ym)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        auditMonth === ym
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {formatMonthPill(ym)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 3 Tier Cards + Cuttable Simulator */}
            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {SPEND_TIER_LABELS.fixed}
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatMoney(audit.tierTotals.fixed, data.baseCurrency)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {audit.tierShares.fixed}% от расходов · жильё, долги, связь
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5">
                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {SPEND_TIER_LABELS.essential_flex}
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatMoney(audit.tierTotals.essential_flex, data.baseCurrency)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {audit.tierShares.essential_flex}% · продукты, аптеки, транспорт
                </div>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5">
                <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  {SPEND_TIER_LABELS.cuttable}
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-amber-700 dark:text-amber-300">
                  {formatMoney(audit.tierTotals.cuttable, data.baseCurrency)}
                </div>
                <div className="mt-1 text-[11px] text-amber-800/80 dark:text-amber-200/80">
                  {audit.tierShares.cuttable}% · кафе, такси, WB/Ozon, подписки
                </div>
              </div>

              <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                  <span className="inline-flex items-center gap-1">
                    <Scissors className="h-3.5 w-3.5" />
                    Если урезать утечки на {cutPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={70}
                  step={5}
                  value={cutPct}
                  onChange={(e) => setCutPct(Number(e.target.value))}
                  className="mt-2 w-full accent-blue-500"
                />
                <div className="mt-1 text-sm font-bold tabular-nums text-blue-700 dark:text-blue-300">
                  +{formatMoney(perMonthCutSavings, data.baseCurrency)}/мес
                </div>
                <div className="text-[10px] text-blue-700/80 dark:text-blue-300/80">
                  Это +{formatMoney(perMonthCutSavings * 12, data.baseCurrency)} за год
                </div>
                {firstActiveGoal && (
                  <div className="mt-1 text-[10px] text-slate-600 dark:text-slate-300">
                    Цель «{firstActiveGoal.name}»: ускорит накопление
                  </div>
                )}
                <button
                  type="button"
                  disabled={perMonthCutSavings <= 0}
                  onClick={handleApplyLeakSavings}
                  className="mt-2.5 w-full rounded-lg bg-blue-600 py-1.5 text-[11px] font-semibold text-white transition hover:bg-blue-500 disabled:opacity-40"
                >
                  Применить экономию в план
                </button>
              </div>
            </div>

            {/* Category Bars + Top 10 Places */}
            <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div>
                <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Расходы по точным категориям
                </div>
                <div className="space-y-2.5">
                  {audit.categories.map((item) => (
                    <div key={item.category}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                          <span>{item.label}</span>
                          {item.tier === 'cuttable' && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-300">
                              Утечка
                            </span>
                          )}
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                          {formatMoney(item.total, data.baseCurrency)} ({item.sharePct}%)
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${item.barColor}`}
                          style={{ width: `${Math.min(100, item.sharePct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Топ-10 мест, куда ушли деньги
                </div>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 bg-slate-50/40 dark:divide-slate-800/70 dark:border-slate-800 dark:bg-slate-950/40">
                  {audit.topMerchants.map((m, i) => (
                    <div
                      key={m.cleanKey + i}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {i + 1}. {m.name}{' '}
                          <span className="text-[10px] text-slate-400">({m.count})</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {SPEND_CATEGORY_MAP[m.category].label}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(m.total, data.baseCurrency)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* 1. Recurring Candidates */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm lg:col-span-2 dark:border-slate-800/80 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Repeat className="h-4 w-4 text-emerald-500" />
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Найденные регулярные потоки ({analysis.recurringCandidates.length})
                  </h4>
                </div>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={handleImportFlows}
                  className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40"
                >
                  Добавить выбранные ({selectedIds.size}) в модель
                </button>
              </div>

              {analysis.recurringCandidates.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                  Повторяющихся платежей с регулярным интервалом не обнаружено (нужно хотя бы 2
                  повтора за выписку).
                </p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {analysis.recurringCandidates.map((c) => {
                    const checked = selectedIds.has(c.id);
                    return (
                      <label
                        key={c.id}
                        className="flex cursor-pointer flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCandidate(c.id)}
                            className="h-4 w-4 accent-emerald-500"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {c.name}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {FREQ_LABELS[c.frequency]}
                                {c.dayOfMonth ? ` (${c.dayOfMonth}-го)` : ''}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  c.confidence === 'high'
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {c.occurrences} повтора
                              </span>
                              {c.alreadyExists && (
                                <span className="rounded bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                                  Уже есть
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`font-bold tabular-nums ${
                            c.kind === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {c.kind === 'income' ? '+' : '−'}
                          {formatMoney(c.amount, c.currency)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2 & 3. Everyday Living Buffer + Account Balance Calibration */}
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-amber-500" />
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Буфер на повседневную жизнь
                  </h4>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Посчитано по {analysis.livingBuffer.transactionCount} разовым тратам за{' '}
                  {analysis.livingBuffer.periodDays} дн.
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
                  <div>
                    <div className="text-[11px] text-slate-400">В неделю</div>
                    <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(analysis.livingBuffer.weeklyAverage, data.baseCurrency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">В месяц</div>
                    <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(analysis.livingBuffer.monthlyAverage, data.baseCurrency)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={analysis.livingBuffer.weeklyAverage <= 0}
                  onClick={handleApplyLivingBuffer}
                  className="mt-4 w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-slate-200"
                >
                  Применить как еженедельный буфер
                </button>
              </div>

              {analysis.detectedEndingBalance && data.accounts.length > 0 && (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
                  <div className="flex items-center gap-2">
                    <Landmark className="h-4 w-4 text-blue-500" />
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Калибровка остатка счёта
                    </h4>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Обновить остаток на{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {formatMoney(
                        analysis.detectedEndingBalance.amount,
                        analysis.detectedEndingBalance.currency,
                      )}
                    </strong>
                  </p>
                  <select
                    value={targetAccountId}
                    onChange={(e) => setTargetAccountId(e.target.value)}
                    className="mt-2.5 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {data.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({formatMoney(a.balance, a.currency)})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleCalibrateAccount}
                    className="mt-2.5 w-full rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
                  >
                    Обновить остаток счёта
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Interactive Operations Table with Rule Memory */}
          <details
            ref={opsSectionRef}
            open={sourceKind === 'pdf' || audit.uncategorizedCount > 0}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70"
          >
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <span>Разбор операций и правила ({analysis.transactions.length})</span>
              <span className="text-[11px] font-normal text-slate-500">
                Назначьте категорию и нажмите «Запомнить» — она применится ко всем похожим тратам
              </span>
            </summary>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Поиск по названию или дате..."
                  className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(
                  [
                    { key: 'all', label: 'Все' },
                    { key: 'expense', label: 'Расходы' },
                    { key: 'income', label: 'Доходы' },
                    {
                      key: 'uncategorized',
                      label: `Неразобранное (${audit.uncategorizedCount})`,
                    },
                    { key: 'cuttable', label: 'Утечки' },
                  ] as const
                ).map((fk) => (
                  <button
                    key={fk.key}
                    type="button"
                    onClick={() => setTxFilter(fk.key)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      txFilter === fk.key
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {fk.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 max-h-[420px] overflow-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Дата</th>
                    <th className="px-3 py-2 font-medium">Описание / Мерчант</th>
                    <th className="px-3 py-2 font-medium">Категория и правило</th>
                    <th className="px-3 py-2 text-right font-medium">Сумма</th>
                    <th className="px-3 py-2 text-right font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredTransactions.map((tx) => {
                    const labelSrc = tx.merchantRaw || tx.description;
                    const isExpense = tx.amount < 0;
                    const classified = audit.classifiedMap[tx.id];
                    const selectedCat =
                      categoryOverrides[tx.id] ?? classified?.category ?? 'uncategorized';

                    return (
                      <tr key={tx.id}>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">
                          {tx.date}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {labelSrc}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                            {tx.merchantRaw && tx.description !== tx.merchantRaw && (
                              <span>{tx.description}</span>
                            )}
                            {tx.mcc && <span>MCC {tx.mcc}</span>}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {isExpense ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                value={selectedCat}
                                onChange={(e) =>
                                  setCategoryOverrides((prev) => ({
                                    ...prev,
                                    [tx.id]: e.target.value as SpendCategory,
                                  }))
                                }
                                className="h-7 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-medium text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                              >
                                {SPEND_CATEGORIES.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleSaveRuleForTx(tx, selectedCat)}
                                title="Запомнить правило для всех похожих операций"
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                              >
                                <BookmarkCheck className="h-3 w-3" />
                                Запомнить
                              </button>
                            </div>
                          ) : (
                            <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                              Доход
                            </span>
                          )}
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums ${
                            tx.amount >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatMoney(tx.amount, tx.currency, { signed: true, decimals: 2 })}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          {addedTxIds.has(tx.id) ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" />
                              Добавлено
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handlePromoteTxToFlow(tx)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:border-emerald-500 hover:text-emerald-600 dark:border-slate-700 dark:text-slate-300 dark:hover:text-emerald-400"
                            >
                              <Plus className="h-3 w-3" />В регулярные
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>

          {/* Saved Merchant Rules Panel */}
          <details className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
            <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>Мои сохранённые правила мерчантов ({merchantRules.length})</span>
              <span className="text-[11px] font-normal text-slate-400">
                Применяются автоматически ко всем будущим выгрузкам
              </span>
            </summary>

            {merchantRules.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Пока нет сохранённых правил. Выберите категорию напротив любой операции выше и
                нажмите «Запомнить».
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {merchantRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900 dark:text-white">
                        {rule.pattern}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {SPEND_CATEGORY_MAP[rule.category]?.label ?? rule.category}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteMerchantRule(rule.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      title="Удалить правило"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </details>

          {sourceKind === 'pdf' && pdfMeta && (
            <details className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
              <summary className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300">
                Диагностика PDF (найденные колонки и первые 15 строк)
              </summary>
              <div className="mt-3 space-y-2 text-[11px]">
                <div>
                  <span className="font-semibold text-slate-500">Колонки таблицы: </span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {pdfMeta.detectedColumns.length > 0
                      ? pdfMeta.detectedColumns.join(' | ')
                      : 'Автоматический построчный разбор (шапка таблицы не распознана)'}
                  </span>
                </div>
                <pre className="max-h-48 overflow-auto rounded-lg bg-slate-50 p-2.5 text-[10px] text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                  {pdfMeta.rawSampleLines.join('\n')}
                </pre>
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
};
