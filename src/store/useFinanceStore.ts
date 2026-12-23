import { create } from 'zustand';
import { get, set } from 'idb-keyval';
import {
  createDefaultOverrides,
  createDemoData,
  createDemoSimpleConfig,
  createEmptyData,
  createEmptySimpleConfig,
} from '../data/demoData';
import { convertToBase, fetchLiveFxRates, rebaseFxRates } from '../engine/currency';
import { addMonths, getTodayIso, parseIsoDate } from '../engine/dateUtils';
import { calculateLoanSchedule, LoanParams } from '../engine/loanMath';
import { buildDataFromQuickSetup, QuickSetupPayload } from '../engine/quickSetup';
import { buildSnapshotFromState } from '../engine/snapshots';
import {
  Account,
  BalanceSnapshot,
  CurrencyCode,
  FinanceData,
  FinancialGoal,
  HorizonKey,
  Locale,
  MerchantRule,
  OneTimeEvent,
  RecurrenceFrequency,
  RecurringFlow,
  Scenario,
  ScenarioOverrides,
  SimpleConfig,
  UiMode,
} from '../types/finance';

const STORAGE_KEY = 'cashbranch_finance_v1';

const BRANCH_COLORS = ['#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#f97316'];

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function monthlyFactor(freq: RecurrenceFrequency): number {
  switch (freq) {
    case 'daily':
      return 30.4375;
    case 'weekly':
      return 4.345;
    case 'biweekly':
      return 2.1725;
    case 'monthly':
      return 1;
    case 'quarterly':
      return 1 / 3;
    case 'yearly':
      return 1 / 12;
  }
}

function deriveSimpleConfigFromLegacy(raw: FinanceData): SimpleConfig {
  const defaults = createDemoSimpleConfig();
  const rates = raw.fxRates ?? {};
  let currentCash = 0;
  let foreignStashUsd = 0;

  for (const acc of raw.accounts ?? []) {
    if (!acc.isLiquid || acc.type === 'credit') continue;
    if (acc.currency === 'USD' && raw.baseCurrency !== 'USD') {
      foreignStashUsd += acc.balance;
    } else {
      currentCash += convertToBase(acc.balance, acc.currency, raw.baseCurrency, rates, 0);
    }
  }

  let monthlyIncome = 0;
  let monthlyExpense = 0;
  for (const f of raw.recurringFlows ?? []) {
    if (!f.enabled) continue;
    const baseAmt = convertToBase(f.amount, f.currency, raw.baseCurrency, rates, 0);
    const monthly = baseAmt * monthlyFactor(f.frequency);
    if (f.kind === 'income') monthlyIncome += monthly;
    else monthlyExpense += monthly;
  }

  const firstGoal = (raw.goals ?? []).find((g) => g.enabled);
  const hasAny = (raw.accounts?.length ?? 0) > 0 || (raw.recurringFlows?.length ?? 0) > 0;
  if (!hasAny) {
    return defaults;
  }

  return {
    ...defaults,
    currentCash: Math.round(currentCash),
    foreignStashUsd: Math.round(foreignStashUsd),
    monthlyIncome: Math.round(monthlyIncome),
    monthlyExpense: Math.round(monthlyExpense),
    safetyBuffer: Math.round(raw.safetyBuffer ?? 0),
    goalName: firstGoal ? firstGoal.name : defaults.goalName,
    goalAmount: firstGoal
      ? Math.round(convertToBase(firstGoal.targetAmount, firstGoal.currency, raw.baseCurrency, rates, 0))
      : defaults.goalAmount,
  };
}

function normalizeFinanceData(raw: FinanceData): FinanceData {
  const simpleConfig: SimpleConfig = raw.simpleConfig
    ? { ...createDemoSimpleConfig(), ...raw.simpleConfig }
    : deriveSimpleConfigFromLegacy(raw);

  return {
    ...raw,
    locale: raw.locale === 'en' ? 'en' : 'ru',
    uiMode: raw.uiMode === 'pro' ? 'pro' : 'simple',
    simpleConfig,
    goals: Array.isArray(raw.goals) ? raw.goals : [],
    snapshots: Array.isArray(raw.snapshots) ? raw.snapshots : [],
    merchantRules: Array.isArray(raw.merchantRules) ? raw.merchantRules : [],
    scenarios: raw.scenarios.map((s) => ({
      ...s,
      overrides: {
        ...createDefaultOverrides(),
        ...s.overrides,
        flowAmountOverrides: s.overrides.flowAmountOverrides ?? {},
      },
    })),
  };
}

async function loadPersisted(): Promise<FinanceData | null> {
  try {
    const val = await get<FinanceData>(STORAGE_KEY);
    if (val && val.version === 1) return normalizeFinanceData(val);
  } catch {
    // Fallback to localStorage
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FinanceData;
      if (parsed && parsed.version === 1) return normalizeFinanceData(parsed);
    }
  } catch {
    // Ignore
  }
  return null;
}

async function savePersisted(data: FinanceData): Promise<void> {
  try {
    await set(STORAGE_KEY, data);
  } catch {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }
}

interface FinanceStore {
  data: FinanceData;
  hydrated: boolean;
  fxLoading: boolean;
  fxError: string | null;

  hydrate: () => Promise<void>;

  // Accounts
  addAccount: (acc: Omit<Account, 'id' | 'updatedAt'>) => void;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  calibrateAccountBalance: (id: string, newBalance: number) => void;
  deleteAccount: (id: string) => void;

  // Flows
  addFlow: (flow: Omit<RecurringFlow, 'id'>, branchOnly?: boolean) => void;
  updateFlow: (id: string, patch: Partial<RecurringFlow>) => void;
  toggleFlow: (id: string) => void;
  deleteFlow: (id: string) => void;

  // Events
  addEvent: (ev: Omit<OneTimeEvent, 'id'>, branchOnly?: boolean) => void;
  updateEvent: (id: string, patch: Partial<OneTimeEvent>) => void;
  toggleEvent: (id: string) => void;
  deleteEvent: (id: string) => void;

  // Goals
  addGoal: (goal: Omit<FinancialGoal, 'id'>) => void;
  updateGoal: (id: string, patch: Partial<FinancialGoal>) => void;
  toggleGoal: (id: string) => void;
  deleteGoal: (id: string) => void;

  // Snapshots (Plan vs Actual)
  captureSnapshot: (note?: string, dateIso?: string) => void;
  addManualSnapshot: (entry: {
    date: string;
    liquidBalance: number;
    netWorth: number;
    note?: string;
  }) => void;
  deleteSnapshot: (id: string) => void;

  // Merchant rules (Statement Spend Audit)
  upsertMerchantRule: (rule: Omit<MerchantRule, 'id'>) => void;
  deleteMerchantRule: (id: string) => void;

  // Branch overrides & Loan constructor
  setBranchFlowAmountOverride: (flowId: string, amount: number | null) => void;
  applyLoanToScenario: (
    params: LoanParams,
    mode: 'new_branch' | 'current_branch',
    branchName?: string,
  ) => void;

  // Scenarios
  setActiveScenario: (id: string) => void;
  setCompareScenario: (id: string | null) => void;
  cloneScenario: (sourceId: string, name: string, description?: string) => string;
  updateActiveOverrides: (patch: Partial<ScenarioOverrides>) => void;
  resetActiveSliders: () => void;
  saveSlidersAsNewBranch: (name: string) => string;
  renameScenario: (id: string, name: string, description?: string) => void;
  deleteScenario: (id: string) => void;

  // Settings & FX
  setUiMode: (mode: UiMode) => void;
  updateSimpleConfig: (patch: Partial<SimpleConfig>) => void;
  resetSimpleConfig: () => void;
  syncSimpleToPro: () => void;
  setHorizon: (horizon: HorizonKey) => void;
  setBaseCurrency: (newBase: CurrencyCode) => void;
  setFxRate: (currency: CurrencyCode, rate: number) => void;
  addCustomCurrency: (code: string, rateToBase: number) => void;
  refreshFxRatesOnline: () => Promise<void>;
  setSafetyBuffer: (amount: number) => void;
  toggleTheme: () => void;
  setLocale: (locale: Locale) => void;

  // Data lifecycle
  exportJson: () => string;
  importJson: (raw: string) => { ok: boolean; error?: string };
  loadDemoData: () => void;
  resetToEmpty: () => void;
  applyQuickSetup: (payload: QuickSetupPayload) => void;
}

function commit(
  setState: (fn: (state: FinanceStore) => Partial<FinanceStore>) => void,
  updater: (data: FinanceData) => FinanceData,
) {
  setState((state) => {
    const next = updater(state.data);
    void savePersisted(next);
    return { data: next };
  });
}

export const useFinanceStore = create<FinanceStore>((setState, getState) => ({
  data: createDemoData(),
  hydrated: false,
  fxLoading: false,
  fxError: null,

  hydrate: async () => {
    const saved = await loadPersisted();
    if (saved) {
      setState({ data: saved, hydrated: true });
    } else {
      const demo = createDemoData();
      void savePersisted(demo);
      setState({ data: demo, hydrated: true });
    }
  },

  addAccount: (acc) =>
    commit(setState, (d) => ({
      ...d,
      accounts: [
        ...d.accounts,
        {
          ...acc,
          id: uid('acc'),
          balance: Math.max(0, acc.balance),
          updatedAt: getTodayIso(),
        },
      ],
    })),

  updateAccount: (id, patch) =>
    commit(setState, (d) => ({
      ...d,
      accounts: d.accounts.map((a) =>
        a.id === id
          ? {
              ...a,
              ...patch,
              balance: patch.balance !== undefined ? Math.max(0, patch.balance) : a.balance,
              updatedAt: getTodayIso(),
            }
          : a,
      ),
    })),

  calibrateAccountBalance: (id, newBalance) =>
    commit(setState, (d) => ({
      ...d,
      accounts: d.accounts.map((a) =>
        a.id === id
          ? { ...a, balance: Math.max(0, newBalance), updatedAt: getTodayIso() }
          : a,
      ),
    })),

  deleteAccount: (id) =>
    commit(setState, (d) => ({
      ...d,
      accounts: d.accounts.filter((a) => a.id !== id),
    })),

  addFlow: (flow, branchOnly = false) =>
    commit(setState, (d) => {
      const newFlow: RecurringFlow = { ...flow, id: uid('flow') };
      const active = d.scenarios.find((s) => s.id === d.activeScenarioId);
      if (branchOnly && active && !active.isBase) {
        return {
          ...d,
          scenarios: d.scenarios.map((s) =>
            s.id === active.id
              ? {
                  ...s,
                  overrides: {
                    ...s.overrides,
                    extraFlows: [...s.overrides.extraFlows, newFlow],
                  },
                }
              : s,
          ),
        };
      }
      return {
        ...d,
        recurringFlows: [...d.recurringFlows, newFlow],
      };
    }),

  updateFlow: (id, patch) =>
    commit(setState, (d) => ({
      ...d,
      recurringFlows: d.recurringFlows.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      scenarios: d.scenarios.map((s) => ({
        ...s,
        overrides: {
          ...s.overrides,
          extraFlows: s.overrides.extraFlows.map((f) => (f.id === id ? { ...f, ...patch } : f)),
        },
      })),
    })),

  toggleFlow: (id) =>
    commit(setState, (d) => {
      const active = d.scenarios.find((s) => s.id === d.activeScenarioId);
      if (!active) return d;

      const isExtraInActive = active.overrides.extraFlows.some((f) => f.id === id);
      if (isExtraInActive) {
        return {
          ...d,
          scenarios: d.scenarios.map((s) =>
            s.id === active.id
              ? {
                  ...s,
                  overrides: {
                    ...s.overrides,
                    extraFlows: s.overrides.extraFlows.map((f) =>
                      f.id === id ? { ...f, enabled: !f.enabled } : f,
                    ),
                  },
                }
              : s,
          ),
        };
      }

      if (active.isBase) {
        return {
          ...d,
          recurringFlows: d.recurringFlows.map((f) =>
            f.id === id ? { ...f, enabled: !f.enabled } : f,
          ),
        };
      }

      const disabled = active.overrides.disabledFlowIds;
      const nextDisabled = disabled.includes(id)
        ? disabled.filter((x) => x !== id)
        : [...disabled, id];
      return {
        ...d,
        scenarios: d.scenarios.map((s) =>
          s.id === active.id
            ? { ...s, overrides: { ...s.overrides, disabledFlowIds: nextDisabled } }
            : s,
        ),
      };
    }),

  deleteFlow: (id) =>
    commit(setState, (d) => ({
      ...d,
      recurringFlows: d.recurringFlows.filter((f) => f.id !== id),
      scenarios: d.scenarios.map((s) => ({
        ...s,
        overrides: {
          ...s.overrides,
          disabledFlowIds: s.overrides.disabledFlowIds.filter((x) => x !== id),
          extraFlows: s.overrides.extraFlows.filter((f) => f.id !== id),
        },
      })),
    })),

  addEvent: (ev, branchOnly = false) =>
    commit(setState, (d) => {
      const newEv: OneTimeEvent = { ...ev, id: uid('evt') };
      const active = d.scenarios.find((s) => s.id === d.activeScenarioId);
      if (branchOnly && active && !active.isBase) {
        return {
          ...d,
          scenarios: d.scenarios.map((s) =>
            s.id === active.id
              ? {
                  ...s,
                  overrides: {
                    ...s.overrides,
                    extraEvents: [...s.overrides.extraEvents, newEv],
                  },
                }
              : s,
          ),
        };
      }
      return {
        ...d,
        oneTimeEvents: [...d.oneTimeEvents, newEv],
      };
    }),

  updateEvent: (id, patch) =>
    commit(setState, (d) => ({
      ...d,
      oneTimeEvents: d.oneTimeEvents.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      scenarios: d.scenarios.map((s) => ({
        ...s,
        overrides: {
          ...s.overrides,
          extraEvents: s.overrides.extraEvents.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        },
      })),
    })),

  toggleEvent: (id) =>
    commit(setState, (d) => {
      const active = d.scenarios.find((s) => s.id === d.activeScenarioId);
      if (!active) return d;

      const isExtraInActive = active.overrides.extraEvents.some((e) => e.id === id);
      if (isExtraInActive) {
        return {
          ...d,
          scenarios: d.scenarios.map((s) =>
            s.id === active.id
              ? {
                  ...s,
                  overrides: {
                    ...s.overrides,
                    extraEvents: s.overrides.extraEvents.map((e) =>
                      e.id === id ? { ...e, enabled: !e.enabled } : e,
                    ),
                  },
                }
              : s,
          ),
        };
      }

      if (active.isBase) {
        return {
          ...d,
          oneTimeEvents: d.oneTimeEvents.map((e) =>
            e.id === id ? { ...e, enabled: !e.enabled } : e,
          ),
        };
      }

      const disabled = active.overrides.disabledEventIds;
      const nextDisabled = disabled.includes(id)
        ? disabled.filter((x) => x !== id)
        : [...disabled, id];
      return {
        ...d,
        scenarios: d.scenarios.map((s) =>
          s.id === active.id
            ? { ...s, overrides: { ...s.overrides, disabledEventIds: nextDisabled } }
            : s,
        ),
      };
    }),

  deleteEvent: (id) =>
    commit(setState, (d) => ({
      ...d,
      oneTimeEvents: d.oneTimeEvents.filter((e) => e.id !== id),
      scenarios: d.scenarios.map((s) => ({
        ...s,
        overrides: {
          ...s.overrides,
          disabledEventIds: s.overrides.disabledEventIds.filter((x) => x !== id),
          extraEvents: s.overrides.extraEvents.filter((e) => e.id !== id),
        },
      })),
    })),

  addGoal: (goal) =>
    commit(setState, (d) => ({
      ...d,
      goals: [...(d.goals ?? []), { ...goal, id: uid('goal') }],
    })),

  updateGoal: (id, patch) =>
    commit(setState, (d) => ({
      ...d,
      goals: (d.goals ?? []).map((g) => (g.id === id ? { ...g, ...patch } : g)),
    })),

  toggleGoal: (id) =>
    commit(setState, (d) => ({
      ...d,
      goals: (d.goals ?? []).map((g) => (g.id === id ? { ...g, enabled: !g.enabled } : g)),
    })),

  deleteGoal: (id) =>
    commit(setState, (d) => ({
      ...d,
      goals: (d.goals ?? []).filter((g) => g.id !== id),
    })),

  captureSnapshot: (note, dateIso = getTodayIso()) =>
    commit(setState, (d) => {
      const snap = buildSnapshotFromState(d, dateIso, note);
      const filtered = (d.snapshots ?? []).filter((s) => s.date !== dateIso);
      const next = [...filtered, snap].sort((a, b) => a.date.localeCompare(b.date));
      return { ...d, snapshots: next };
    }),

  addManualSnapshot: (entry) =>
    commit(setState, (d) => {
      const snap: BalanceSnapshot = {
        id: uid('snap'),
        date: entry.date,
        baseCurrency: d.baseCurrency,
        liquidBalance: entry.liquidBalance,
        netWorth: entry.netWorth,
        debtBalance: 0,
        note: entry.note?.trim() || undefined,
        accounts: [],
      };
      const filtered = (d.snapshots ?? []).filter((s) => s.date !== entry.date);
      const next = [...filtered, snap].sort((a, b) => a.date.localeCompare(b.date));
      return { ...d, snapshots: next };
    }),

  deleteSnapshot: (id) =>
    commit(setState, (d) => ({
      ...d,
      snapshots: (d.snapshots ?? []).filter((s) => s.id !== id),
    })),

  upsertMerchantRule: (rule) =>
    commit(setState, (d) => {
      const pattern = rule.pattern.trim().toLowerCase();
      if (!pattern) return d;
      const existingList = d.merchantRules ?? [];
      const existing = existingList.find((r) => r.pattern.toLowerCase() === pattern);
      if (existing) {
        return {
          ...d,
          merchantRules: existingList.map((r) =>
            r.id === existing.id
              ? { ...r, pattern, category: rule.category, tier: rule.tier, label: rule.label }
              : r,
          ),
        };
      }
      return {
        ...d,
        merchantRules: [
          ...existingList,
          {
            id: uid('rule'),
            pattern,
            category: rule.category,
            tier: rule.tier,
            label: rule.label,
          },
        ],
      };
    }),

  deleteMerchantRule: (id) =>
    commit(setState, (d) => ({
      ...d,
      merchantRules: (d.merchantRules ?? []).filter((r) => r.id !== id),
    })),

  setBranchFlowAmountOverride: (flowId, amount) =>
    commit(setState, (d) => {
      const active = d.scenarios.find((s) => s.id === d.activeScenarioId);
      if (!active || active.isBase) return d;
      const nextOverrides = { ...(active.overrides.flowAmountOverrides ?? {}) };
      if (amount === null || Number.isNaN(amount)) {
        delete nextOverrides[flowId];
      } else {
        nextOverrides[flowId] = Math.max(0, amount);
      }
      return {
        ...d,
        scenarios: d.scenarios.map((s) =>
          s.id === active.id
            ? { ...s, overrides: { ...s.overrides, flowAmountOverrides: nextOverrides } }
            : s,
        ),
      };
    }),

  applyLoanToScenario: (params, mode, branchName) =>
    commit(setState, (d) => {
      const schedule = calculateLoanSchedule(params);
      const startDay = parseIsoDate(params.startDate).day;

      const extraEventsToAdd: OneTimeEvent[] = [];
      if (params.downPayment > 0) {
        extraEventsToAdd.push({
          id: uid('evt'),
          name: `Первый взнос: ${params.name}`,
          kind: 'expense',
          amount: params.downPayment,
          currency: params.currency,
          date: params.startDate,
          enabled: true,
          note: 'Первоначальный взнос по кредиту/ипотеке',
        });
      }

      const extraFlowsToAdd: RecurringFlow[] = [
        {
          id: uid('flow'),
          name: `${params.name} (платёж)`,
          kind: 'expense',
          category: 'debt',
          amount: Math.round(schedule.baseMonthlyPayment * 100) / 100,
          currency: params.currency,
          frequency: 'monthly',
          dayOfMonth: startDay,
          startDate: params.startDate,
          endDate: schedule.endDate,
          annualGrowthPct: 0,
          essential: true,
          enabled: true,
        },
      ];

      if (params.extraMonthlyPayment > 0) {
        extraFlowsToAdd.push({
          id: uid('flow'),
          name: `${params.name} (досрочно)`,
          kind: 'expense',
          category: 'debt',
          amount: params.extraMonthlyPayment,
          currency: params.currency,
          frequency: 'monthly',
          dayOfMonth: startDay,
          startDate: params.startDate,
          endDate: schedule.endDate,
          annualGrowthPct: 0,
          essential: false,
          enabled: true,
        });
      }

      const active = d.scenarios.find((s) => s.id === d.activeScenarioId) ?? d.scenarios[0];
      const baseScenario = d.scenarios.find((s) => s.isBase) ?? d.scenarios[0];

      if (mode === 'current_branch' && !active.isBase) {
        return {
          ...d,
          scenarios: d.scenarios.map((s) =>
            s.id === active.id
              ? {
                  ...s,
                  overrides: {
                    ...s.overrides,
                    extraEvents: [...s.overrides.extraEvents, ...extraEventsToAdd],
                    extraFlows: [...s.overrides.extraFlows, ...extraFlowsToAdd],
                  },
                }
              : s,
          ),
        };
      }

      const newId = uid('sc');
      const color = BRANCH_COLORS[d.scenarios.length % BRANCH_COLORS.length];
      const cloned: Scenario = {
        id: newId,
        name: (branchName || params.name).trim() || `Кредит ${d.scenarios.length}`,
        color,
        description: `Сценарий с кредитом: ${params.name}`,
        isBase: false,
        overrides: {
          ...active.overrides,
          disabledFlowIds: [...active.overrides.disabledFlowIds],
          disabledEventIds: [...active.overrides.disabledEventIds],
          flowAmountOverrides: { ...(active.overrides.flowAmountOverrides ?? {}) },
          extraFlows: [...active.overrides.extraFlows.map((f) => ({ ...f })), ...extraFlowsToAdd],
          extraEvents: [...active.overrides.extraEvents.map((e) => ({ ...e })), ...extraEventsToAdd],
        },
      };

      return {
        ...d,
        scenarios: [...d.scenarios, cloned],
        activeScenarioId: newId,
        compareScenarioId: baseScenario.id,
      };
    }),

  setActiveScenario: (id) =>
    commit(setState, (d) => ({
      ...d,
      activeScenarioId: id,
      compareScenarioId: d.compareScenarioId === id ? null : d.compareScenarioId,
    })),

  setCompareScenario: (id) =>
    commit(setState, (d) => ({
      ...d,
      compareScenarioId: id === d.activeScenarioId ? null : id,
    })),

  cloneScenario: (sourceId, name, description) => {
    const newId = uid('sc');
    commit(setState, (d) => {
      const src = d.scenarios.find((s) => s.id === sourceId) ?? d.scenarios[0];
      const color = BRANCH_COLORS[d.scenarios.length % BRANCH_COLORS.length];
      const cloned: Scenario = {
        id: newId,
        name: name.trim() || `Ветка ${d.scenarios.length}`,
        color,
        description,
        isBase: false,
        overrides: {
          ...src.overrides,
          disabledFlowIds: [...src.overrides.disabledFlowIds],
          disabledEventIds: [...src.overrides.disabledEventIds],
          extraFlows: src.overrides.extraFlows.map((f) => ({ ...f })),
          extraEvents: src.overrides.extraEvents.map((e) => ({ ...e })),
        },
      };
      return {
        ...d,
        scenarios: [...d.scenarios, cloned],
        activeScenarioId: newId,
        compareScenarioId: src.id,
      };
    });
    return newId;
  },

  updateActiveOverrides: (patch) =>
    commit(setState, (d) => ({
      ...d,
      scenarios: d.scenarios.map((s) =>
        s.id === d.activeScenarioId ? { ...s, overrides: { ...s.overrides, ...patch } } : s,
      ),
    })),

  resetActiveSliders: () =>
    commit(setState, (d) => ({
      ...d,
      scenarios: d.scenarios.map((s) =>
        s.id === d.activeScenarioId
          ? {
              ...s,
              overrides: {
                ...s.overrides,
                fxShockPct: 0,
                incomeDeltaPct: 0,
                expenseDeltaPct: 0,
                inflationPct: 0,
                savingsYieldPct: 0,
                incomePauseMonths: 0,
                extraPurchaseAmount: 0,
                extraPurchaseInDays: 30,
              },
            }
          : s,
      ),
    })),

  saveSlidersAsNewBranch: (name) => {
    const newId = uid('sc');
    commit(setState, (d) => {
      const active = d.scenarios.find((s) => s.id === d.activeScenarioId) ?? d.scenarios[0];
      const color = BRANCH_COLORS[d.scenarios.length % BRANCH_COLORS.length];
      const cloned: Scenario = {
        id: newId,
        name: name.trim() || `Сценарий ${d.scenarios.length}`,
        color,
        isBase: false,
        overrides: {
          ...active.overrides,
          disabledFlowIds: [...active.overrides.disabledFlowIds],
          disabledEventIds: [...active.overrides.disabledEventIds],
          extraFlows: active.overrides.extraFlows.map((f) => ({ ...f })),
          extraEvents: active.overrides.extraEvents.map((e) => ({ ...e })),
        },
      };

      const resetBase = active.isBase
        ? d.scenarios.map((s) =>
            s.id === active.id
              ? {
                  ...s,
                  overrides: {
                    ...createDefaultOverrides(),
                  },
                }
              : s,
          )
        : d.scenarios;

      return {
        ...d,
        scenarios: [...resetBase, cloned],
        activeScenarioId: newId,
        compareScenarioId: active.id,
      };
    });
    return newId;
  },

  renameScenario: (id, name, description) =>
    commit(setState, (d) => ({
      ...d,
      scenarios: d.scenarios.map((s) =>
        s.id === id ? { ...s, name: name.trim() || s.name, description } : s,
      ),
    })),

  deleteScenario: (id) =>
    commit(setState, (d) => {
      const target = d.scenarios.find((s) => s.id === id);
      if (!target || target.isBase) return d;
      const remaining = d.scenarios.filter((s) => s.id !== id);
      const base = remaining.find((s) => s.isBase) ?? remaining[0];
      return {
        ...d,
        scenarios: remaining,
        activeScenarioId: d.activeScenarioId === id ? base.id : d.activeScenarioId,
        compareScenarioId: d.compareScenarioId === id ? null : d.compareScenarioId,
      };
    }),

  setUiMode: (mode) => commit(setState, (d) => ({ ...d, uiMode: mode })),

  updateSimpleConfig: (patch) =>
    commit(setState, (d) => ({
      ...d,
      simpleConfig: { ...d.simpleConfig, ...patch },
    })),

  resetSimpleConfig: () =>
    commit(setState, (d) => ({
      ...d,
      simpleConfig: createEmptySimpleConfig(),
    })),

  syncSimpleToPro: () =>
    commit(setState, (d) => {
      const sc = d.simpleConfig;
      const todayIso = getTodayIso();
      const accounts: QuickSetupPayload['accounts'] = [];
      if (sc.currentCash > 0) {
        accounts.push({
          name: d.locale === 'en' ? 'Main account' : 'Основной счёт',
          type: 'checking',
          currency: d.baseCurrency,
          balance: sc.currentCash,
          isLiquid: true,
        });
      }
      if (sc.foreignStashUsd > 0 && d.baseCurrency !== 'USD') {
        accounts.push({
          name: d.locale === 'en' ? 'USD stash' : 'Заначка в USD',
          type: 'savings',
          currency: 'USD',
          balance: sc.foreignStashUsd,
          isLiquid: true,
        });
      }

      const flows: QuickSetupPayload['flows'] = [];
      if (sc.monthlyIncome > 0) {
        flows.push({
          name: d.locale === 'en' ? 'Monthly income' : 'Доход в месяц',
          kind: 'income',
          category: 'salary',
          amount: sc.monthlyIncome,
          currency: d.baseCurrency,
          frequency: 'monthly',
          dayOfMonth: 15,
          essential: true,
        });
      }
      if (sc.monthlyExpense > 0) {
        flows.push({
          name: d.locale === 'en' ? 'Monthly expenses' : 'Расходы в месяц',
          kind: 'expense',
          category: 'living',
          amount: sc.monthlyExpense,
          currency: d.baseCurrency,
          frequency: 'monthly',
          dayOfMonth: 15,
          essential: true,
        });
      }

      const event: QuickSetupPayload['event'] =
        sc.purchaseAmount > 0
          ? {
              name: sc.purchaseName.trim() || (d.locale === 'en' ? 'Planned purchase' : 'Плановая покупка'),
              kind: 'expense',
              amount: sc.purchaseAmount,
              currency: d.baseCurrency,
              date: addMonths(todayIso, Math.max(0, sc.purchaseInMonths)),
            }
          : null;

      const goal: QuickSetupPayload['goal'] =
        sc.goalAmount > 0
          ? {
              name: sc.goalName.trim() || (d.locale === 'en' ? 'Savings goal' : 'Финансовая цель'),
              targetAmount: sc.goalAmount,
              currency: d.baseCurrency,
            }
          : null;

      const built = buildDataFromQuickSetup(
        {
          baseCurrency: d.baseCurrency,
          safetyBuffer: sc.safetyBuffer,
          accounts,
          flows,
          event,
          goal,
          includeStressBranch: true,
        },
        d,
        todayIso,
      );

      return {
        ...built,
        uiMode: 'pro',
        simpleConfig: sc,
      };
    }),

  setHorizon: (horizon) => commit(setState, (d) => ({ ...d, horizon })),

  setBaseCurrency: (newBase) =>
    commit(setState, (d) => {
      if (d.baseCurrency === newBase) return d;
      const rebasedRates = rebaseFxRates(d.fxRates, d.baseCurrency, newBase);
      const oldToNew = rebasedRates[d.baseCurrency] || 1;
      const sc = d.simpleConfig;
      return {
        ...d,
        baseCurrency: newBase,
        fxRates: rebasedRates,
        safetyBuffer: Math.round(d.safetyBuffer * oldToNew),
        simpleConfig: {
          ...sc,
          currentCash: Math.round(sc.currentCash * oldToNew),
          monthlyIncome: Math.round(sc.monthlyIncome * oldToNew),
          monthlyExpense: Math.round(sc.monthlyExpense * oldToNew),
          safetyBuffer: Math.round(sc.safetyBuffer * oldToNew),
          purchaseAmount: Math.round(sc.purchaseAmount * oldToNew),
          goalAmount: Math.round(sc.goalAmount * oldToNew),
        },
        scenarios: d.scenarios.map((s) => ({
          ...s,
          overrides: {
            ...s.overrides,
            extraPurchaseAmount: Math.round(s.overrides.extraPurchaseAmount * oldToNew),
          },
        })),
      };
    }),

  setFxRate: (currency, rate) =>
    commit(setState, (d) => {
      if (currency === d.baseCurrency || rate <= 0) return d;
      return {
        ...d,
        fxRates: { ...d.fxRates, [currency]: rate },
        fxUpdatedAt: getTodayIso(),
      };
    }),

  addCustomCurrency: (code, rateToBase) =>
    commit(setState, (d) => {
      const norm = code.trim().toUpperCase();
      if (!norm || rateToBase <= 0) return d;
      return {
        ...d,
        fxRates: { ...d.fxRates, [norm]: rateToBase },
        fxUpdatedAt: getTodayIso(),
      };
    }),

  refreshFxRatesOnline: async () => {
    setState({ fxLoading: true, fxError: null });
    try {
      const { data } = getState();
      const currencies = Object.keys(data.fxRates);
      const fresh = await fetchLiveFxRates(data.baseCurrency, currencies);
      commit(setState, (d) => ({
        ...d,
        fxRates: { ...d.fxRates, ...fresh, [d.baseCurrency]: 1 },
        fxUpdatedAt: getTodayIso(),
      }));
      setState({ fxLoading: false });
    } catch (err) {
      setState({
        fxLoading: false,
        fxError: err instanceof Error ? err.message : 'Не удалось обновить курсы',
      });
    }
  },

  setSafetyBuffer: (amount) =>
    commit(setState, (d) => ({ ...d, safetyBuffer: Math.max(0, amount) })),

  toggleTheme: () =>
    commit(setState, (d) => ({
      ...d,
      theme: d.theme === 'dark' ? 'light' : 'dark',
    })),

  setLocale: (locale) =>
    commit(setState, (d) => ({
      ...d,
      locale,
    })),

  exportJson: () => JSON.stringify(getState().data, null, 2),

  importJson: (raw) => {
    try {
      const parsed = JSON.parse(raw) as Partial<FinanceData>;
      if (
        !parsed ||
        parsed.version !== 1 ||
        !parsed.baseCurrency ||
        !Array.isArray(parsed.accounts) ||
        !Array.isArray(parsed.recurringFlows) ||
        !Array.isArray(parsed.oneTimeEvents) ||
        !Array.isArray(parsed.scenarios) ||
        parsed.scenarios.length === 0
      ) {
        return { ok: false, error: 'Неверная структура JSON-файла CashBranch' };
      }
      const hydratedData = normalizeFinanceData(parsed as FinanceData);
      void savePersisted(hydratedData);
      setState({ data: hydratedData });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Не удалось разобрать JSON-файл' };
    }
  },

  loadDemoData: () => {
    const demo = createDemoData();
    void savePersisted(demo);
    setState({ data: demo });
  },

  resetToEmpty: () => {
    const empty = createEmptyData(getState().data.baseCurrency);
    void savePersisted(empty);
    setState({ data: empty });
  },

  applyQuickSetup: (payload) =>
    commit(setState, (d) => buildDataFromQuickSetup(payload, d, getTodayIso())),
}));
