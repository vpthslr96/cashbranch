import React from 'react';
import { AlertTriangle, CheckCircle2, Flame, Shield, TrendingDown, Wallet } from 'lucide-react';
import { useI18n } from '../i18n';
import { CurrencyCode, SimulationResult } from '../types/finance';
import { formatFullDate, formatMoney } from '../utils/format';
import { InfoTip } from './InfoTip';

interface KpiCardsProps {
  sim: SimulationResult;
  baseCurrency: CurrencyCode;
  safetyBuffer: number;
}

const CURRENCY_COLORS: Record<string, string> = {
  BYN: '#10b981',
  USD: '#3b82f6',
  EUR: '#8b5cf6',
  RUB: '#f59e0b',
  USDT: '#06b6d4',
};

export const KpiCards: React.FC<KpiCardsProps> = ({ sim, baseCurrency, safetyBuffer }) => {
  const { locale, t } = useI18n();
  const safePositive = sim.safeToSpend >= 0;
  const hasGap = sim.cashGapDate !== null;
  const belowBuffer = !hasGap && sim.minPoint.liquidBalance < safetyBuffer;

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      {/* 1. Liquidity & Net Worth */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('kpiLiquidNow')}
            <InfoTip
              title={locale === 'en' ? 'Liquidity & Net Worth' : 'Ликвидность и Чистый капитал'}
              text={
                locale === 'en'
                  ? 'Liquidity is money you can spend today (cards, cash, savings). Net Worth = Liquidity + Investments − Debts.'
                  : 'Ликвидность — деньги, которые можно быстро потратить сегодня (карты, наличные, вклады). Чистый капитал = Ликвидность + Инвестиции − Долги.'
              }
            />
          </span>
          <Wallet className="h-4 w-4 text-emerald-500" />
        </div>
        <div className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
          {formatMoney(sim.currentLiquid, baseCurrency, { locale })}
        </div>
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {t('kpiNetWorth')}{' '}
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {formatMoney(sim.currentNetWorth, baseCurrency, { locale })}
          </span>
        </div>

        {/* Currency exposure bar */}
        {sim.currencyExposure.length > 0 && (
          <div className="mt-3">
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              {sim.currencyExposure.map((item) => (
                <div
                  key={item.currency}
                  style={{
                    width: `${item.sharePct}%`,
                    backgroundColor: CURRENCY_COLORS[item.currency] ?? '#64748b',
                  }}
                  title={`${item.currency}: ${item.displayPct}%`}
                />
              ))}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {sim.currencyExposure.map((item) => (
                <span key={item.currency} className="inline-flex items-center gap-1">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: CURRENCY_COLORS[item.currency] ?? '#64748b' }}
                  />
                  {item.currency} {item.displayPct}%
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. Safe-to-Spend */}
      <div
        className={`rounded-2xl border p-4 shadow-sm ${
          safePositive
            ? 'border-emerald-500/25 bg-emerald-500/5 dark:border-emerald-500/20 dark:bg-emerald-950/20'
            : 'border-rose-500/30 bg-rose-500/5 dark:border-rose-500/25 dark:bg-rose-950/20'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            {t('kpiSafeToSpend')}
            <InfoTip
              title="Safe-to-Spend"
              text={
                locale === 'en'
                  ? 'How much you can safely spend today without dropping below your safety buffer on any future day.'
                  : 'Сколько можно смело потратить сегодня, чтобы ни в один будущий день не пробить минимальную подушку безопасности.'
              }
            />
          </span>
          <Shield className={`h-4 w-4 ${safePositive ? 'text-emerald-500' : 'text-rose-500'}`} />
        </div>
        <div
          className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
            safePositive
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {formatMoney(sim.safeToSpend, baseCurrency, { signed: sim.safeToSpend < 0, locale })}
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {locale === 'en'
            ? safePositive
              ? `Safe to spend today while keeping ${formatMoney(safetyBuffer, baseCurrency, { locale })} buffer for ${sim.tacticalWindowDays}d.`
              : `Short by ${formatMoney(Math.abs(sim.safeToSpend), baseCurrency, { locale })} to keep ${formatMoney(safetyBuffer, baseCurrency, { locale })} buffer.`
            : safePositive
              ? `Можно потратить сегодня, сохраняя буфер ${formatMoney(safetyBuffer, baseCurrency, { locale })} ближайшие ${sim.tacticalWindowDays} дн.`
              : `Не хватает ${formatMoney(Math.abs(sim.safeToSpend), baseCurrency, { locale })} до сохранения буфера ${formatMoney(safetyBuffer, baseCurrency, { locale })}.`}
        </p>
      </div>

      {/* 3. Lowest Point / Cash Gap */}
      <div
        className={`rounded-2xl border p-4 shadow-sm ${
          hasGap
            ? 'border-rose-500/40 bg-rose-500/10 dark:border-rose-500/30 dark:bg-rose-950/30'
            : belowBuffer
              ? 'border-amber-500/30 bg-amber-500/5 dark:border-amber-500/25 dark:bg-amber-950/20'
              : 'border-slate-200/80 bg-white dark:border-slate-800/80 dark:bg-slate-900/70'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('kpiMinPoint')}
            <InfoTip
              title={locale === 'en' ? 'Lowest Point & Cash Gap' : 'Точка минимума и кассовый разрыв'}
              text={
                locale === 'en'
                  ? 'The lowest projected balance on the horizon. If it drops below zero, you hit a cash gap on that date.'
                  : 'Самая низкая сумма на счёте за выбранный период. Если она опускается ниже нуля — в эту дату возникает кассовый разрыв.'
              }
            />
          </span>
          {hasGap ? (
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          ) : belowBuffer ? (
            <TrendingDown className="h-4 w-4 text-amber-500" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          )}
        </div>
        <div
          className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
            hasGap
              ? 'text-rose-600 dark:text-rose-400'
              : belowBuffer
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-white'
          }`}
        >
          {formatMoney(sim.minPoint.liquidBalance, baseCurrency, { locale })}
        </div>
        <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
          <div>{formatFullDate(sim.minPoint.date, locale)}</div>
          <div className="mt-0.5 font-medium">
            {hasGap ? (
              <span className="text-rose-600 dark:text-rose-400">
                {t('kpiGapFrom')} {formatFullDate(sim.cashGapDate!, locale)}
              </span>
            ) : belowBuffer ? (
              <span className="text-amber-600 dark:text-amber-400">
                {t('kpiBelowBufferFrom')} {formatFullDate(sim.bufferBreachDate!, locale)}
              </span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400">
                {t('kpiNoGaps')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 4. Runway */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('kpiRunway')}
            <InfoTip
              align="right"
              title="Runway"
              text={
                locale === 'en'
                  ? 'How many months your current liquid cash will cover essential expenses if income drops to zero.'
                  : '«Запас хода» — на сколько месяцев хватит текущей ликвидности на обязательные траты, если доход завтра станет 0.'
              }
            />
          </span>
          <Flame className="h-4 w-4 text-amber-500" />
        </div>
        <div className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
          {sim.runwayMonths === null
            ? '∞'
            : `${sim.runwayMonths.toFixed(1)} ${t('kpiMonthsShort')}`}
        </div>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {t('kpiEssentialBurn')}{' '}
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {formatMoney(sim.monthlyEssentialBurn, baseCurrency, { locale })}
            {t('kpiPerMonth')}
          </span>
        </p>
        <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
          {t('kpiHorizonEnd')} {formatMoney(sim.endLiquid, baseCurrency, { locale })}
        </p>
      </div>
    </div>
  );
};
