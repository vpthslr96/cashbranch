import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Landmark,
  PieChart,
  Plus,
  Repeat,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Wallet,
} from 'lucide-react';
import { getTodayIso } from '../engine/dateUtils';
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
  extractTransactionsFromCsv,
  extractTransactionsFromPdfRows,
  ParsedCsvPreview,
  RawTransaction,
} from '../engine/statementParser';
import { useFinanceStore } from '../store/useFinanceStore';
import { FlowCategory, RecurrenceFrequency, Scenario } from '../types/finance';
import { formatFullRuDate, formatMoney } from '../utils/format';

interface ImportTabProps {
  activeScenario: Scenario;
}

const FREQ_LABELS: Record<RecurrenceFrequency, string> = {
  daily: 'Ежедневно',
  weekly: 'Раз в неделю',
  biweekly: 'Раз в 2 нед.',
  monthly: 'Ежемесячно',
  quarterly: 'Раз в квартал',
  yearly: 'Раз в год',
};

const CATEGORY_LABELS: Record<FlowCategory, string> = {
  salary: 'Зарплата',
  freelance: 'Фриланс',
  housing: 'Жильё и ЖКУ',
  living: 'Еда и жизнь',
  debt: 'Кредиты / долги',
  subscription: 'Подписки',
  savings_transfer: 'Переводы',
  other: 'Другое',
};

export const ImportTab: React.FC<ImportTabProps> = ({ activeScenario }) => {
  const { data, addFlow, updateFlow, calibrateAccountBalance } = useFinanceStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [sourceKind, setSourceKind] = useState<'csv' | 'pdf' | null>(null);
  const [csvPreview, setCsvPreview] = useState<ParsedCsvPreview | null>(null);
  const [mapping, setMapping] = useState<CsvColumnMapping | null>(null);
  const [pdfTransactions, setPdfTransactions] = useState<RawTransaction[] | null>(null);
  const [pdfMeta, setPdfMeta] = useState<{
    detectedColumns: string[];
    rawSampleLines: string[];
  } | null>(null);
  const [txSearch, setTxSearch] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [addedTxIds, setAddedTxIds] = useState<Set<string>>(new Set());
  const [targetAccountId, setTargetAccountId] = useState<string>(data.accounts[0]?.id ?? '');
  const [feedback, setFeedback] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const transactions = useMemo(() => {
    if (sourceKind === 'csv' && csvPreview && mapping) {
      return extractTransactionsFromCsv(csvPreview, mapping, data.baseCurrency);
    }
    if (sourceKind === 'pdf' && pdfTransactions) {
      return pdfTransactions;
    }
    return [];
  }, [sourceKind, csvPreview, mapping, pdfTransactions, data.baseCurrency]);

  const analysis = useMemo(
    () =>
      analyzeStatement(
        transactions,
        data.recurringFlows,
        data.baseCurrency,
        data.fxRates,
      ),
    [transactions, data.recurringFlows, data.baseCurrency, data.fxRates],
  );

  const syncDefaultSelection = (candidates: RecurringCandidate[]) => {
    const next = new Set<string>();
    for (const c of candidates) {
      if (!c.alreadyExists) next.add(c.id);
    }
    setSelectedIds(next);
    setAddedTxIds(new Set());
  };

  const processFile = async (file: File) => {
    setError(null);
    setLoading(true);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const isPdf =
        file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';

      if (isPdf) {
        const { readPdfRows } = await import('../engine/pdfReader');
        const rows = await readPdfRows(buffer);
        const parsed = extractTransactionsFromPdfRows(rows, data.baseCurrency);
        if (parsed.transactions.length === 0) {
          setError(
            'Не удалось найти операции в PDF. Попробуйте выгрузить выписку в CSV/TSV из интернет-банка.',
          );
        }
        setSourceKind('pdf');
        setCsvPreview(null);
        setMapping(null);
        setPdfTransactions(parsed.transactions);
        setPdfMeta({
          detectedColumns: parsed.detectedColumns,
          rawSampleLines: parsed.rawSampleLines,
        });
        const res = analyzeStatement(
          parsed.transactions,
          data.recurringFlows,
          data.baseCurrency,
          data.fxRates,
        );
        syncDefaultSelection(res.recurringCandidates);
      } else {
        const { text, encoding } = decodeFileBuffer(buffer);
        const preview = detectCsvStructure(text, encoding);
        setSourceKind('csv');
        setCsvPreview(preview);
        setMapping(preview.mapping);
        setPdfTransactions(null);
        setPdfMeta(null);
        const txs = extractTransactionsFromCsv(preview, preview.mapping, data.baseCurrency);
        const res = analyzeStatement(txs, data.recurringFlows, data.baseCurrency, data.fxRates);
        syncDefaultSelection(res.recurringCandidates);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка чтения файла');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadSample = () => {
    setError(null);
    const today = getTodayIso();
    const csvText = createSampleStatementCsv(today);
    const preview = detectCsvStructure(csvText, 'utf-8');
    setFileName('sample-bank-statement-3m.csv');
    setSourceKind('csv');
    setCsvPreview(preview);
    setMapping(preview.mapping);
    setPdfTransactions(null);
    const txs = extractTransactionsFromCsv(preview, preview.mapping, data.baseCurrency);
    const res = analyzeStatement(txs, data.recurringFlows, data.baseCurrency, data.fxRates);
    syncDefaultSelection(res.recurringCandidates);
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
      showToast(`Обновлён поток «${existingLiving.name}»: ${formatMoney(weekly, data.baseCurrency)}/нед`);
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
      if (txFilter === 'income' && tx.amount <= 0) return false;
      if (txFilter === 'expense' && tx.amount >= 0) return false;
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        (tx.merchantRaw?.toLowerCase().includes(q) ?? false) ||
        tx.date.includes(q)
      );
    });
  }, [analysis.transactions, txSearch, txFilter]);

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
          Импорт банковской выписки (CSV / TSV / PDF)
        </h3>
        <p className="mx-auto mt-1 max-w-xl text-xs text-slate-500 dark:text-slate-400">
          Перетащите файл выписки сюда. Парсер сам найдёт регулярные платежи, посчитает ваш реальный
          еженедельный буфер на жизнь и предложит откалибровать остаток счёта.
        </p>

        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          100% локально в браузере — файлы никуда не отправляются
        </div>

        <p className="mx-auto mt-2.5 max-w-xl text-[11px] text-slate-500 dark:text-slate-400">
          Совет: выгрузите из интернет-банка выписку за <strong>2–3 месяца</strong> в{' '}
          <strong>CSV</strong> (или <strong>PDF</strong>). Кодировки UTF-8 и Windows-1251
          определяются автоматически; если счетов несколько — загрузите их по очереди.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {loading ? 'Читаю файл...' : 'Выбрать файл (CSV / PDF)'}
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
          accept=".csv,.tsv,.txt,.pdf,text/csv,application/pdf"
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

      {/* CSV Column Mapper */}
      {sourceKind === 'csv' && csvPreview && mapping && (
        <details className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-slate-400" />
              Настройка колонок: {fileName}
            </span>
            <span className="text-[11px] font-normal text-slate-500">
              Кодировка: {csvPreview.encoding.toUpperCase()} · Разделитель: «
              {csvPreview.delimiter === '\t' ? 'TAB' : csvPreview.delimiter}» · Найдено операций:{' '}
              {transactions.length}
            </span>
          </summary>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <label className="text-[11px] text-slate-400">Дата</label>
              <select
                value={mapping.dateCol}
                onChange={(e) => setMapping({ ...mapping, dateCol: Number(e.target.value) })}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {csvPreview.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Кол. ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-slate-400">Описание</label>
              <select
                value={mapping.descriptionCol}
                onChange={(e) =>
                  setMapping({ ...mapping, descriptionCol: Number(e.target.value) })
                }
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {csvPreview.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Кол. ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-slate-400">Сумма (общая)</label>
              <select
                value={mapping.amountCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMapping({ ...mapping, amountCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>— (раздельно Дебет/Кредит)</option>
                {csvPreview.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Кол. ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-slate-400">Расход (Дебет)</label>
              <select
                value={mapping.debitCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMapping({ ...mapping, debitCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>Нет</option>
                {csvPreview.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Кол. ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-slate-400">Приход (Кредит)</label>
              <select
                value={mapping.creditCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMapping({ ...mapping, creditCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>Нет</option>
                {csvPreview.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Кол. ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-slate-400">Остаток</label>
              <select
                value={mapping.balanceCol ?? -1}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMapping({ ...mapping, balanceCol: val === -1 ? null : val });
                }}
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value={-1}>Нет</option>
                {csvPreview.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Кол. ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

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
                        {formatMoney(tx.amount, tx.currency, { signed: true })}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-slate-500">
                        {tx.balanceAfter !== undefined
                          ? formatMoney(tx.balanceAfter, tx.currency)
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

                {analysis.livingBuffer.topMerchants.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-400">
                      Топ повседневных трат:
                    </div>
                    {analysis.livingBuffer.topMerchants.map((m, i) => (
                      <div key={i} className="flex items-center justify-between text-xs">
                        <span className="truncate text-slate-600 dark:text-slate-300">
                          {m.name} ({m.count})
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                          {formatMoney(m.total, data.baseCurrency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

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
        </>
      )}

      {/* Category Breakdown + Full Operations Table */}
      {transactions.length > 0 && (
        <div className="space-y-4">
          {analysis.categoryBreakdown.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
              <div className="flex items-center gap-2">
                <PieChart className="h-4 w-4 text-emerald-500" />
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Структура расходов по категориям
                </h4>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {analysis.categoryBreakdown.map((item) => (
                  <div
                    key={item.category}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                        {item.sharePct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${Math.min(100, item.sharePct)}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>{item.count} опер.</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {formatMoney(item.total, data.baseCurrency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Full Parsed Operations Table */}
          <details
            open={sourceKind === 'pdf'}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70"
          >
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <span>Распознанные операции ({analysis.transactions.length})</span>
              <span className="text-[11px] font-normal text-slate-500">
                Можно вручную добавить любую операцию в регулярные потоки
              </span>
            </summary>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Поиск по названию или дате..."
                  className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(['all', 'expense', 'income'] as const).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    onClick={() => setTxFilter(fk)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      txFilter === fk
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {fk === 'all' ? 'Все' : fk === 'expense' ? 'Расходы' : 'Доходы'}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 max-h-96 overflow-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Дата</th>
                    <th className="px-3 py-2 font-medium">Описание / Мерчант</th>
                    <th className="px-3 py-2 font-medium">Категория</th>
                    <th className="px-3 py-2 text-right font-medium">Сумма</th>
                    <th className="px-3 py-2 text-right font-medium">Остаток</th>
                    <th className="px-3 py-2 text-right font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredTransactions.map((tx) => {
                    const labelSrc = tx.merchantRaw || tx.description;
                    const kind = tx.amount >= 0 ? 'income' : 'expense';
                    const { category } = guessCategory(normalizeMerchant(labelSrc), kind);
                    return (
                      <tr key={tx.id}>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">
                          {tx.date}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {labelSrc}
                          </div>
                          {tx.merchantRaw && tx.description !== tx.merchantRaw && (
                            <div className="text-[10px] text-slate-400">{tx.description}</div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {CATEGORY_LABELS[category]}
                          </span>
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
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-500">
                          {tx.balanceAfter !== undefined
                            ? formatMoney(tx.balanceAfter, tx.currency, { decimals: 2 })
                            : '—'}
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
        </div>
      )}
    </div>
  );
};
