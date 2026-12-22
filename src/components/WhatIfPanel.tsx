import React, { useState } from 'react';
import { Calculator, GitFork, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useI18n } from '../i18n';
import { useFinanceStore } from '../store/useFinanceStore';
import { Scenario } from '../types/finance';
import { formatMoney } from '../utils/format';
import { InfoTip } from './InfoTip';
import { LoanBuilderModal } from './LoanBuilderModal';

interface WhatIfPanelProps {
  activeScenario: Scenario;
}

export const WhatIfPanel: React.FC<WhatIfPanelProps> = ({ activeScenario }) => {
  const { data, updateActiveOverrides, resetActiveSliders, saveSlidersAsNewBranch } =
    useFinanceStore();
  const { locale, t } = useI18n();
  const [branchSaveOpen, setBranchSaveOpen] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [loanModalOpen, setLoanModalOpen] = useState(false);

  const ov = activeScenario.overrides;
  const hasAnySlider =
    ov.fxShockPct !== 0 ||
    ov.incomeDeltaPct !== 0 ||
    ov.expenseDeltaPct !== 0 ||
    ov.incomePauseMonths !== 0 ||
    ov.inflationPct !== 0 ||
    ov.extraPurchaseAmount > 0;

  const handleSaveAsBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim()) return;
    saveSlidersAsNewBranch(branchName.trim());
    setBranchName('');
    setBranchSaveOpen(false);
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800/80 dark:bg-slate-900/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t('whatIfTitle')} «{activeScenario.name}»
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLoanModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <Calculator className="h-3.5 w-3.5" />
            {t('loanBuilderBtn')}
          </button>
          {hasAnySlider && (
            <>
              <button
                type="button"
                onClick={resetActiveSliders}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
                {t('resetSliders')}
              </button>

              {branchSaveOpen ? (
                <form onSubmit={handleSaveAsBranch} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder={t('branchPlaceholder')}
                    className="h-7 w-40 rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="h-7 rounded-lg bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-500"
                  >
                    {t('saveBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBranchSaveOpen(false)}
                    className="h-7 px-1.5 text-xs text-slate-400 hover:text-slate-200"
                  >
                    ✕
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setBranchSaveOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  <GitFork className="h-3 w-3" />
                  {t('saveAsBranch')}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1. FX Shock */}
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              {t('sliderFx')}
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {ov.fxShockPct > 0 ? `+${ov.fxShockPct}%` : `${ov.fxShockPct}%`}
            </span>
          </div>
          <input
            type="range"
            min={-20}
            max={50}
            step={1}
            value={ov.fxShockPct}
            onChange={(e) => updateActiveOverrides({ fxShockPct: Number(e.target.value) })}
            className="mt-1.5 w-full accent-emerald-500"
          />
        </div>

        {/* 2. Income delta */}
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              {t('sliderIncome')}
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {ov.incomeDeltaPct > 0 ? `+${ov.incomeDeltaPct}%` : `${ov.incomeDeltaPct}%`}
            </span>
          </div>
          <input
            type="range"
            min={-50}
            max={50}
            step={1}
            value={ov.incomeDeltaPct}
            onChange={(e) => updateActiveOverrides({ incomeDeltaPct: Number(e.target.value) })}
            className="mt-1.5 w-full accent-emerald-500"
          />
        </div>

        {/* 3. Expense delta */}
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              {t('sliderExpense')}
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {ov.expenseDeltaPct > 0 ? `+${ov.expenseDeltaPct}%` : `${ov.expenseDeltaPct}%`}
            </span>
          </div>
          <input
            type="range"
            min={-40}
            max={40}
            step={1}
            value={ov.expenseDeltaPct}
            onChange={(e) => updateActiveOverrides({ expenseDeltaPct: Number(e.target.value) })}
            className="mt-1.5 w-full accent-emerald-500"
          />
        </div>

        {/* 4. Income pause */}
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
              {t('sliderPause')}
              <InfoTip
                title={t('sliderPause')}
                text={
                  locale === 'en'
                    ? 'Zeroes out all income for N months while fixed expenses keep running — checks if your buffer survives.'
                    : 'Стресс-тест: обнуляет все доходы на выбранное число месяцев, пока обычные расходы продолжаются.'
                }
              />
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {ov.incomePauseMonths} {t('kpiMonthsShort')}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={1}
            value={ov.incomePauseMonths}
            onChange={(e) => updateActiveOverrides({ incomePauseMonths: Number(e.target.value) })}
            className="mt-1.5 w-full accent-amber-500"
          />
        </div>

        {/* 5. Extra inflation */}
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              {t('sliderInflation')}
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {ov.inflationPct}%/{locale === 'en' ? 'yr' : 'год'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={20}
            step={1}
            value={ov.inflationPct}
            onChange={(e) => updateActiveOverrides({ inflationPct: Number(e.target.value) })}
            className="mt-1.5 w-full accent-amber-500"
          />
        </div>

        {/* 6. Quick extra purchase */}
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              {t('sliderPurchase')} {ov.extraPurchaseInDays} {t('daysShort')}
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatMoney(ov.extraPurchaseAmount, data.baseCurrency, { locale })}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              type="number"
              min={0}
              step={100}
              value={ov.extraPurchaseAmount || ''}
              onChange={(e) =>
                updateActiveOverrides({ extraPurchaseAmount: Math.max(0, Number(e.target.value)) })
              }
              placeholder={t('amountPlaceholder')}
              className="h-7 w-28 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <input
              type="range"
              min={0}
              max={365}
              step={5}
              value={ov.extraPurchaseInDays}
              onChange={(e) =>
                updateActiveOverrides({ extraPurchaseInDays: Number(e.target.value) })
              }
              className="flex-1 accent-blue-500"
            />
          </div>
        </div>
      </div>

      <LoanBuilderModal
        open={loanModalOpen}
        onClose={() => setLoanModalOpen(false)}
        activeScenario={activeScenario}
      />
    </div>
  );
};
