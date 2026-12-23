import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  History,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computePlanVsActual } from '../engine/snapshots';
import { formatShortRuDate } from '../engine/simulator';
import { useFinanceStore } from '../store/useFinanceStore';
import { Scenario } from '../types/finance';
import { formatCompactAxis, formatFullRuDate, formatMoney } from '../utils/format';

interface SnapshotsTabProps {
  baseScenario: Scenario;
  todayIso: string;
}

export const SnapshotsTab: React.FC<SnapshotsTabProps> = ({ baseScenario, todayIso }) => {
  const { data, captureSnapshot, addManualSnapshot, deleteSnapshot } = useFinanceStore();

  const [note, setNote] = useState('');
  const [savedToast, setSavedToast] = useState(false);

  const [showManual, setShowManual] = useState(false);
  const [manualDate, setManualDate] = useState('');
  const [manualLiquid, setManualLiquid] = useState('');
  const [manualNetWorth, setManualNetWorth] = useState('');
  const [manualNote, setManualNote] = useState('');

  const summary = useMemo(
    () => computePlanVsActual(data.snapshots ?? [], data, baseScenario, todayIso),
    [data, baseScenario, todayIso],
  );

  const isDark = data.theme === 'dark';
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const axisTick = isDark ? '#94a3b8' : '#64748b';

  const handleCaptureToday = (e: React.FormEvent) => {
    e.preventDefault();
    captureSnapshot(note.trim() || undefined, todayIso);
    setNote('');
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualDate || !manualLiquid) return;
    const liq = Number(manualLiquid) || 0;
    const nw = manualNetWorth ? Number(manualNetWorth) || liq : liq;
    addManualSnapshot({
      date: manualDate,
      liquidBalance: liq,
      netWorth: nw,
      note: manualNote.trim() || undefined,
    });
    setManualDate('');
    setManualLiquid('');
    setManualNetWorth('');
    setManualNote('');
    setShowManual(false);
  };

  return (
    <div className="space-y-5">
      {/* Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <History className="h-4 w-4 text-cyan-500" />
            Снимки остатков: План vs Факт
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Фиксируйте реальные остатки раз в неделю или месяц — график покажет, идёте ли вы выше
            или ниже базового прогноза.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleCaptureToday} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Заметка (напр. после ЗП)"
              className="h-9 w-44 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 text-xs font-semibold text-white transition hover:bg-cyan-500"
            >
              <Camera className="h-3.5 w-3.5" />
              Зафиксировать снимок сегодня
            </button>
          </form>

          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Прошлый снимок
          </button>
        </div>
      </div>

      {savedToast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          Снимок на {formatFullRuDate(todayIso)} сохранён!
        </div>
      )}

      {showManual && (
        <form
          onSubmit={handleAddManual}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-slate-950/60"
        >
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Дата снимка
            </label>
            <input
              type="date"
              required
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Ликвидность ({data.baseCurrency})
            </label>
            <input
              type="number"
              required
              step="any"
              value={manualLiquid}
              onChange={(e) => setManualLiquid(e.target.value)}
              placeholder="0"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs tabular-nums outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Чистый капитал ({data.baseCurrency})
            </label>
            <input
              type="number"
              step="any"
              value={manualNetWorth}
              onChange={(e) => setManualNetWorth(e.target.value)}
              placeholder="0"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs tabular-nums outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Заметка (опц.)
            </label>
            <input
              type="text"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Напр. Прошлый месяц"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="h-9 w-full rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white hover:bg-cyan-500"
            >
              Добавить снимок
            </button>
          </div>
        </form>
      )}

      {/* 3 Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Отклонение от плана</span>
            {summary.varianceLiquid !== null && summary.varianceLiquid >= 0 ? (
              <TrendingUp className="h-4 w-4 text-emerald-500" />
            ) : (
              <TrendingDown className="h-4 w-4 text-rose-500" />
            )}
          </div>
          <div
            className={`mt-2 text-2xl font-bold tabular-nums ${
              summary.varianceLiquid === null
                ? 'text-slate-400'
                : summary.varianceLiquid >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {summary.varianceLiquid === null
              ? '—'
              : formatMoney(summary.varianceLiquid, data.baseCurrency, { signed: true })}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.variancePct !== null
              ? `${summary.variancePct >= 0 ? '+' : ''}${summary.variancePct.toFixed(1)}% к траектории от 1-го снимка`
              : 'Нужно минимум 2 снимка для сравнения'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="text-xs text-slate-500 dark:text-slate-400">Фактический рост</div>
          <div
            className={`mt-2 text-2xl font-bold tabular-nums ${
              summary.actualGrowthLiquid === null
                ? 'text-slate-400'
                : summary.actualGrowthLiquid >= 0
                  ? 'text-cyan-600 dark:text-cyan-400'
                  : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {summary.actualGrowthLiquid === null
              ? '—'
              : formatMoney(summary.actualGrowthLiquid, data.baseCurrency, { signed: true })}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.avgMonthlyActualGrowth !== null
              ? `Темп: ${formatMoney(summary.avgMonthlyActualGrowth, data.baseCurrency, { signed: true })}/мес`
              : 'Накопите историю хотя бы за 2 даты'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="text-xs text-slate-500 dark:text-slate-400">Последний снимок</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.latestSnapshot
              ? formatMoney(
                  summary.points[summary.points.length - 1].actualLiquid,
                  data.baseCurrency,
                )
              : 'Нет'}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.latestSnapshot
              ? `${formatFullRuDate(summary.latestSnapshot.date)} (${
                  summary.daysSinceLatest === 0
                    ? 'сегодня'
                    : `${summary.daysSinceLatest} дн. назад`
                })`
              : 'Нажмите «Зафиксировать снимок сегодня»'}
          </p>
        </div>
      </div>

      {/* Plan vs Actual Chart */}
      {summary.points.length >= 2 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Факт vs План от первого снимка
            </h4>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-cyan-500" />
                Факт (Ликвидность)
              </span>
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                План (База)
              </span>
            </div>
          </div>

          <div className="mt-4 h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={summary.points} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(iso: string) => formatShortRuDate(iso, true)}
                  tick={{ fill: axisTick, fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactAxis}
                  tick={{ fill: axisTick, fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={54}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0].payload as (typeof summary.points)[number];
                    return (
                      <div className="rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900/95">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {formatFullRuDate(row.date)}
                        </div>
                        {row.note && (
                          <div className="mt-0.5 text-[11px] text-slate-400">{row.note}</div>
                        )}
                        <div className="mt-1.5 space-y-1 tabular-nums">
                          <div className="flex justify-between gap-4">
                            <span className="text-cyan-600 dark:text-cyan-400">Факт:</span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {formatMoney(row.actualLiquid, data.baseCurrency)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-amber-600 dark:text-amber-400">План:</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {formatMoney(row.plannedLiquid, data.baseCurrency)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 border-t border-slate-100 pt-1 dark:border-slate-800">
                            <span className="text-slate-400">Отклонение:</span>
                            <span
                              className={`font-semibold ${
                                row.varianceLiquid >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {formatMoney(row.varianceLiquid, data.baseCurrency, { signed: true })}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="plannedLiquid"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="actualLiquid"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* History Table */}
      {summary.points.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Снимков пока нет. Нажмите «Зафиксировать снимок сегодня», чтобы начать отслеживать факт.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Дата</th>
                <th className="px-4 py-3 font-semibold">Заметка</th>
                <th className="px-4 py-3 text-right font-semibold">Факт</th>
                <th className="px-4 py-3 text-right font-semibold">План</th>
                <th className="px-4 py-3 text-right font-semibold">Отклонение</th>
                <th className="px-4 py-3 text-right font-semibold">Чистый капитал</th>
                <th className="px-4 py-3 text-right font-semibold" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {[...summary.points].reverse().map((pt) => (
                <tr key={pt.id}>
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700 dark:text-slate-300">
                    {formatFullRuDate(pt.date)}
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                    {pt.note || '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(pt.actualLiquid, data.baseCurrency)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-500 dark:text-slate-400">
                    {formatMoney(pt.plannedLiquid, data.baseCurrency)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums ${
                      pt.varianceLiquid >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatMoney(pt.varianceLiquid, data.baseCurrency, { signed: true })}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                    {formatMoney(pt.actualNetWorth, data.baseCurrency)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => deleteSnapshot(pt.id)}
                      title="Удалить снимок"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
