import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { convertToBase, rebaseFxRates } from '../engine/currency';
import { addDays, addMonths, getTodayIso } from '../engine/dateUtils';
import {
  QuickSetupPayload,
  WizardAccountInput,
  WizardFlowInput,
} from '../engine/quickSetup';
import { useFinanceStore } from '../store/useFinanceStore';
import { AccountType, CurrencyCode } from '../types/finance';
import { formatMoney } from '../utils/format';

interface SetupWizardModalProps {
  open: boolean;
  onClose: () => void;
}

interface AccountRow extends WizardAccountInput {
  key: string;
}

interface FlowRow extends WizardFlowInput {
  key: string;
}

const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: 'checking', label: 'Карта / счёт' },
  { value: 'cash', label: 'Наличные' },
  { value: 'savings', label: 'Вклад / копилка' },
  { value: 'investment', label: 'Инвестиции' },
  { value: 'credit', label: 'Кредит / долг' },
];

export const SetupWizardModal: React.FC<SetupWizardModalProps> = ({ open, onClose }) => {
  const { data, applyQuickSetup } = useFinanceStore();
  const currencies = Object.keys(data.fxRates);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [baseCurrency, setBaseCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [safetyBuffer, setSafetyBuffer] = useState<string>('3000');

  const [accounts, setAccounts] = useState<AccountRow[]>([
    {
      key: 'a1',
      name: 'Основная карта',
      type: 'checking',
      currency: data.baseCurrency,
      balance: 0,
      isLiquid: true,
    },
    {
      key: 'a2',
      name: 'Подушка / наличные',
      type: 'savings',
      currency: 'USD',
      balance: 0,
      isLiquid: true,
    },
    {
      key: 'a3',
      name: 'Кредиты / рассрочки (долг)',
      type: 'credit',
      currency: data.baseCurrency,
      balance: 0,
      isLiquid: false,
    },
  ]);

  const [incomes, setIncomes] = useState<FlowRow[]>([
    {
      key: 'i1',
      name: 'Зарплата',
      kind: 'income',
      category: 'salary',
      amount: 0,
      currency: data.baseCurrency,
      frequency: 'monthly',
      dayOfMonth: 25,
      essential: true,
    },
    {
      key: 'i2',
      name: 'Аванс',
      kind: 'income',
      category: 'salary',
      amount: 0,
      currency: data.baseCurrency,
      frequency: 'monthly',
      dayOfMonth: 10,
      essential: true,
    },
  ]);

  const [bills, setBills] = useState<FlowRow[]>([
    {
      key: 'b1',
      name: 'Аренда / жильё',
      kind: 'expense',
      category: 'housing',
      amount: 0,
      currency: 'USD',
      frequency: 'monthly',
      dayOfMonth: 5,
      essential: true,
    },
    {
      key: 'b2',
      name: 'Коммуналка, интернет, связь',
      kind: 'expense',
      category: 'housing',
      amount: 0,
      currency: data.baseCurrency,
      frequency: 'monthly',
      dayOfMonth: 18,
      essential: true,
    },
    {
      key: 'b3',
      name: 'Платежи по кредитам / рассрочкам',
      kind: 'expense',
      category: 'debt',
      amount: 0,
      currency: data.baseCurrency,
      frequency: 'monthly',
      dayOfMonth: 20,
      essential: true,
    },
    {
      key: 'b4',
      name: 'Подписки и сервисы',
      kind: 'expense',
      category: 'subscription',
      amount: 0,
      currency: data.baseCurrency,
      frequency: 'monthly',
      dayOfMonth: 12,
      essential: false,
    },
  ]);

  const [livingFreq, setLivingFreq] = useState<'weekly' | 'monthly'>('weekly');
  const [livingAmount, setLivingAmount] = useState<string>('');
  const [livingCurrency, setLivingCurrency] = useState<CurrencyCode>(data.baseCurrency);

  const [eventName, setEventName] = useState('');
  const [eventAmount, setEventAmount] = useState('');
  const [eventCurrency, setEventCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [eventDate, setEventDate] = useState(addDays(getTodayIso(), 90));

  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrency, setGoalCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [goalDate, setGoalDate] = useState(addMonths(getTodayIso(), 12));

  const [includeStressBranch, setIncludeStressBranch] = useState(true);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const rebasedRates = useMemo(
    () => rebaseFxRates(data.fxRates, data.baseCurrency, baseCurrency),
    [data.fxRates, data.baseCurrency, baseCurrency],
  );

  const preview = useMemo(() => {
    const toBase = (amt: number, cur: CurrencyCode) =>
      convertToBase(amt, cur, baseCurrency, rebasedRates, 0);

    const liquidNow = accounts.reduce((sum, a) => {
      if (a.type === 'credit' || !a.isLiquid || a.balance <= 0) return sum;
      return sum + toBase(a.balance, a.currency);
    }, 0);

    const monthlyIncome = incomes.reduce((sum, f) => {
      if (f.amount <= 0) return sum;
      return sum + toBase(f.amount, f.currency);
    }, 0);

    const monthlyBills = bills.reduce((sum, f) => {
      if (f.amount <= 0) return sum;
      return sum + toBase(f.amount, f.currency);
    }, 0);

    const livingNum = Math.max(0, Number(livingAmount) || 0);
    const livingMonthly =
      livingNum > 0
        ? toBase(livingNum, livingCurrency) * (livingFreq === 'weekly' ? 4.345 : 1)
        : 0;

    const monthlyExpense = monthlyBills + livingMonthly;
    const monthlySurplus = monthlyIncome - monthlyExpense;

    const essentialMonthly =
      bills
        .filter((b) => b.essential && b.amount > 0)
        .reduce((s, b) => s + toBase(b.amount, b.currency), 0) + livingMonthly;

    const runwayMonths = essentialMonthly > 0 ? liquidNow / essentialMonthly : null;

    return {
      liquidNow,
      monthlyIncome,
      monthlyExpense,
      monthlySurplus,
      runwayMonths,
    };
  }, [accounts, incomes, bills, livingAmount, livingCurrency, livingFreq, baseCurrency, rebasedRates]);

  if (!open) return null;

  const handleFinish = () => {
    const livingNum = Math.max(0, Number(livingAmount) || 0);
    const allFlows: WizardFlowInput[] = [...incomes, ...bills];
    if (livingNum > 0) {
      allFlows.push({
        name: 'Еда и повседневные траты',
        kind: 'expense',
        category: 'living',
        amount: livingNum,
        currency: livingCurrency,
        frequency: livingFreq,
        dayOfMonth: livingFreq === 'monthly' ? 1 : undefined,
        dayOfWeek: livingFreq === 'weekly' ? 1 : undefined,
        essential: true,
      });
    }

    const payload: QuickSetupPayload = {
      baseCurrency,
      safetyBuffer: Math.max(0, Number(safetyBuffer) || 0),
      accounts: accounts.map(({ key: _k, ...rest }) => rest),
      flows: allFlows,
      event:
        eventName.trim() && Number(eventAmount) > 0
          ? {
              name: eventName.trim(),
              kind: 'expense',
              amount: Number(eventAmount),
              currency: eventCurrency,
              date: eventDate,
            }
          : null,
      goal:
        goalName.trim() && Number(goalTarget) > 0
          ? {
              name: goalName.trim(),
              targetAmount: Number(goalTarget),
              currency: goalCurrency,
              targetDate: goalDate || undefined,
            }
          : null,
      includeStressBranch,
    };

    applyQuickSetup(payload);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Wand2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Мастер быстрой настройки за 2 минуты
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Шаг {step} из 4 ·{' '}
                {step === 1
                  ? 'Валюта и текущие деньги'
                  : step === 2
                    ? 'Регулярные доходы'
                    : step === 3
                      ? 'Расходы и повседневная жизнь'
                      : 'Крупные планы, цель и запуск'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="grid grid-cols-4 gap-1 bg-slate-100 px-5 py-2 dark:bg-slate-950/60">
          {[1, 2, 3, 4].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setStep(n as 1 | 2 | 3 | 4)}
              className={`h-1.5 rounded-full transition ${
                n <= step ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-800'
              }`}
              title={`Шаг ${n}`}
            />
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/50">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Основная валюта прогноза
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {currencies.slice(0, 4).map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => {
                          setBaseCurrency(cur);
                          setLivingCurrency(cur);
                          setEventCurrency(cur);
                          setGoalCurrency(cur);
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          baseCurrency === cur
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {cur}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Минимальная подушка безопасности ({baseCurrency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={safetyBuffer}
                    onChange={(e) => setSafetyBuffer(e.target.value)}
                    placeholder="3000"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Неприкосновенный запас, ниже которого лучше не опускаться.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Ваши текущие счета и долги (пустые строки пропустятся)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAccounts((prev) => [
                        ...prev,
                        {
                          key: `a-${Date.now()}`,
                          name: '',
                          type: 'checking',
                          currency: baseCurrency,
                          balance: 0,
                          isLiquid: true,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Добавить счёт
                  </button>
                </div>

                {accounts.map((acc, idx) => (
                  <div
                    key={acc.key}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 p-3 sm:grid-cols-12 dark:border-slate-800"
                  >
                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Название счёта
                      </label>
                      <input
                        type="text"
                        value={acc.name}
                        onChange={(e) =>
                          setAccounts((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                          )
                        }
                        placeholder="Напр. Карта Альфа"
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-[11px] text-slate-400">Тип</label>
                      <select
                        value={acc.type}
                        onChange={(e) => {
                          const t = e.target.value as AccountType;
                          setAccounts((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    type: t,
                                    isLiquid:
                                      t === 'checking' || t === 'cash' || t === 'savings',
                                  }
                                : x,
                            ),
                          );
                        }}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {ACCOUNT_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-[11px] text-slate-400">
                        {acc.type === 'credit' ? 'Долг и валюта' : 'Остаток и валюта'}
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={acc.balance || ''}
                          onChange={(e) =>
                            setAccounts((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, balance: Math.max(0, Number(e.target.value) || 0) }
                                  : x,
                              ),
                            )
                          }
                          placeholder="0"
                          className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                        <select
                          value={acc.currency}
                          onChange={(e) =>
                            setAccounts((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, currency: e.target.value } : x,
                              ),
                            )
                          }
                          className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-xs font-semibold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        >
                          {currencies.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex items-end justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => setAccounts((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="rounded-xl bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                Укажите ваши регулярные поступления в месяц (зарплата, аванс, подработка). Если
                доход приходит одной суммой — просто оставьте «Аванс» пустым.
              </p>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Регулярные доходы
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setIncomes((prev) => [
                      ...prev,
                      {
                        key: `i-${Date.now()}`,
                        name: '',
                        kind: 'income',
                        category: 'freelance',
                        amount: 0,
                        currency: baseCurrency,
                        frequency: 'monthly',
                        dayOfMonth: 15,
                        essential: true,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Добавить доход
                </button>
              </div>

              <div className="space-y-2.5">
                {incomes.map((inc, idx) => (
                  <div
                    key={inc.key}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 p-3 sm:grid-cols-12 dark:border-slate-800"
                  >
                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-[11px] text-slate-400">Название</label>
                      <input
                        type="text"
                        value={inc.name}
                        onChange={(e) =>
                          setIncomes((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                          )
                        }
                        placeholder="Напр. Зарплата"
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Сумма и валюта
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={inc.amount || ''}
                          onChange={(e) =>
                            setIncomes((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, amount: Math.max(0, Number(e.target.value) || 0) }
                                  : x,
                              ),
                            )
                          }
                          placeholder="0"
                          className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                        <select
                          value={inc.currency}
                          onChange={(e) =>
                            setIncomes((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, currency: e.target.value } : x,
                              ),
                            )
                          }
                          className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-xs font-semibold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        >
                          {currencies.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] text-slate-400">
                        День месяца
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={inc.dayOfMonth ?? 25}
                        onChange={(e) =>
                          setIncomes((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    dayOfMonth: Math.min(
                                      31,
                                      Math.max(1, Number(e.target.value) || 1),
                                    ),
                                  }
                                : x,
                            ),
                          )
                        }
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div className="flex items-end justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => setIncomes((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              {/* Everyday Living Buffer */}
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 dark:bg-amber-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      Траты на повседневную жизнь (еда, кафе, транспорт, покупки)
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      Посмотрите примерную сумму в «Аналитике» вашего банка — чеки вбивать не
                      нужно.
                    </p>
                  </div>
                  <div className="flex items-center rounded-lg bg-white p-0.5 shadow-sm dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setLivingFreq('weekly')}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        livingFreq === 'weekly'
                          ? 'bg-amber-500 text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      В неделю
                    </button>
                    <button
                      type="button"
                      onClick={() => setLivingFreq('monthly')}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        livingFreq === 'monthly'
                          ? 'bg-amber-500 text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      В месяц
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex max-w-xs gap-2">
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={livingAmount}
                    onChange={(e) => setLivingAmount(e.target.value)}
                    placeholder={livingFreq === 'weekly' ? 'Напр. 350 в нед.' : 'Напр. 1500 в мес.'}
                    className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold tabular-nums outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <select
                    value={livingCurrency}
                    onChange={(e) => setLivingCurrency(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {currencies.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Fixed monthly bills */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Обязательные ежемесячные счета и подписки
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setBills((prev) => [
                        ...prev,
                        {
                          key: `b-${Date.now()}`,
                          name: '',
                          kind: 'expense',
                          category: 'other',
                          amount: 0,
                          currency: baseCurrency,
                          frequency: 'monthly',
                          dayOfMonth: 15,
                          essential: true,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Добавить счёт
                  </button>
                </div>

                {bills.map((bill, idx) => (
                  <div
                    key={bill.key}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 p-3 sm:grid-cols-12 dark:border-slate-800"
                  >
                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-[11px] text-slate-400">Название</label>
                      <input
                        type="text"
                        value={bill.name}
                        onChange={(e) =>
                          setBills((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                          )
                        }
                        placeholder="Напр. Аренда"
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Сумма и валюта
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={bill.amount || ''}
                          onChange={(e) =>
                            setBills((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, amount: Math.max(0, Number(e.target.value) || 0) }
                                  : x,
                              ),
                            )
                          }
                          placeholder="0"
                          className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                        <select
                          value={bill.currency}
                          onChange={(e) =>
                            setBills((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, currency: e.target.value } : x,
                              ),
                            )
                          }
                          className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-xs font-semibold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        >
                          {currencies.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] text-slate-400">
                        День месяца
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={bill.dayOfMonth ?? 15}
                        onChange={(e) =>
                          setBills((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    dayOfMonth: Math.min(
                                      31,
                                      Math.max(1, Number(e.target.value) || 1),
                                    ),
                                  }
                                : x,
                            ),
                          )
                        }
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div className="flex items-end justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => setBills((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              {/* Live Summary Preview */}
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 sm:grid-cols-4 dark:bg-emerald-950/20">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ликвидность сейчас
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(preview.liquidNow, baseCurrency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Доходы / мес</div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    +{formatMoney(preview.monthlyIncome, baseCurrency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Расходы / мес
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    −{formatMoney(preview.monthlyExpense, baseCurrency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Остаток в мес / Runway
                  </div>
                  <div
                    className={`mt-0.5 text-sm font-bold tabular-nums ${
                      preview.monthlySurplus >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatMoney(preview.monthlySurplus, baseCurrency, { signed: true })}
                    {preview.runwayMonths !== null
                      ? ` · ${preview.runwayMonths.toFixed(1)} мес`
                      : ''}
                  </div>
                </div>
              </div>

              {/* Optional One-time Event */}
              <div className="rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-800">
                <div className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Ближайшая крупная трата (опционально)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Название</label>
                    <input
                      type="text"
                      value={eventName}
                      onChange={(e) => setEventName(e.target.value)}
                      placeholder="Напр. Отпуск / Ремонт"
                      className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Сумма и валюта</label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min={0}
                        value={eventAmount}
                        onChange={(e) => setEventAmount(e.target.value)}
                        placeholder="0"
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <select
                        value={eventCurrency}
                        onChange={(e) => setEventCurrency(e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-xs font-semibold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                    <label className="mb-1 block text-[11px] text-slate-400">Дата</label>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Optional Goal */}
              <div className="rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-800">
                <div className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Финансовая цель (опционально)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">Название цели</label>
                    <input
                      type="text"
                      value={goalName}
                      onChange={(e) => setGoalName(e.target.value)}
                      placeholder="Напр. Подушка 30 000"
                      className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Целевая сумма и валюта
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min={0}
                        value={goalTarget}
                        onChange={(e) => setGoalTarget(e.target.value)}
                        placeholder="0"
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs tabular-nums outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <select
                        value={goalCurrency}
                        onChange={(e) => setGoalCurrency(e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-xs font-semibold outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Желаемая дата
                    </label>
                    <input
                      type="date"
                      value={goalDate}
                      onChange={(e) => setGoalDate(e.target.value)}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={includeStressBranch}
                  onChange={(e) => setIncludeStressBranch(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>
                  Создать ветку <strong>«Стресс: пауза дохода 2 мес»</strong> для сравнения на
                  графике
                </span>
              </label>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Назад
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-xl px-3 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400"
            >
              Отмена
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3 | 4)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Далее
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500"
            >
              <CheckCircle2 className="h-4 w-4" />
              Запустить мой прогноз
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
