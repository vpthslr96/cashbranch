import React, { useMemo, useState } from 'react';
import { Calculator, GitFork, Sparkles, X } from 'lucide-react';
import { getTodayIso } from '../engine/dateUtils';
import { calculateLoanSchedule, LoanParams } from '../engine/loanMath';
import { useFinanceStore } from '../store/useFinanceStore';
import { CurrencyCode, Scenario } from '../types/finance';
import { formatFullRuDate, formatMoney } from '../utils/format';
import { InfoTip } from './InfoTip';

interface LoanBuilderModalProps {
  open: boolean;
  onClose: () => void;
  activeScenario: Scenario;
}

export const LoanBuilderModal: React.FC<LoanBuilderModalProps> = ({
  open,
  onClose,
  activeScenario,
}) => {
  const { data, applyLoanToScenario } = useFinanceStore();
  const currencies = Object.keys(data.fxRates);

  const [name, setName] = useState('Автокредит');
  const [totalPrice, setTotalPrice] = useState('45000');
  const [downPayment, setDownPayment] = useState('10000');
  const [currency, setCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [annualRatePct, setAnnualRatePct] = useState('14.5');
  const [termMonths, setTermMonths] = useState('48');
  const [paymentType, setPaymentType] = useState<'annuity' | 'differentiated'>('annuity');
  const [startDate, setStartDate] = useState(getTodayIso());
  const [extraMonthlyPayment, setExtraMonthlyPayment] = useState('0');
  const [branchName, setBranchName] = useState('');

  const params: LoanParams = useMemo(
    () => ({
      name: name.trim() || 'Кредит',
      totalPrice: Math.max(0, Number(totalPrice) || 0),
      downPayment: Math.max(0, Number(downPayment) || 0),
      annualRatePct: Math.max(0, Number(annualRatePct) || 0),
      termMonths: Math.max(1, Number(termMonths) || 1),
      currency,
      paymentType,
      startDate: startDate || getTodayIso(),
      extraMonthlyPayment: Math.max(0, Number(extraMonthlyPayment) || 0),
    }),
    [
      name,
      totalPrice,
      downPayment,
      annualRatePct,
      termMonths,
      currency,
      paymentType,
      startDate,
      extraMonthlyPayment,
    ],
  );

  const schedule = useMemo(() => calculateLoanSchedule(params), [params]);

  if (!open) return null;

  const applyPreset = (preset: 'auto' | 'mortgage' | 'installment') => {
    if (preset === 'auto') {
      setName('Автокредит');
      setTotalPrice('45000');
      setDownPayment('10000');
      setCurrency(data.baseCurrency);
      setAnnualRatePct('14.5');
      setTermMonths('48');
      setPaymentType('annuity');
      setExtraMonthlyPayment('0');
    } else if (preset === 'mortgage') {
      setName('Ипотека / Жильё');
      setTotalPrice('180000');
      setDownPayment('45000');
      setCurrency(data.baseCurrency);
      setAnnualRatePct('13.5');
      setTermMonths('180');
      setPaymentType('annuity');
      setExtraMonthlyPayment('300');
    } else {
      setName('Рассрочка 0%');
      setTotalPrice('4800');
      setDownPayment('0');
      setCurrency(data.baseCurrency);
      setAnnualRatePct('0');
      setTermMonths('12');
      setPaymentType('annuity');
      setExtraMonthlyPayment('0');
    }
  };

  const handleApply = (mode: 'new_branch' | 'current_branch') => {
    applyLoanToScenario(params, mode, branchName.trim() || params.name);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-emerald-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Конструктор кредита / ипотеки / рассрочки
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Presets */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-400">Пресеты:</span>
          <button
            type="button"
            onClick={() => applyPreset('auto')}
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Автокредит
          </button>
          <button
            type="button"
            onClick={() => applyPreset('mortgage')}
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Ипотека
          </button>
          <button
            type="button"
            onClick={() => applyPreset('installment')}
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Рассрочка 0%
          </button>
        </div>

        {/* Form Fields */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Название
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Полная стоимость
              </label>
              <input
                type="number"
                min={0}
                value={totalPrice}
                onChange={(e) => setTotalPrice(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Валюта
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {currencies.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Первый взнос
            </label>
            <input
              type="number"
              min={0}
              value={downPayment}
              onChange={(e) => setDownPayment(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Ставка (% год.)
              </label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={annualRatePct}
                onChange={(e) => setAnnualRatePct(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Срок (мес)
              </label>
              <input
                type="number"
                min={1}
                max={480}
                value={termMonths}
                onChange={(e) => setTermMonths(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Тип платежей
              <InfoTip
                title="Аннуитет vs Дифференцированный"
                text="Аннуитетный — одинаковый платёж каждый месяц. Дифференцированный — первые платежи больше, но каждый месяц уменьшаются, а переплата ниже."
              />
            </label>
            <select
              value={paymentType}
              onChange={(e) => setPaymentType(e.target.value as 'annuity' | 'differentiated')}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="annuity">Аннуитетный (равный)</option>
              <option value="differentiated">Дифференцированный</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Дата старта
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              Досрочное погашение (+ в месяц)
            </label>
            <input
              type="number"
              min={0}
              step={50}
              value={extraMonthlyPayment}
              onChange={(e) => setExtraMonthlyPayment(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-emerald-500/40 bg-emerald-500/5 px-3 text-xs font-semibold tabular-nums outline-none focus:border-emerald-500 dark:bg-emerald-950/20 dark:text-white"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Название новой ветки (опц.)
            </label>
            <input
              type="text"
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder={name || 'Новая ветка'}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
        </div>

        {/* Live Summary */}
        <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div>
              <div className="text-slate-400">Сумма кредита</div>
              <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-white">
                {formatMoney(schedule.principal, currency)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Платёж в месяц</div>
              <div className="mt-0.5 font-bold tabular-nums text-slate-900 dark:text-white">
                {formatMoney(schedule.baseMonthlyPayment, currency)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Переплата %</div>
              <div className="mt-0.5 font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {formatMoney(schedule.totalInterest, currency)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Закрытие</div>
              <div className="mt-0.5 font-bold text-slate-900 dark:text-white">
                {formatFullRuDate(schedule.endDate)}
              </div>
            </div>
          </div>

          {params.extraMonthlyPayment > 0 && schedule.interestSaved > 0 && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                Досрочное погашение экономит{' '}
                <strong>{formatMoney(schedule.interestSaved, currency)}</strong> на процентах и
                закрывает кредит на <strong>{schedule.monthsSaved} мес</strong> быстрее!
              </span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl px-4 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            Отмена
          </button>
          {!activeScenario.isBase && (
            <button
              type="button"
              onClick={() => handleApply('current_branch')}
              className="h-9 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Добавить в «{activeScenario.name}»
            </button>
          )}
          <button
            type="button"
            onClick={() => handleApply('new_branch')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <GitFork className="h-3.5 w-3.5" />
            Создать ветку с кредитом
          </button>
        </div>
      </div>
    </div>
  );
};
