import React, { useState } from 'react';
import { Camera, Check, Pencil, Plus, Trash2, Wand2, X } from 'lucide-react';
import { useFinanceStore } from '../store/useFinanceStore';
import { Account, AccountType, CurrencyCode } from '../types/finance';
import { convertToBase } from '../engine/currency';
import { formatMoney } from '../utils/format';
import { InfoTip } from './InfoTip';
import { SetupWizardModal } from './SetupWizardModal';

const TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Карта / расчётный',
  cash: 'Наличные',
  savings: 'Накопительный / вклад',
  investment: 'Инвестиции',
  credit: 'Кредит / рассрочка',
};

export const AccountsTab: React.FC = () => {
  const { data, addAccount, calibrateAccountBalance, updateAccount, deleteAccount, captureSnapshot } =
    useFinanceStore();
  const [snapToast, setSnapToast] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);

  const [calibratingId, setCalibratingId] = useState<string | null>(null);
  const [calibValue, setCalibValue] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<AccountType>('checking');
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [editBalance, setEditBalance] = useState('0');
  const [editRate, setEditRate] = useState('0');
  const [editLiquid, setEditLiquid] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('checking');
  const [currency, setCurrency] = useState<CurrencyCode>(data.baseCurrency);
  const [balance, setBalance] = useState('');
  const [annualRatePct, setAnnualRatePct] = useState('0');
  const [isLiquid, setIsLiquid] = useState(true);

  const currencies = Object.keys(data.fxRates);

  const startCalibrate = (acc: Account) => {
    setCalibratingId(acc.id);
    setCalibValue(String(acc.balance));
  };

  const commitCalibrate = (id: string) => {
    const num = Number(calibValue);
    if (!Number.isNaN(num) && num >= 0) {
      calibrateAccountBalance(id, num);
    }
    setCalibratingId(null);
  };

  const startEdit = (acc: Account) => {
    setCalibratingId(null);
    setEditingId(acc.id);
    setEditName(acc.name);
    setEditType(acc.type);
    setEditCurrency(acc.currency);
    setEditBalance(String(acc.balance));
    setEditRate(String(acc.annualRatePct ?? 0));
    setEditLiquid(acc.isLiquid);
  };

  const commitEdit = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editName.trim()) return;
    updateAccount(id, {
      name: editName.trim(),
      type: editType,
      currency: editCurrency,
      balance: Math.max(0, Number(editBalance) || 0),
      annualRatePct: Number(editRate) || 0,
      isLiquid: editType === 'credit' ? false : editLiquid,
    });
    setEditingId(null);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addAccount({
      name: name.trim(),
      type,
      currency,
      balance: Math.max(0, Number(balance) || 0),
      annualRatePct: Number(annualRatePct) || 0,
      isLiquid: type === 'credit' ? false : isLiquid,
    });
    setName('');
    setBalance('');
    setAnnualRatePct('0');
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Счета, накопления и долги
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Нажмите на сумму любого счёта для быстрой калибровки остатка или на иконку карандаша для полного редактирования.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              captureSnapshot('Калибровка счетов');
              setSnapToast(true);
              setTimeout(() => setSnapToast(false), 2500);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-700 transition hover:bg-cyan-500/20 dark:text-cyan-300"
          >
            {snapToast ? <Check className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            {snapToast ? 'Снимок сохранён!' : 'Зафиксировать снимок'}
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
          >
            <Plus className="h-4 w-4" />
            Добавить счёт
          </button>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-950/60"
        >
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Название счёта
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Напр. Карта Альфа"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Тип счёта
            </label>
            <select
              value={type}
              onChange={(e) => {
                const t = e.target.value as AccountType;
                setType(t);
                setIsLiquid(t === 'checking' || t === 'cash' || t === 'savings');
              }}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {Object.entries(TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {type === 'credit' ? 'Текущий долг и валюта' : 'Текущий остаток и валюта'}
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                step="any"
                required
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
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
              Процент (% годовых)
            </label>
            <input
              type="number"
              step="0.1"
              value={annualRatePct}
              onChange={(e) => setAnnualRatePct(e.target.value)}
              placeholder="0"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-end justify-between gap-2">
            {type !== 'credit' && (
              <label className="mb-2 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isLiquid}
                  onChange={(e) => setIsLiquid(e.target.checked)}
                  className="accent-emerald-500"
                />
                Ликвидный
                <InfoTip
                  title="Ликвидный счёт"
                  text="Ликвидные счета (карты, наличные, отзывные вклады) участвуют в расчёте Safe-to-Spend и подушки (Runway)."
                />
              </label>
            )}
            <button
              type="submit"
              className="ml-auto h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Сохранить
            </button>
          </div>
        </form>
      )}

      {data.accounts.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          <p>Пока нет ни одного счёта. Добавьте карты или запустите пошаговую настройку.</p>
          <button
            type="button"
            onClick={() => setWizardOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Wand2 className="h-4 w-4" />
            Запустить мастер быстрой настройки за 2 минуты
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {data.accounts.map((acc) => {
            const baseEq = convertToBase(
              acc.balance,
              acc.currency,
              data.baseCurrency,
              data.fxRates,
            );
            const isCalib = calibratingId === acc.id;
            const isEditing = editingId === acc.id;

            if (isEditing) {
              return (
                <form
                  key={acc.id}
                  onSubmit={(e) => commitEdit(e, acc.id)}
                  className="flex flex-col gap-2.5 rounded-2xl border border-emerald-500/40 bg-white p-4 shadow-sm dark:bg-slate-900/90"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      Редактирование счёта
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Название счёта
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Тип счёта
                      </label>
                      <select
                        value={editType}
                        onChange={(e) => {
                          const t = e.target.value as AccountType;
                          setEditType(t);
                          if (t === 'credit') setEditLiquid(false);
                        }}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {Object.entries(TYPE_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Процент (% годовых)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={editRate}
                        onChange={(e) => setEditRate(e.target.value)}
                        placeholder="0"
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {editType === 'credit' ? 'Текущий долг и валюта' : 'Текущий остаток и валюта'}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={editBalance}
                        onChange={(e) => setEditBalance(e.target.value)}
                        className="h-8 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <select
                        value={editCurrency}
                        onChange={(e) => setEditCurrency(e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {currencies.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    {editType !== 'credit' ? (
                      <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={editLiquid}
                          onChange={(e) => setEditLiquid(e.target.checked)}
                          className="accent-emerald-500"
                        />
                        Ликвидный
                        <InfoTip
                          title="Ликвидный счёт"
                          text="Ликвидные счета (карты, наличные, отзывные вклады) участвуют в расчёте Safe-to-Spend и подушки (Runway)."
                        />
                      </label>
                    ) : (
                      <span />
                    )}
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
                key={acc.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-slate-900 dark:text-white">{acc.name}</h4>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          acc.type === 'credit'
                            ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                            : acc.isLiquid
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {acc.type === 'credit'
                          ? 'Долг'
                          : acc.isLiquid
                            ? 'Ликвидный'
                            : 'Долгосрочный'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {TYPE_LABELS[acc.type]}
                      {acc.annualRatePct ? ` · ${acc.annualRatePct}% годовых` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(acc)}
                      title="Редактировать счёт"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAccount(acc.id)}
                      title="Удалить счёт"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-end justify-between gap-2">
                  <div>
                    {isCalib ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          autoFocus
                          step="any"
                          min={0}
                          value={calibValue}
                          onChange={(e) => setCalibValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitCalibrate(acc.id);
                            if (e.key === 'Escape') setCalibratingId(null);
                          }}
                          className="h-8 w-32 rounded-lg border border-emerald-500 bg-white px-2.5 text-sm font-bold tabular-nums outline-none dark:bg-slate-950 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => commitCalibrate(acc.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-500"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startCalibrate(acc)}
                        title="Нажмите для быстрой калибровки остатка"
                        className="group flex items-center gap-1.5 text-left"
                      >
                        <span
                          className={`text-xl font-bold tabular-nums ${
                            acc.type === 'credit'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {acc.type === 'credit' ? '−' : ''}
                          {formatMoney(acc.balance, acc.currency)}
                        </span>
                        <Pencil className="h-3.5 w-3.5 text-slate-400 opacity-0 transition group-hover:opacity-100" />
                      </button>
                    )}

                    {acc.currency !== data.baseCurrency && (
                      <div className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        ≈ {acc.type === 'credit' ? '−' : ''}
                        {formatMoney(baseEq, data.baseCurrency)}
                      </div>
                    )}
                  </div>

                  {acc.type !== 'credit' && (
                    <button
                      type="button"
                      onClick={() => updateAccount(acc.id, { isLiquid: !acc.isLiquid })}
                      className="text-[11px] font-medium text-slate-400 underline-offset-2 hover:text-slate-600 hover:underline dark:hover:text-slate-200"
                    >
                      {acc.isLiquid ? 'В долгосроч.' : 'В ликвид.'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SetupWizardModal open={wizardOpen} onClose={() => setWizardOpen(false)} />
    </div>
  );
};
