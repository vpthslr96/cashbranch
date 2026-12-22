import React from 'react';
import { CurrencyCode, SimulationResult } from '../types/finance';
import { formatFullRuDate, formatMoney } from '../utils/format';

interface LedgerTabProps {
  sim: SimulationResult;
  baseCurrency: CurrencyCode;
  safetyBuffer: number;
}

export const LedgerTab: React.FC<LedgerTabProps> = ({ sim, baseCurrency, safetyBuffer }) => {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Лента прогноза (ближайшие 60 дат с движениями)
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Показывает по дням, какие поступления и списания происходят и как меняется ликвидный остаток.
        </p>
      </div>

      {sim.ledgerEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          На выбранном горизонте нет запланированных движений.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Дата</th>
                <th className="px-4 py-3 font-semibold">События</th>
                <th className="px-4 py-3 text-right font-semibold">Изм. за день</th>
                <th className="px-4 py-3 text-right font-semibold">Ликвидность</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {sim.ledgerEntries.map((entry) => {
                const isGap = entry.liquidBalance < 0;
                const isWarn = !isGap && entry.liquidBalance < safetyBuffer;

                return (
                  <tr
                    key={entry.dayIndex}
                    className={
                      isGap
                        ? 'bg-rose-500/5 dark:bg-rose-950/20'
                        : isWarn
                          ? 'bg-amber-500/5 dark:bg-amber-950/15'
                          : ''
                    }
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700 dark:text-slate-300">
                      {formatFullRuDate(entry.date)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {entry.events.map((ev, i) => (
                          <span
                            key={i}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                              ev.kind === 'income'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {ev.name}
                            <span className="tabular-nums opacity-80">
                              ({formatMoney(ev.kind === 'income' ? ev.amount : -ev.amount, baseCurrency, { signed: true })})
                            </span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums ${
                        entry.netChange >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatMoney(entry.netChange, baseCurrency, { signed: true })}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums ${
                        isGap
                          ? 'text-rose-600 dark:text-rose-400'
                          : isWarn
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {formatMoney(entry.liquidBalance, baseCurrency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
