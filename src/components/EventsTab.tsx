import React, { useState } from 'react';
import { Calendar, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import { useFinanceStore } from '../store/useFinanceStore';
import { addDays, addMonths, getTodayIso } from '../engine/dateUtils';
import {
  CurrencyCode,
  FinancialGoal,
  FlowKind,
  OneTimeEvent,
  Scenario,
  SimulationResult,
} from '../types/finance';
import { formatFullRuDate, formatMoney } from '../utils/format';

interface EventsTabProps {
  activeScenario: Scenario;
  sim: SimulationResult;
}

const GOAL_COLORS = ['#8b5cf6', '#06b6d4', '#10b981', '#ec4899', '#f59e0b'];

export const EventsTab: React.FC<EventsTabProps> = ({ activeScenario, sim }) => {
  const {
    data,
    addEvent,
    updateEvent,
    toggleEvent,
    deleteEvent,
    addGoal,
    updateGoal,
    toggleGoal,
    deleteGoal,
  } = useFinanceStore();

  const currencies = Object.keys(data.fxRates);

  // Goal add/edit state
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrency, setGoalCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [goalDate, setGoalDate] = useState(addMonths(getTodayIso(), 12));

  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editGoalName, setEditGoalName] = useState('');
  const [editGoalTarget, setEditGoalTarget] = useState('');
  const [editGoalCurrency, setEditGoalCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [editGoalDate, setEditGoalDate] = useState('');

  // Event add/edit state
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<FlowKind>('expense');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [date, setDate] = useState(addDays(getTodayIso(), 30));
  const [note, setNote] = useState('');
  const [branchOnly, setBranchOnly] = useState(!activeScenario.isBase);

  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editEvName, setEditEvName] = useState('');
  const [editEvKind, setEditEvKind] = useState<FlowKind>('expense');
  const [editEvAmount, setEditEvAmount] = useState('');
  const [editEvCurrency, setEditEvCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [editEvDate, setEditEvDate] = useState('');
  const [editEvNote, setEditEvNote] = useState('');

  const disabledSet = new Set(activeScenario.overrides.disabledEventIds);
  const goalProgressMap = new Map(sim.goalProgress.map((gp) => [gp.goalId, gp]));

  const allEvents = [
    ...data.oneTimeEvents.map((e) => ({ ev: e, isExtra: false })),
    ...activeScenario.overrides.extraEvents.map((e) => ({ ev: e, isExtra: true })),
  ].sort((a, b) => a.ev.date.localeCompare(b.ev.date));

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalName.trim() || !goalTarget) return;
    addGoal({
      name: goalName.trim(),
      targetAmount: Math.max(0, Number(goalTarget) || 0),
      currency: goalCurrency,
      targetDate: goalDate || undefined,
      color: GOAL_COLORS[(data.goals?.length ?? 0) % GOAL_COLORS.length],
      enabled: true,
    });
    setGoalName('');
    setGoalTarget('');
    setShowAddGoal(false);
  };

  const startEditGoal = (g: FinancialGoal) => {
    setEditingGoalId(g.id);
    setEditGoalName(g.name);
    setEditGoalTarget(String(g.targetAmount));
    setEditGoalCurrency(g.currency);
    setEditGoalDate(g.targetDate ?? '');
  };

  const commitEditGoal = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editGoalName.trim()) return;
    updateGoal(id, {
      name: editGoalName.trim(),
      targetAmount: Math.max(0, Number(editGoalTarget) || 0),
      currency: editGoalCurrency,
      targetDate: editGoalDate || undefined,
    });
    setEditingGoalId(null);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !amount || !date) return;
    addEvent(
      {
        name: name.trim(),
        kind,
        amount: Math.max(0, Number(amount) || 0),
        currency,
        date,
        enabled: true,
        note: note.trim() || undefined,
      },
      branchOnly && !activeScenario.isBase,
    );
    setName('');
    setAmount('');
    setNote('');
    setShowAdd(false);
  };

  const startEditEvent = (ev: OneTimeEvent) => {
    setEditingEventId(ev.id);
    setEditEvName(ev.name);
    setEditEvKind(ev.kind);
    setEditEvAmount(String(ev.amount));
    setEditEvCurrency(ev.currency);
    setEditEvDate(ev.date);
    setEditEvNote(ev.note ?? '');
  };

  const commitEditEvent = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editEvName.trim() || !editEvDate) return;
    updateEvent(id, {
      name: editEvName.trim(),
      kind: editEvKind,
      amount: Math.max(0, Number(editEvAmount) || 0),
      currency: editEvCurrency,
      date: editEvDate,
      note: editEvNote.trim() || undefined,
    });
    setEditingEventId(null);
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Financial Goals */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <Target className="h-4 w-4 text-violet-500" />
              Финансовые цели
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Линии целей отображаются на графике. Движок автоматически рассчитывает дату достижения.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddGoal((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" />
            Добавить цель
          </button>
        </div>

        {showAddGoal && (
          <form
            onSubmit={handleAddGoal}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/60"
          >
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Название цели
              </label>
              <input
                type="text"
                required
                value={goalName}
                onChange={(e) => setGoalName(e.target.value)}
                placeholder="Напр. Резерв 50k"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Целевая сумма и валюта
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="0"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs tabular-nums outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <select
                  value={goalCurrency}
                  onChange={(e) => setGoalCurrency(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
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
                Дедлайн (опц.)
              </label>
              <input
                type="date"
                value={goalDate}
                onChange={(e) => setGoalDate(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="h-9 w-full rounded-lg bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Создать цель
              </button>
            </div>
          </form>
        )}

        {(data.goals ?? []).length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Цели пока не заданы. Добавьте финансовую цель, чтобы увидеть дату её достижения на графике.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(data.goals ?? []).map((g) => {
              const gp = goalProgressMap.get(g.id);
              const isEditing = editingGoalId === g.id;

              if (isEditing) {
                return (
                  <form
                    key={g.id}
                    onSubmit={(e) => commitEditGoal(e, g.id)}
                    className="flex flex-col gap-2.5 rounded-2xl border border-violet-500/40 bg-white p-4 shadow-sm dark:bg-slate-900/90"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                        Редактирование цели
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingGoalId(null)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={editGoalName}
                      onChange={(e) => setEditGoalName(e.target.value)}
                      className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={editGoalTarget}
                        onChange={(e) => setEditGoalTarget(e.target.value)}
                        className="h-8 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs tabular-nums outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <select
                        value={editGoalCurrency}
                        onChange={(e) => setEditGoalCurrency(e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {currencies.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={editGoalDate}
                        onChange={(e) => setEditGoalDate(e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      className="ml-auto h-8 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      Сохранить
                    </button>
                  </form>
                );
              }

              return (
                <div
                  key={g.id}
                  className={`rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition dark:border-slate-800/80 dark:bg-slate-900/70 ${
                    g.enabled ? '' : 'opacity-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: g.color }}
                      />
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {g.name}
                      </h4>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleGoal(g.id)}
                        className={`h-5 w-9 rounded-full p-0.5 transition ${
                          g.enabled ? 'bg-violet-500' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <div
                          className={`h-4 w-4 rounded-full bg-white shadow-sm transition ${
                            g.enabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditGoal(g)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteGoal(g.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 flex items-baseline justify-between text-xs tabular-nums">
                    <span className="font-bold text-slate-900 dark:text-white">
                      Цель: {formatMoney(g.targetAmount, g.currency)}
                    </span>
                    {gp && (
                      <span className="text-slate-500 dark:text-slate-400">
                        Сейчас: {Math.round(gp.currentProgressPct)}%
                      </span>
                    )}
                  </div>

                  {gp && (
                    <>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${gp.currentProgressPct}%`,
                            backgroundColor: g.color,
                          }}
                        />
                      </div>
                      <div className="mt-2 text-xs">
                        {gp.reachedDate ? (
                          <span
                            className={`font-medium ${
                              gp.onTrack === false
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            Достигнешь {formatFullRuDate(gp.reachedDate)} (через{' '}
                            {Math.max(0, Math.round((gp.daysToGoal ?? 0) / 30))} мес)
                            {g.targetDate && gp.onTrack === false
                              ? ` · дедлайн ${formatFullRuDate(g.targetDate)}`
                              : ''}
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            Не достигается на текущем горизонте (увеличь горизонт или доходы)
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: One-Time Events */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Разовые события
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Крупные покупки, отпуск, налоги или премии. Справа показан прогнозный остаток после события.
            </p>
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
            Добавить событие
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleAdd}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-slate-950/60"
          >
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Название события
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Напр. Отпуск"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Тип
              </label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as FlowKind)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="expense">Трата / цель (−)</option>
                <option value="income">Поступление (+)</option>
              </select>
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
                Дата события
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-end justify-between gap-2">
              {!activeScenario.isBase && (
                <label className="mb-2 flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-300">
                  <input
                    type="checkbox"
                    checked={branchOnly}
                    onChange={(e) => setBranchOnly(e.target.checked)}
                    className="accent-amber-500"
                  />
                  Ветка
                </label>
              )}
              <button
                type="submit"
                className="ml-auto h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Добавить
              </button>
            </div>
          </form>
        )}

        {allEvents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Разовых событий пока нет. Добавьте крупную покупку или премию, чтобы проверить влияние на график.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:divide-slate-800/80 dark:border-slate-800/80 dark:bg-slate-900/70">
            {allEvents.map(({ ev, isExtra }) => {
              const isActive = isExtra ? ev.enabled : ev.enabled && !disabledSet.has(ev.id);
              const postBalance = sim.eventPostBalances[ev.id];
              const hasPost = postBalance !== undefined && isActive;
              const postStatus =
                !hasPost
                  ? null
                  : postBalance < 0
                    ? 'gap'
                    : postBalance < data.safetyBuffer
                      ? 'warn'
                      : 'ok';

              if (editingEventId === ev.id) {
                return (
                  <form
                    key={ev.id}
                    onSubmit={(e) => commitEditEvent(e, ev.id)}
                    className="grid grid-cols-1 gap-2.5 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5 dark:bg-slate-950/60"
                  >
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Название события
                      </label>
                      <input
                        type="text"
                        required
                        value={editEvName}
                        onChange={(e) => setEditEvName(e.target.value)}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Тип
                      </label>
                      <select
                        value={editEvKind}
                        onChange={(e) => setEditEvKind(e.target.value as FlowKind)}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        <option value="expense">Трата / цель (−)</option>
                        <option value="income">Поступление (+)</option>
                      </select>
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
                          value={editEvAmount}
                          onChange={(e) => setEditEvAmount(e.target.value)}
                          className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <select
                          value={editEvCurrency}
                          onChange={(e) => setEditEvCurrency(e.target.value)}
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
                        Дата события
                      </label>
                      <input
                        type="date"
                        value={editEvDate}
                        onChange={(e) => setEditEvDate(e.target.value)}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="flex items-end justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingEventId(null)}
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
                  </form>
                );
              }

              return (
                <div
                  key={ev.id}
                  className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition ${
                    isActive ? '' : 'opacity-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <Calendar className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {ev.name}
                        </span>
                        {isExtra && (
                          <span className="rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                            Только в ветке
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatFullRuDate(ev.date)}
                        {ev.note ? ` · ${ev.note}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {hasPost && (
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                          postStatus === 'gap'
                            ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                            : postStatus === 'warn'
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        После: {formatMoney(postBalance, data.baseCurrency)}
                      </span>
                    )}

                    <span
                      className={`text-sm font-bold tabular-nums ${
                        ev.kind === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {ev.kind === 'income' ? '+' : '−'}
                      {formatMoney(ev.amount, ev.currency)}
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleEvent(ev.id)}
                      className={`h-6 w-11 rounded-full p-0.5 transition ${
                        isActive ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <div
                        className={`h-5 w-5 rounded-full bg-white shadow-sm transition ${
                          isActive ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => startEditEvent(ev)}
                      title="Редактировать событие"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteEvent(ev.id)}
                      title="Удалить событие"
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
    </div>
  );
};
