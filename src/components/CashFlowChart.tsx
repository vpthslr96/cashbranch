import React, { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { History, MapPin } from 'lucide-react';
import { useI18n } from '../i18n';
import { CurrencyCode, HorizonKey, Scenario, SimulationResult } from '../types/finance';
import { compareSimulations } from '../engine/simulator';
import { formatCompactAxis, formatFullDate, formatMoney, formatShortDate } from '../utils/format';
import { InfoTip } from './InfoTip';

export interface HistoricalChartPoint {
  date: string;
  liquidBalance: number;
  netWorth: number;
}

interface CashFlowChartProps {
  activeScenario: Scenario;
  activeSim: SimulationResult;
  compareScenario: Scenario | null;
  compareSim: SimulationResult | null;
  historicalPoints?: HistoricalChartPoint[];
  todayIso: string;
  horizon: HorizonKey;
  onHorizonChange: (h: HorizonKey) => void;
  baseCurrency: CurrencyCode;
  safetyBuffer: number;
  isDark: boolean;
}

const HORIZON_KEYS: HorizonKey[] = ['3m', '1y', '2y', '5y', '10y'];
const HORIZON_LABEL_KEYS = {
  '3m': 'h3m',
  '1y': 'h1y',
  '2y': 'h2y',
  '5y': 'h5y',
  '10y': 'h10y',
} as const;

export const CashFlowChart: React.FC<CashFlowChartProps> = ({
  activeScenario,
  activeSim,
  compareScenario,
  compareSim,
  historicalPoints,
  todayIso,
  horizon,
  onHorizonChange,
  baseCurrency,
  safetyBuffer,
  isDark,
}) => {
  const { locale, t } = useI18n();
  const [metric, setMetric] = useState<'liquid' | 'netWorth'>('liquid');
  const [showMarkers, setShowMarkers] = useState(true);
  const [showHistory, setShowHistory] = useState(true);

  const includeYear = horizon === '2y' || horizon === '5y' || horizon === '10y';

  const pastPoints = useMemo(
    () => (historicalPoints ?? []).filter((p) => p.date < todayIso),
    [historicalPoints, todayIso],
  );
  const hasHistory = pastPoints.length > 0;

  const comparison = useMemo(() => {
    if (!compareSim) return null;
    return compareSimulations(activeSim, compareSim);
  }, [activeSim, compareSim]);

  const chartData = useMemo(() => {
    const forecastRows = comparison
      ? comparison.chartSeries.map((pt) => ({
          label: pt.label,
          date: pt.date,
          activeVal: (metric === 'liquid' ? pt.activeLiquid : pt.activeNetWorth) as number | undefined,
          compareVal: (metric === 'liquid' ? pt.compareLiquid : pt.compareNetWorth) as number | undefined,
          historyVal:
            pt.date === todayIso && showHistory && pastPoints.length > 0
              ? ((metric === 'liquid' ? pt.activeLiquid : pt.activeNetWorth) as number | undefined)
              : (undefined as number | undefined),
          events: pt.events,
        }))
      : activeSim.chartSeries.map((pt) => ({
          label: pt.label,
          date: pt.date,
          activeVal: (metric === 'liquid' ? pt.liquidBalance : pt.netWorth) as number | undefined,
          compareVal: undefined as number | undefined,
          historyVal:
            pt.date === todayIso && showHistory && pastPoints.length > 0
              ? ((metric === 'liquid' ? pt.liquidBalance : pt.netWorth) as number | undefined)
              : (undefined as number | undefined),
          events: pt.events,
        }));

    if (!showHistory || pastPoints.length === 0) {
      return forecastRows;
    }

    const historyRows = pastPoints.map((hp) => ({
      label: formatShortDate(hp.date, locale, includeYear),
      date: hp.date,
      activeVal: undefined as number | undefined,
      compareVal: undefined as number | undefined,
      historyVal: (metric === 'liquid' ? hp.liquidBalance : hp.netWorth) as number | undefined,
      events: [] as typeof forecastRows[number]['events'],
    }));

    return [...historyRows, ...forecastRows];
  }, [activeSim, comparison, metric, pastPoints, showHistory, todayIso, includeYear]);

  const dateSet = useMemo(() => new Set(chartData.map((d) => d.date)), [chartData]);
  const visibleMarkers = useMemo(
    () => (showMarkers ? activeSim.eventMarkers.filter((m) => dateSet.has(m.date)) : []),
    [showMarkers, activeSim.eventMarkers, dateSet],
  );

  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const axisTick = isDark ? '#94a3b8' : '#64748b';
  const { fxImpact } = activeSim;
  const hasFxShock = activeScenario.overrides.fxShockPct !== 0;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800/80 dark:bg-slate-900/70">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
            {HORIZON_KEYS.map((hk) => (
              <button
                key={hk}
                type="button"
                onClick={() => onHorizonChange(hk)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  horizon === hk
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t(HORIZON_LABEL_KEYS[hk])}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowMarkers((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              showMarkers
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            {t('markersBtn')}
          </button>

          {hasHistory && (
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                showHistory
                  ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                  : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              {t('historyBtn')}
            </button>
          )}
        </div>

        <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setMetric('liquid')}
            className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
              metric === 'liquid'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {t('metricLiquid')}
          </button>
          <button
            type="button"
            onClick={() => setMetric('netWorth')}
            className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
              metric === 'netWorth'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {t('metricNetWorth')}
          </button>
        </div>
      </div>

      {/* Compare Delta Strip */}
      {comparison && compareScenario && (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: activeScenario.color }}
            />
            <span>{activeScenario.name}</span>
            <span className="text-slate-400">vs</span>
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: compareScenario.color }}
            />
            <span>{compareScenario.name}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span>
              Финал:{' '}
              <strong
                className={
                  (metric === 'liquid' ? comparison.endLiquidDelta : comparison.endNetWorthDelta) >=
                  0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {formatMoney(
                  metric === 'liquid' ? comparison.endLiquidDelta : comparison.endNetWorthDelta,
                  baseCurrency,
                  { signed: true },
                )}
              </strong>
            </span>
            <span>
              Минимум:{' '}
              <strong
                className={
                  comparison.minLiquidDelta >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {formatMoney(comparison.minLiquidDelta, baseCurrency, { signed: true })}
              </strong>
            </span>
            <span>
              Safe-to-Spend:{' '}
              <strong
                className={
                  comparison.safeToSpendDelta >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {formatMoney(comparison.safeToSpendDelta, baseCurrency, { signed: true })}
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* Chart */}
      <div className="mt-4 h-[330px] w-full sm:h-[380px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 14, right: 16, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="cashBranchFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={activeScenario.color} stopOpacity={0.32} />
                <stop offset="95%" stopColor={activeScenario.color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(iso: string) => formatShortDate(iso, locale, includeYear)}
              tick={{ fill: axisTick, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={28}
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
                const row = payload[0].payload as (typeof chartData)[number];
                return (
                  <div className="max-w-xs rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-xl backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/95">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {formatFullDate(row.date, locale)}
                    </div>
                    <div className="mt-1.5 space-y-1 tabular-nums">
                      {row.historyVal !== undefined && row.activeVal === undefined && (
                        <div className="flex items-center justify-between gap-4">
                          <span className="flex items-center gap-1.5 text-cyan-600 dark:text-cyan-400">
                            <span className="h-2 w-2 rounded-full bg-cyan-500" />
                            Факт (история):
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {formatMoney(row.historyVal, baseCurrency)}
                          </span>
                        </div>
                      )}
                      {row.activeVal !== undefined && (
                        <div className="flex items-center justify-between gap-4">
                          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: activeScenario.color }}
                            />
                            {activeScenario.name}:
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {formatMoney(row.activeVal, baseCurrency)}
                          </span>
                        </div>
                      )}
                      {compareScenario && row.compareVal !== undefined && row.activeVal !== undefined && (
                        <>
                          <div className="flex items-center justify-between gap-4">
                            <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: compareScenario.color }}
                              />
                              {compareScenario.name}:
                            </span>
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {formatMoney(row.compareVal, baseCurrency)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1 dark:border-slate-800">
                            <span className="text-slate-400">Разница:</span>
                            <span
                              className={`font-semibold ${
                                row.activeVal - row.compareVal >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {formatMoney(row.activeVal - row.compareVal, baseCurrency, {
                                signed: true,
                              })}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                    {row.events && row.events.length > 0 && (
                      <div className="mt-2 border-t border-slate-100 pt-1.5 dark:border-slate-800">
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          События
                        </div>
                        <ul className="space-y-0.5 tabular-nums">
                          {row.events.map((ev, i) => (
                            <li
                              key={i}
                              className="flex items-center justify-between gap-3 text-[11px]"
                            >
                              <span className="truncate text-slate-600 dark:text-slate-300">
                                {ev.name}
                              </span>
                              <span
                                className={
                                  ev.kind === 'income'
                                    ? 'font-medium text-emerald-600 dark:text-emerald-400'
                                    : 'font-medium text-rose-600 dark:text-rose-400'
                                }
                              >
                                {formatMoney(
                                  ev.kind === 'income' ? ev.amount : -ev.amount,
                                  baseCurrency,
                                  { signed: true },
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              }}
            />

            <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="4 4" strokeOpacity={0.65} />
            {metric === 'liquid' && safetyBuffer > 0 && (
              <ReferenceLine
                y={safetyBuffer}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                strokeOpacity={0.75}
              />
            )}

            {showMarkers &&
              metric === 'liquid' &&
              activeSim.goalProgress.map((goal) => (
                <ReferenceLine
                  key={goal.goalId}
                  y={goal.targetInBase}
                  stroke={goal.color}
                  strokeDasharray="5 3"
                  strokeOpacity={0.85}
                  label={{
                    value: `🎯 ${goal.name}`,
                    position: 'insideTopRight',
                    fill: goal.color,
                    fontSize: 11,
                  }}
                />
              ))}

            {showHistory && hasHistory && (
              <ReferenceLine
                x={todayIso}
                stroke="#64748b"
                strokeDasharray="3 3"
                label={{
                  value: t('todayLabel'),
                  position: 'insideTopLeft',
                  fill: '#94a3b8',
                  fontSize: 10,
                }}
              />
            )}

            {showHistory && hasHistory && (
              <Line
                type="monotone"
                dataKey="historyVal"
                stroke="#06b6d4"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            )}

            <Area
              type="monotone"
              dataKey="activeVal"
              stroke={activeScenario.color}
              strokeWidth={2.5}
              fill="url(#cashBranchFill)"
              isAnimationActive={false}
            />

            {compareScenario && (
              <Line
                type="monotone"
                dataKey="compareVal"
                stroke={compareScenario.color}
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
                isAnimationActive={false}
              />
            )}

            {visibleMarkers.map((m) => (
              <ReferenceDot
                key={m.id}
                x={m.date}
                y={metric === 'liquid' ? m.liquidBalance : m.netWorth}
                r={5}
                fill={m.kind === 'income' ? '#10b981' : '#f43f5e'}
                stroke={isDark ? '#0f172a' : '#ffffff'}
                strokeWidth={2}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* FX Impact & Dynamics Footer Strip */}
      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-3 dark:border-slate-800/80">
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950/60">
          <span className="text-slate-500 dark:text-slate-400">{t('fxCashFlow')}</span>
          <span
            className={`font-semibold tabular-nums ${
              fxImpact.cumulativeCashFlow >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatMoney(fxImpact.cumulativeCashFlow, baseCurrency, { signed: true, locale })}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950/60">
          <span className="text-slate-500 dark:text-slate-400">{t('fxYield')}</span>
          <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatMoney(fxImpact.cumulativeInterest, baseCurrency, { signed: true, locale })}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950/60">
          {hasFxShock ? (
            <>
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                {t('fxEffect')}
                <InfoTip
                  align="right"
                  title={t('fxEffect')}
                  text={
                    locale === 'en'
                      ? 'Difference in end liquidity caused purely by your FX shock slider.'
                      : 'Разница к концу горизонта, вызванная исключительно сдвигом курса валют (без учёта новых трат).'
                  }
                />
              </span>
              <span
                className={`font-semibold tabular-nums ${
                  fxImpact.endFxEffect >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatMoney(fxImpact.endFxEffect, baseCurrency, { signed: true, locale })}
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                {t('fxSensitivity')}
                <InfoTip
                  align="right"
                  title={t('fxSensitivity')}
                  text={
                    locale === 'en'
                      ? 'How much your liquid balance changes if foreign currencies move by ±10%.'
                      : 'Насколько изменится ваша ликвидность в базовой валюте, если курсы иностранных валют сдвинутся на ±10%.'
                  }
                />
              </span>
              <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                ±{formatMoney(fxImpact.sensitivityPer10PctFx, baseCurrency, { locale })} ({Math.round(fxImpact.foreignLiquidSharePct)}%)
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
