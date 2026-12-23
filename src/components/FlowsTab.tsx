import React, { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useFinanceStore } from '../store/useFinanceStore';
import { getTodayIso } from '../engine/dateUtils';
import {
  CurrencyCode,
  FlowCategory,
  FlowKind,
  RecurrenceFrequency,
  RecurringFlow,
  Scenario,
} from '../types/finance';
import { formatMoney } from '../utils/format';

interface FlowsTabProps {
  activeScenario: Scenario;
}

const FREQ_LABELS: Record<RecurrenceFrequency, string> = {
  daily: 'Ежедневно',
  weekly: 'Раз в неделю',
  biweekly: 'Раз в 2 недели',
  monthly: 'Ежемесячно',
  quarterly: 'Раз в квартал',
  yearly: 'Раз в год',
};

const CATEGORY_LABELS: Record<FlowCategory, string> = {
  salary: 'Зарплата',
  freelance: 'Фриланс / проект',
  housing: 'Жильё и ЖКУ',
  living: 'Еда и жизнь',
  debt: 'Кредит / рассрочка',
  subscription: 'Подписки',
  savings_transfer: 'Перевод в копилку',
  other: 'Другое',
};

const WEEKDAYS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export const FlowsTab: React.FC<FlowsTabProps> = ({ activeScenario }) => {
  const { data, addFlow, updateFlow, toggleFlow, deleteFlow, setBranchFlowAmountOverride } =
    useFinanceStore();

  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<FlowKind>('expense');
  const [category, setCategory] = useState<FlowCategory>('living');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState('15');
  const [dayOfWeek, setDayOfWeek] = useState('1');
  const [startDate, setStartDate] = useState(getTodayIso());
  const [endDate, setEndDate] = useState('');
  const [annualGrowthPct, setAnnualGrowthPct] = useState('0');
  const [essential, setEssential] = useState(true);
  const [branchOnly, setBranchOnly] = useState(!activeScenario.isBase);

  // Editing existing flow
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editKind, setEditKind] = useState<FlowKind>('expense');
  const [editCategory, setEditCategory] = useState<FlowCategory>('living');
  const [editAmount, setEditAmount] = useState('');
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [editFrequency, setEditFrequency] = useState<RecurrenceFrequency>('monthly');
  const [editDayOfMonth, setEditDayOfMonth] = useState('15');
  const [editDayOfWeek, setEditDayOfWeek] = useState('1');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editGrowth, setEditGrowth] = useState('0');
  const [editEssential, setEditEssential] = useState(true);

  // Branch-level amount override inline input
  const [overrideEditId, setOverrideEditId] = useState<string | null>(null);
  const [overrideValue, setOverrideValue] = useState('');

  const currencies = Object.keys(data.fxRates);
  const disabledSet = new Set(activeScenario.overrides.disabledFlowIds);
  const amountOverrides = activeScenario.overrides.flowAmountOverrides ?? {};

  const allFlows = [
    ...data.recurringFlows.map((f) => ({ flow: f, isExtra: false })),
    ...activeScenario.overrides.extraFlows.map((f) => ({ flow: f, isExtra: true })),
  ].filter((item) => (filter === 'all' ? true : item.flow.kind === filter));

  const startEdit = (f: RecurringFlow) => {
    setOverrideEditId(null);
    setEditingId(f.id);
    setEditName(f.name);
    setEditKind(f.kind);
    setEditCategory(f.category);
    setEditAmount(String(f.amount));
    setEditCurrency(f.currency);
    setEditFrequency(f.frequency);
    setEditDayOfMonth(String(f.dayOfMonth ?? 15));
    setEditDayOfWeek(String(f.dayOfWeek ?? 1));
    setEditStartDate(f.startDate);
    setEditEndDate(f.endDate ?? '');
    setEditGrowth(String(f.annualGrowthPct ?? 0));
    setEditEssential(f.essential);
  };

  const commitEdit = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editName.trim()) return;
    updateFlow(id, {
      name: editName.trim(),
      kind: editKind,
      category: editCategory,
      amount: Math.max(0, Number(editAmount) || 0),
      currency: editCurrency,
      frequency: editFrequency,
      dayOfMonth:
        editFrequency === 'monthly' || editFrequency === 'quarterly' || editFrequency === 'yearly'
          ? Math.min(31, Math.max(1, Number(editDayOfMonth) || 1))
          : undefined,
      dayOfWeek: editFrequency === 'weekly' ? Number(editDayOfWeek) : undefined,
      startDate: editStartDate || getTodayIso(),
      endDate: editEndDate || undefined,
      annualGrowthPct: Number(editGrowth) || 0,
      essential: editKind === 'income' ? true : editEssential,
    });
    setEditingId(null);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !amount) return;
    addFlow(
      {
        name: name.trim(),
        kind,
        category,
        amount: Math.max(0, Number(amount) || 0),
        currency,
        frequency,
        dayOfMonth:
          frequency === 'monthly' || frequency === 'quarterly' || frequency === 'yearly'
            ? Math.min(31, Math.max(1, Number(dayOfMonth) || 1))
            : undefined,
        dayOfWeek: frequency === 'weekly' ? Number(dayOfWeek) : undefined,
        startDate: startDate || getTodayIso(),
        endDate: endDate || undefined,
        annualGrowthPct: Number(annualGrowthPct) || 0,
        essential: kind === 'income' ? true : essential,
        enabled: true,
      },
      branchOnly && !activeScenario.isBase,
    );
    setName('');
    setAmount('');
    setEndDate('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
            {[
              { k: 'all', l: 'Все' },
              { k: 'income', l: 'Доходы' },
              { k: 'expense', l: 'Расходы' },
            ].map((item) => (
              <button
                key={item.k}
                type="button"
                onClick={() => setFilter(item.k as typeof filter)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  filter === item.k
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                {item.l}
              </button>
            ))}
          </div>
          {!activeScenario.isBase && (
            <span className="rounded-lg bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              Переключение и суммы действуют только для ветки «{activeScenario.name}»
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setBranchOnly(!activeScenario.isBase);
            setShowAdd((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
        >
          <Plus className="h-4 w-4" />
          Добавить поток
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/60"
        >
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Название потока
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Напр. Зарплата, Аренда"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Тип
              </label>
              <select
                value={kind}
                onChange={(e) => {
                  const k = e.target.value as FlowKind;
                  setKind(k);
                  setCategory(k === 'income' ? 'salary' : 'living');
                }}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="income">Доход (+)</option>
                <option value="expense">Расход (−)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Категория
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FlowCategory)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Сумма и валюта
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                required
                min={0}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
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
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Частота и день
            </label>
            <div className="flex gap-2">
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {Object.entries(FREQ_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>

              {(frequency === 'monthly' || frequency === 'quarterly' || frequency === 'yearly') && (
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(e.target.value)}
                  title="День месяца"
                  placeholder="День"
                  className="h-9 w-16 rounded-lg border border-slate-200 bg-white px-2 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              )}

              {frequency === 'weekly' && (
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(e.target.value)}
                  className="h-9 w-16 rounded-lg border border-slate-200 bg-white px-1.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {WEEKDAYS.map((wd, idx) => (
                    <option key={wd} value={idx}>
                      {wd}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Дата начала
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Дата окончания (опц.)
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Индексация (%/год)
            </label>
            <input
              type="number"
              step="0.5"
              value={annualGrowthPct}
              onChange={(e) => setAnnualGrowthPct(e.target.value)}
              placeholder="0"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-col gap-1 pb-1">
              {kind === 'expense' && (
                <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={essential}
                    onChange={(e) => setEssential(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  Обязательный
                </label>
              )}
              {!activeScenario.isBase && (
                <label className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-300">
                  <input
                    type="checkbox"
                    checked={branchOnly}
                    onChange={(e) => setBranchOnly(e.target.checked)}
                    className="accent-amber-500"
                  />
                  Только в этой ветке
                </label>
              )}
            </div>
            <button
              type="submit"
              className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Добавить
            </button>
          </div>
        </form>
      )}

      {allFlows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Регулярные потоки не заданы. Добавьте зарплату, аренду или повседневные траты.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:divide-slate-800/80 dark:border-slate-800/80 dark:bg-slate-900/70">
          {allFlows.map(({ flow, isExtra }) => {
            const isActive = isExtra
              ? flow.enabled
              : flow.enabled && !disabledSet.has(flow.id);
            const hasOverride = !activeScenario.isBase && !isExtra && amountOverrides[flow.id] !== undefined;
            const effectiveAmount = hasOverride ? amountOverrides[flow.id] : flow.amount;
            const isEditing = editingId === flow.id;
            const isOverriding = overrideEditId === flow.id;

            if (isEditing) {
              return (
                <form
                  key={flow.id}
                  onSubmit={(e) => commitEdit(e, flow.id)}
                  className="grid grid-cols-1 gap-2.5 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4 dark:bg-slate-950/60"
                >
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Название потока
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Тип
                      </label>
                      <select
                        value={editKind}
                        onChange={(e) => setEditKind(e.target.value as FlowKind)}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        <option value="income">Доход (+)</option>
                        <option value="expense">Расход (−)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Категория
                      </label>
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as FlowCategory)}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        {Object.entries(CATEGORY_LABELS).map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Сумма и валюта
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <select
                        value={editCurrency}
                        onChange={(e) => setEditCurrency(e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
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
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Частота и день
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={editFrequency}
                        onChange={(e) => setEditFrequency(e.target.value as RecurrenceFrequency)}
                        className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        {Object.entries(FREQ_LABELS).map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </select>
                      {(editFrequency === 'monthly' ||
                        editFrequency === 'quarterly' ||
                        editFrequency === 'yearly') && (
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={editDayOfMonth}
                          onChange={(e) => setEditDayOfMonth(e.target.value)}
                          className="h-8 w-14 rounded-lg border border-slate-200 bg-white px-2 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      )}
                      {editFrequency === 'weekly' && (
                        <select
                          value={editDayOfWeek}
                          onChange={(e) => setEditDayOfWeek(e.target.value)}
                          className="h-8 w-14 rounded-lg border border-slate-200 bg-white px-1 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        >
                          {WEEKDAYS.map((wd, idx) => (
                            <option key={wd} value={idx}>
                              {wd}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Дата начала
                    </label>
                    <input
                      type="date"
                      value={editStartDate}
                      onChange={(e) => setEditStartDate(e.target.value)}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Дата окончания (опц.)
                    </label>
                    <input
                      type="date"
                      value={editEndDate}
                      onChange={(e) => setEditEndDate(e.target.value)}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Индексация (%/год)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={editGrowth}
                      onChange={(e) => setEditGrowth(e.target.value)}
                      placeholder="0"
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    {editKind === 'expense' ? (
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={editEssential}
                          onChange={(e) => setEditEssential(e.target.checked)}
                          className="accent-emerald-500"
                        />
                        Обязательный
                      </label>
                    ) : (
                      <span />
                    )}
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="h-8 rounded-lg px-2.5 text-xs text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="submit"
                        className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        Сохранить
                      </button>
                    </div>
                  </div>
                </form>
              );
            }

            return (
              <div
                key={flow.id}
                className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition ${
                  isActive ? '' : 'opacity-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                      flow.kind === 'income'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {flow.kind === 'income' ? (
                      <ArrowDownLeft className="h-4 w-4" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {flow.name}
                      </span>
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {CATEGORY_LABELS[flow.category]}
                      </span>
                      {flow.kind === 'expense' && !flow.essential && (
                        <span className="rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                          Необязательный
                        </span>
                      )}
                      {isExtra && (
                        <span className="rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                          Только в ветке
                        </span>
                      )}
                      {hasOverride && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          В ветке (база: {formatMoney(flow.amount, flow.currency)})
                          <button
                            type="button"
                            onClick={() => setBranchFlowAmountOverride(flow.id, null)}
                            title="Вернуть базовую сумму"
                            className="hover:text-rose-500"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {FREQ_LABELS[flow.frequency]}
                      {flow.dayOfMonth ? `, ${flow.dayOfMonth}-го числа` : ''}
                      {flow.dayOfWeek !== undefined ? `, ${WEEKDAYS[flow.dayOfWeek]}` : ''}
                      {flow.endDate ? ` · до ${flow.endDate}` : ''}
                      {flow.annualGrowthPct ? ` · +${flow.annualGrowthPct}%/год` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  {isOverriding ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const num = Number(overrideValue);
                        if (!Number.isNaN(num) && num >= 0) {
                          setBranchFlowAmountOverride(flow.id, num);
                        }
                        setOverrideEditId(null);
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="number"
                        autoFocus
                        min={0}
                        step="any"
                        value={overrideValue}
                        onChange={(e) => setOverrideValue(e.target.value)}
                        className="h-7 w-24 rounded-lg border border-amber-500 bg-white px-2 text-xs font-semibold tabular-nums outline-none dark:bg-slate-950 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="h-7 rounded-lg bg-amber-600 px-2 text-xs font-semibold text-white hover:bg-amber-500"
                      >
                        Ок
                      </button>
                      <button
                        type="button"
                        onClick={() => setOverrideEditId(null)}
                        className="h-7 px-1 text-xs text-slate-400"
                      >
                        ✕
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!activeScenario.isBase && !isExtra) {
                          setOverrideEditId(flow.id);
                          setOverrideValue(String(effectiveAmount));
                        } else {
                          startEdit(flow);
                        }
                      }}
                      title={
                        !activeScenario.isBase && !isExtra
                          ? 'Изменить сумму только в этой ветке'
                          : 'Редактировать поток'
                      }
                      className={`text-sm font-bold tabular-nums hover:underline ${
                        flow.kind === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {flow.kind === 'income' ? '+' : '−'}
                      {formatMoney(effectiveAmount, flow.currency)}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleFlow(flow.id)}
                    className={`h-6 w-11 rounded-full p-0.5 transition ${
                      isActive ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    title={isActive ? 'Выключить поток' : 'Включить поток'}
                  >
                    <div
                      className={`h-5 w-5 rounded-full bg-white shadow-sm transition ${
                        isActive ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => startEdit(flow)}
                    title="Редактировать поток"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteFlow(flow.id)}
                    title="Удалить поток"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
