import React, { useState } from 'react';
import { RefreshCw, Shield, Trash2 } from 'lucide-react';
import { useFinanceStore } from '../store/useFinanceStore';
import { formatFullRuDate } from '../utils/format';

export const SettingsTab: React.FC = () => {
  const {
    data,
    fxLoading,
    fxError,
    setSafetyBuffer,
    setFxRate,
    addCustomCurrency,
    refreshFxRatesOnline,
    renameScenario,
    deleteScenario,
  } = useFinanceStore();

  const [newCode, setNewCode] = useState('');
  const [newRate, setNewRate] = useState('');

  const handleAddCurrency = (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Number(newRate);
    if (!newCode.trim() || Number.isNaN(rate) || rate <= 0) return;
    addCustomCurrency(newCode, rate);
    setNewCode('');
    setNewRate('');
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Safety Buffer & FX */}
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Минимальный порог подушки безопасности
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Сумма в {data.baseCurrency}, ниже которой нельзя опускаться. От неё считается Safe-to-Spend.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="number"
              min={0}
              step={100}
              value={data.safetyBuffer}
              onChange={(e) => setSafetyBuffer(Number(e.target.value) || 0)}
              className="h-9 w-44 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <span className="text-xs font-semibold text-slate-500">{data.baseCurrency}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Курсы валют к {data.baseCurrency}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Обновлено: {formatFullRuDate(data.fxUpdatedAt)}
              </p>
            </div>
            <button
              type="button"
              disabled={fxLoading}
              onClick={() => void refreshFxRatesOnline()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${fxLoading ? 'animate-spin' : ''}`} />
              {fxLoading ? 'Обновляю...' : 'Обновить онлайн'}
            </button>
          </div>

          {fxError && (
            <div className="mt-2 rounded-lg bg-rose-500/10 px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400">
              {fxError}
            </div>
          )}

          <div className="mt-4 space-y-2">
            {Object.entries(data.fxRates).map(([code, rate]) => (
              <div
                key={code}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950/60"
              >
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  1 {code} =
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.0001"
                    min={0.0001}
                    disabled={code === data.baseCurrency}
                    value={rate}
                    onChange={(e) => setFxRate(code, Number(e.target.value) || 0)}
                    className="h-7 w-28 rounded-lg border border-slate-200 bg-white px-2 text-right font-semibold tabular-nums outline-none focus:border-emerald-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="w-9 text-slate-500">{data.baseCurrency}</span>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddCurrency} className="mt-4 flex flex-wrap gap-2">
            <input
              type="text"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="Код (PLN, GEL...)"
              className="h-8 w-32 rounded-lg border border-slate-200 bg-white px-2.5 text-xs uppercase outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <input
              type="number"
              step="0.0001"
              min={0.0001}
              value={newRate}
              onChange={(e) => setNewRate(e.target.value)}
              placeholder={`Курс в ${data.baseCurrency}`}
              className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              className="h-8 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950"
            >
              Добавить
            </button>
          </form>
        </div>
      </div>

      {/* Scenarios Manager */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Управление ветками сценариев
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Переименуйте или удалите ненужные ветки «Что если». Базовый план удалить нельзя.
        </p>

        <div className="mt-4 space-y-3">
          {data.scenarios.map((sc) => (
            <div
              key={sc.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3 dark:border-slate-800"
            >
              <div className="flex flex-1 items-center gap-2.5">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: sc.color }}
                />
                <input
                  type="text"
                  value={sc.name}
                  onChange={(e) => renameScenario(sc.id, e.target.value, sc.description)}
                  className="w-full rounded-md bg-transparent px-1.5 py-0.5 text-xs font-semibold text-slate-900 outline-none focus:bg-slate-100 dark:text-white dark:focus:bg-slate-800"
                />
              </div>

              {sc.isBase ? (
                <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Базовая
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => deleteScenario(sc.id)}
                  title="Удалить ветку"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
