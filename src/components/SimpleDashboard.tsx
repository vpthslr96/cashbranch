import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Shield,
  ShoppingBag,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SimpleChartPoint, simulateSimplePlan } from '../engine/simpleSimulator';
import { useI18n } from '../i18n';
import { useFinanceStore } from '../store/useFinanceStore';
import { SimpleHorizonMonths } from '../types/finance';
import { formatCompactAxis, formatFullDate, formatMoney } from '../utils/format';

interface SimpleDashboardProps {
  todayIso: string;
}

const HORIZONS: { key: SimpleHorizonMonths; ru: string; en: string }[] = [
  { key: 6, ru: '6 мес', en: '6m' },
  { key: 12, ru: '1 год', en: '1y' },
  { key: 24, ru: '2 года', en: '2y' },
  { key: 60, ru: '5 лет', en: '5y' },
];

export const SimpleDashboard: React.FC<SimpleDashboardProps> = ({ todayIso }) => {
  const { data, updateSimpleConfig, resetSimpleConfig, syncSimpleToPro, setUiMode } =
    useFinanceStore();
  const { locale, t } = useI18n();
  const [checkerTab, setCheckerTab] = useState<'purchase' | 'goal'>('purchase');

  const sc = data.simpleConfig;
  const isDark = data.theme === 'dark';

  const sim = useMemo(
    () => simulateSimplePlan(sc, data.baseCurrency, data.fxRates, todayIso, locale),
    [sc, data.baseCurrency, data.fxRates, todayIso, locale],
  );

  const labelByDateIso = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of sim.points) {
      map[p.dateIso] = p.label;
    }
    return map;
  }, [sim.points]);

  const horizonLabel =
    HORIZONS.find((h) => h.key === sc.horizonMonths)?.[locale === 'en' ? 'en' : 'ru'] ??
    `${sc.horizonMonths}`;

  const sliderMax = Math.max(12000, Math.round(sc.monthlyIncome * 1.6), Math.round(sc.monthlyExpense * 1.6));
  const sliderStep = sliderMax >= 50000 ? 500 : 50;

  const parseNum = (val: string) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  };

  const hasMinZero =
    sim.points.some((p) => p.baselineBalance < 0 || p.withPurchaseBalance < 0);

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-12">
      {/* Top 3 Answer Cards */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t('simpleFreePerMonth')}</span>
            <Wallet className="h-4 w-4 text-emerald-500" />
          </div>
          <div
            className={`mt-2 text-2xl font-bold tracking-tight ${
              sim.monthlyNet > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : sim.monthlyNet < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-800 dark:text-slate-200'
            }`}
          >
            {formatMoney(sim.monthlyNet, data.baseCurrency, { signed: true, locale })}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('simpleIncomeMinusExpense')}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t('simpleRunwayTitle')}</span>
            <Shield className="h-4 w-4 text-blue-500" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {sim.runwayMonths === null
              ? '∞'
              : `${sim.runwayMonths.toFixed(1)} ${t('kpiMonthsShort')}`}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('simpleNowTotal')}{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {formatMoney(sim.startBalance, data.baseCurrency, { locale })}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>
              {t('simpleEndBalanceTitle')} {horizonLabel}
            </span>
            <TrendingUp className="h-4 w-4 text-violet-500" />
          </div>
          <div
            className={`mt-2 text-2xl font-bold tracking-tight ${
              sim.endBaselineBalance >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatMoney(sim.endBaselineBalance, data.baseCurrency, { locale })}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {sc.purchaseAmount > 0 ? (
              <>
                {t('simpleWithPurchasePrefix')}{' '}
                <span
                  className={`font-semibold ${
                    sim.endWithPurchaseBalance >= 0
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatMoney(sim.endWithPurchaseBalance, data.baseCurrency, { locale })}
                </span>
              </>
            ) : sim.firstNegativeMonth !== null ? (
              <span className="text-rose-600 dark:text-rose-400">
                {locale === 'en'
                  ? `Runs out in ${sim.firstNegativeMonth} mo`
                  : `Деньги закончатся через ${sim.firstNegativeMonth} мес`}
              </span>
            ) : (
              <span>{t('kpiNoGaps')}</span>
            )}
          </div>
        </div>
      </section>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: 3 Core Inputs + Purchase/Goal Check */}
        <div className="space-y-4 lg:col-span-5">
          {/* Card 1: 3 Core Numbers */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/75">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('simpleCoreTitle')}
              </h2>
              <button
                type="button"
                onClick={resetSimpleConfig}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <RotateCcw className="h-3 w-3" />
                {t('simpleClearBtn')}
              </button>
            </div>

            <div className="space-y-4">
              {/* 1. Current Cash + optional USD stash */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className={data.baseCurrency === 'USD' ? 'sm:col-span-2' : ''}>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t('simpleCurrentCashLabel')} ({data.baseCurrency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={sc.currentCash || ''}
                    placeholder="0"
                    onChange={(e) => updateSimpleConfig({ currentCash: parseNum(e.target.value) })}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900"
                  />
                </div>

                {data.baseCurrency !== 'USD' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t('simpleUsdStashLabel')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={sc.foreignStashUsd || ''}
                      placeholder="0"
                      onChange={(e) =>
                        updateSimpleConfig({ foreignStashUsd: parseNum(e.target.value) })
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900"
                    />
                    {sc.foreignStashUsd > 0 && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        ≈ {formatMoney(sim.foreignStashInBase, data.baseCurrency, { locale })} (
                        {t('simpleRateHint')} {sim.usdRate})
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* 2. Monthly Income */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t('simpleIncomeLabel')} ({data.baseCurrency})
                  </label>
                </div>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={sc.monthlyIncome || ''}
                  placeholder="0"
                  onChange={(e) => updateSimpleConfig({ monthlyIncome: parseNum(e.target.value) })}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900"
                />
                <input
                  type="range"
                  min={0}
                  max={sliderMax}
                  step={sliderStep}
                  value={Math.min(sliderMax, sc.monthlyIncome)}
                  onChange={(e) => updateSimpleConfig({ monthlyIncome: Number(e.target.value) })}
                  className="mt-2 w-full accent-emerald-500"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('simpleIncomeHint')}
                </p>
              </div>

              {/* 3. Monthly Expense */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('simpleExpenseLabel')} ({data.baseCurrency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={sc.monthlyExpense || ''}
                  placeholder="0"
                  onChange={(e) => updateSimpleConfig({ monthlyExpense: parseNum(e.target.value) })}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900"
                />
                <input
                  type="range"
                  min={0}
                  max={sliderMax}
                  step={sliderStep}
                  value={Math.min(sliderMax, sc.monthlyExpense)}
                  onChange={(e) => updateSimpleConfig({ monthlyExpense: Number(e.target.value) })}
                  className="mt-2 w-full accent-rose-500"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('simpleExpenseHint')}
                </p>
              </div>

              {/* Safety Buffer */}
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('simpleBufferLabel')} ({data.baseCurrency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={sc.safetyBuffer || ''}
                  placeholder="0"
                  onChange={(e) => updateSimpleConfig({ safetyBuffer: parseNum(e.target.value) })}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900 outline-none transition focus:border-amber-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {t('simpleBufferHint')}
                </p>
              </div>
            </div>
          </div>

          {/* Card 2: Purchase or Goal Checker */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/75">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('simpleCheckTitle')}
              </h2>
              <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setCheckerTab('purchase')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    checkerTab === 'purchase'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  {t('simpleTabPurchase')}
                </button>
                <button
                  type="button"
                  onClick={() => setCheckerTab('goal')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    checkerTab === 'goal'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <Target className="h-3.5 w-3.5" />
                  {t('simpleTabGoal')}
                </button>
              </div>
            </div>

            {checkerTab === 'purchase' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t('simplePurchaseNameLabel')}
                    </label>
                    <input
                      type="text"
                      value={sc.purchaseName}
                      placeholder={t('simplePurchaseNamePlaceholder')}
                      onChange={(e) => updateSimpleConfig({ purchaseName: e.target.value })}
                      className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t('simplePurchaseAmountLabel')} ({data.baseCurrency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={sc.purchaseAmount || ''}
                      placeholder="0"
                      onChange={(e) =>
                        updateSimpleConfig({ purchaseAmount: parseNum(e.target.value) })
                      }
                      className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      {t('simplePurchaseInLabel')}
                    </label>
                    <span className="font-bold text-blue-600 dark:text-blue-400">
                      {sc.purchaseInMonths === 0
                        ? t('simpleNowLabel')
                        : `${t('simpleInMonthsPrefix')} ${sc.purchaseInMonths} ${t('kpiMonthsShort')}`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={sc.horizonMonths}
                    step={1}
                    value={Math.min(sc.horizonMonths, sc.purchaseInMonths)}
                    onChange={(e) =>
                      updateSimpleConfig({ purchaseInMonths: Number(e.target.value) })
                    }
                    className="w-full accent-blue-500"
                  />
                </div>

                {sim.purchaseVerdict && (
                  <div
                    className={`rounded-xl border p-3 text-xs leading-relaxed ${
                      sim.purchaseVerdict.status === 'ok'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                        : sim.purchaseVerdict.status === 'tight'
                          ? 'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {sim.purchaseVerdict.status === 'ok' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <AlertTriangle
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            sim.purchaseVerdict.status === 'tight'
                              ? 'text-amber-500'
                              : 'text-rose-500'
                          }`}
                        />
                      )}
                      <div>
                        {sim.purchaseVerdict.status === 'ok' && (
                          <p>
                            {locale === 'en' ? (
                              <>
                                <strong>Affordable!</strong> After buying on{' '}
                                {formatFullDate(sim.purchaseVerdict.purchaseDateIso, locale)}, you
                                will still have{' '}
                                <strong>
                                  {formatMoney(sim.purchaseVerdict.balanceAfter, data.baseCurrency, {
                                    locale,
                                  })}
                                </strong>{' '}
                                (above your safety buffer).
                              </>
                            ) : (
                              <>
                                <strong>Потянете!</strong> После покупки (
                                {formatFullDate(sim.purchaseVerdict.purchaseDateIso, locale)})
                                останется{' '}
                                <strong>
                                  {formatMoney(sim.purchaseVerdict.balanceAfter, data.baseCurrency, {
                                    locale,
                                  })}
                                </strong>{' '}
                                — подушка не пострадает.
                              </>
                            )}
                          </p>
                        )}

                        {sim.purchaseVerdict.status === 'tight' && (
                          <p>
                            {locale === 'en' ? (
                              <>
                                <strong>Tight:</strong> balance stays positive (
                                {formatMoney(sim.purchaseVerdict.balanceAfter, data.baseCurrency, {
                                  locale,
                                })}
                                ), but dips below your safety buffer by{' '}
                                <strong>
                                  {formatMoney(
                                    sim.purchaseVerdict.shortfallToBuffer,
                                    data.baseCurrency,
                                    { locale },
                                  )}
                                </strong>
                                .
                                {sim.purchaseVerdict.safeMonthIndex !== null && (
                                  <>
                                    {' '}
                                    Safe without touching buffer in{' '}
                                    <strong>{sim.purchaseVerdict.safeMonthIndex} mo</strong>.
                                  </>
                                )}
                              </>
                            ) : (
                              <>
                                <strong>Впритык:</strong> в минус не уйдёте (останется{' '}
                                {formatMoney(sim.purchaseVerdict.balanceAfter, data.baseCurrency, {
                                  locale,
                                })}
                                ), но залезете в подушку на{' '}
                                <strong>
                                  {formatMoney(
                                    sim.purchaseVerdict.shortfallToBuffer,
                                    data.baseCurrency,
                                    { locale },
                                  )}
                                </strong>
                                .
                                {sim.purchaseVerdict.safeMonthIndex !== null && (
                                  <>
                                    {' '}
                                    Без ущерба подушке можно через{' '}
                                    <strong>{sim.purchaseVerdict.safeMonthIndex} мес</strong>.
                                  </>
                                )}
                              </>
                            )}
                          </p>
                        )}

                        {sim.purchaseVerdict.status === 'shortfall' && (
                          <p>
                            {locale === 'en' ? (
                              <>
                                <strong>Not enough yet:</strong> short by{' '}
                                <strong>
                                  {formatMoney(
                                    sim.purchaseVerdict.cashDeficit,
                                    data.baseCurrency,
                                    { locale },
                                  )}
                                </strong>
                                .
                                {sim.purchaseVerdict.safeMonthIndex !== null
                                  ? ` Safe in ${sim.purchaseVerdict.safeMonthIndex} mo.`
                                  : ' Increase monthly surplus to afford this.'}
                              </>
                            ) : (
                              <>
                                <strong>Пока не хватает:</strong> кассовый разрыв{' '}
                                <strong>
                                  {formatMoney(
                                    sim.purchaseVerdict.cashDeficit,
                                    data.baseCurrency,
                                    { locale },
                                  )}
                                </strong>
                                .
                                {sim.purchaseVerdict.safeMonthIndex !== null
                                  ? ` Безопасно получится через ${sim.purchaseVerdict.safeMonthIndex} мес.`
                                  : ' Нужно увеличить ежемесячный плюс, чтобы накопить.'}
                              </>
                            )}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t('simpleGoalNameLabel')}
                    </label>
                    <input
                      type="text"
                      value={sc.goalName}
                      placeholder={t('simpleGoalNamePlaceholder')}
                      onChange={(e) => updateSimpleConfig({ goalName: e.target.value })}
                      className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t('simpleGoalAmountLabel')} ({data.baseCurrency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={sc.goalAmount || ''}
                      placeholder="0"
                      onChange={(e) =>
                        updateSimpleConfig({ goalAmount: parseNum(e.target.value) })
                      }
                      className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none focus:border-violet-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900"
                    />
                  </div>
                </div>

                {sim.goalVerdict && (
                  <div className="space-y-2 rounded-xl border border-violet-500/25 bg-violet-500/10 p-3 text-xs text-slate-800 dark:text-slate-200">
                    <div className="flex items-center justify-between font-semibold">
                      <span>{sc.goalName.trim() || t('simpleTabGoal')}</span>
                      <span>{sim.goalVerdict.progressPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-violet-500 transition-all"
                        style={{ width: `${sim.goalVerdict.progressPct}%` }}
                      />
                    </div>
                    <p className="leading-relaxed">
                      {sim.goalVerdict.alreadyReached ? (
                        <strong>
                          {locale === 'en' ? 'Goal already reached!' : 'Цель уже достигнута!'}
                        </strong>
                      ) : sim.goalVerdict.monthsToGoal !== null && sim.goalVerdict.reachedDateIso ? (
                        locale === 'en' ? (
                          <>
                            You will reach this in{' '}
                            <strong>{sim.goalVerdict.monthsToGoal} mo</strong> (
                            {formatFullDate(sim.goalVerdict.reachedDateIso, locale)}).
                            {sc.purchaseAmount > 0 &&
                              sim.goalVerdict.monthsToGoalWithPurchase !== null &&
                              sim.goalVerdict.monthsToGoalWithPurchase !==
                                sim.goalVerdict.monthsToGoal && (
                                <>
                                  {' '}
                                  With the planned purchase: in{' '}
                                  <strong>{sim.goalVerdict.monthsToGoalWithPurchase} mo</strong>.
                                </>
                              )}
                          </>
                        ) : (
                          <>
                            Накопите через <strong>{sim.goalVerdict.monthsToGoal} мес</strong> (
                            {formatFullDate(sim.goalVerdict.reachedDateIso, locale)}).
                            {sc.purchaseAmount > 0 &&
                              sim.goalVerdict.monthsToGoalWithPurchase !== null &&
                              sim.goalVerdict.monthsToGoalWithPurchase !==
                                sim.goalVerdict.monthsToGoal && (
                                <>
                                  {' '}
                                  Если сделать покупку — через{' '}
                                  <strong>{sim.goalVerdict.monthsToGoalWithPurchase} мес</strong>.
                                </>
                              )}
                          </>
                        )
                      ) : locale === 'en' ? (
                        'With zero or negative monthly surplus, the goal is not getting closer.'
                      ) : (
                        'При нулевом или отрицательном остатке в месяц цель не приближается.'
                      )}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: 1 Clean Chart + Pro Bridge */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/75">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('simpleChartTitle')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('simpleChartSubtitle')}
                </p>
              </div>

              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100/70 p-0.5 dark:border-slate-800 dark:bg-slate-950">
                {HORIZONS.map((h) => (
                  <button
                    key={h.key}
                    type="button"
                    onClick={() => updateSimpleConfig({ horizonMonths: h.key })}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      sc.horizonMonths === h.key
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {locale === 'en' ? h.en : h.ru}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-[340px] w-full sm:h-[380px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sim.points} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="simpleBaseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? '#1e293b' : '#e2e8f0'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="dateIso"
                    tickFormatter={(iso: string) => labelByDateIso[iso] ?? iso}
                    tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    tickFormatter={formatCompactAxis}
                    tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    width={52}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as SimpleChartPoint;
                      return (
                        <div className="rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
                          <div className="mb-1.5 font-bold text-slate-900 dark:text-white">
                            {pt.label} · {formatFullDate(pt.dateIso, locale)}
                          </div>
                          <div className="flex items-center justify-between gap-4 text-emerald-600 dark:text-emerald-400">
                            <span>{t('simpleLegendBase')}:</span>
                            <span className="font-bold">
                              {formatMoney(pt.baselineBalance, data.baseCurrency, { locale })}
                            </span>
                          </div>
                          {sc.purchaseAmount > 0 && (
                            <div className="mt-1 flex items-center justify-between gap-4 text-blue-600 dark:text-blue-400">
                              <span>{t('simpleLegendPurchase')}:</span>
                              <span className="font-bold">
                                {formatMoney(pt.withPurchaseBalance, data.baseCurrency, { locale })}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />

                  {hasMinZero && <ReferenceLine y={0} stroke="#f43f5e" strokeDasharray="3 3" />}

                  {sc.safetyBuffer > 0 && (
                    <ReferenceLine
                      y={sc.safetyBuffer}
                      stroke="#f59e0b"
                      strokeDasharray="4 4"
                      label={{
                        value: `${t('simpleLegendBuffer')}: ${formatCompactAxis(sc.safetyBuffer)}`,
                        position: 'insideTopRight',
                        fill: '#f59e0b',
                        fontSize: 11,
                      }}
                    />
                  )}

                  {sc.goalAmount > 0 && (
                    <ReferenceLine
                      y={sc.goalAmount}
                      stroke="#8b5cf6"
                      strokeDasharray="5 5"
                      label={{
                        value: `${sc.goalName.trim() || t('simpleLegendGoal')}: ${formatCompactAxis(sc.goalAmount)}`,
                        position: 'insideTopLeft',
                        fill: '#8b5cf6',
                        fontSize: 11,
                      }}
                    />
                  )}

                  <Area
                    type="monotone"
                    dataKey="baselineBalance"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fill="url(#simpleBaseGrad)"
                    dot={false}
                    activeDot={{ r: 5 }}
                  />

                  {sc.purchaseAmount > 0 && (
                    <Area
                      type="monotone"
                      dataKey="withPurchaseBalance"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      fill="transparent"
                      dot={false}
                      activeDot={{ r: 4 }}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Clean Legend */}
            <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                {t('simpleLegendBase')}
              </span>
              {sc.purchaseAmount > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-blue-500" />
                  {t('simpleLegendPurchase')}
                </span>
              )}
              {sc.safetyBuffer > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-amber-500" />
                  {t('simpleLegendBuffer')}
                </span>
              )}
              {sc.goalAmount > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-violet-500" />
                  {t('simpleLegendGoal')}
                </span>
              )}
            </div>
          </div>

          {/* Subtle Pro Bridge Footer */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {t('simpleProBridgeTitle')}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {t('simpleProBridgeDesc')}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={syncSimpleToPro}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                {t('simpleSyncToProBtn')}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setUiMode('pro')}
                className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {t('simpleOpenProBtn')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
