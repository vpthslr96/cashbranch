import { createDefaultOverrides, DEFAULT_FX_BYN } from '../data/demoData';
import {
  Account,
  AccountType,
  CurrencyCode,
  FinanceData,
  FinancialGoal,
  FlowCategory,
  FlowKind,
  OneTimeEvent,
  RecurrenceFrequency,
  RecurringFlow,
  Scenario,
} from '../types/finance';
import { rebaseFxRates } from './currency';
import { buildSnapshotFromState } from './snapshots';

export interface WizardAccountInput {
  name: string;
  type: AccountType;
  currency: CurrencyCode;
  balance: number;
  isLiquid: boolean;
  annualRatePct?: number;
}

export interface WizardFlowInput {
  name: string;
  kind: FlowKind;
  category: FlowCategory;
  amount: number;
  currency: CurrencyCode;
  frequency: RecurrenceFrequency;
  dayOfMonth?: number;
  dayOfWeek?: number;
  essential: boolean;
}

export interface WizardEventInput {
  name: string;
  kind: FlowKind;
  amount: number;
  currency: CurrencyCode;
  date: string;
}

export interface WizardGoalInput {
  name: string;
  targetAmount: number;
  currency: CurrencyCode;
  targetDate?: string;
}

export interface QuickSetupPayload {
  baseCurrency: CurrencyCode;
  safetyBuffer: number;
  accounts: WizardAccountInput[];
  flows: WizardFlowInput[];
  event?: WizardEventInput | null;
  goal?: WizardGoalInput | null;
  includeStressBranch: boolean;
}

export function buildDataFromQuickSetup(
  payload: QuickSetupPayload,
  currentData: FinanceData,
  todayIso: string,
): FinanceData {
  const sourceRates =
    Object.keys(currentData.fxRates).length > 0 ? currentData.fxRates : DEFAULT_FX_BYN;
  const rebasedRates = rebaseFxRates(
    sourceRates,
    currentData.baseCurrency,
    payload.baseCurrency,
  );

  const accounts: Account[] = payload.accounts
    .filter((a) => a.name.trim().length > 0 && a.balance > 0)
    .map((a, idx) => ({
      id: `acc-wiz-${idx + 1}`,
      name: a.name.trim(),
      type: a.type,
      currency: a.currency,
      balance: Math.max(0, a.balance),
      annualRatePct: a.annualRatePct ?? 0,
      isLiquid: a.type === 'credit' ? false : a.isLiquid,
      updatedAt: todayIso,
    }));

  const recurringFlows: RecurringFlow[] = payload.flows
    .filter((f) => f.name.trim().length > 0 && f.amount > 0)
    .map((f, idx) => ({
      id: `flow-wiz-${idx + 1}`,
      name: f.name.trim(),
      kind: f.kind,
      category: f.category,
      amount: Math.max(0, f.amount),
      currency: f.currency,
      frequency: f.frequency,
      dayOfMonth:
        f.frequency === 'monthly' || f.frequency === 'quarterly' || f.frequency === 'yearly'
          ? Math.min(31, Math.max(1, f.dayOfMonth ?? 15))
          : undefined,
      dayOfWeek: f.frequency === 'weekly' ? (f.dayOfWeek ?? 1) : undefined,
      startDate: todayIso,
      annualGrowthPct: 0,
      essential: f.kind === 'income' ? true : f.essential,
      enabled: true,
    }));

  const oneTimeEvents: OneTimeEvent[] =
    payload.event && payload.event.name.trim().length > 0 && payload.event.amount > 0
      ? [
          {
            id: 'evt-wiz-1',
            name: payload.event.name.trim(),
            kind: payload.event.kind,
            amount: Math.max(0, payload.event.amount),
            currency: payload.event.currency,
            date: payload.event.date || todayIso,
            enabled: true,
          },
        ]
      : [];

  const goals: FinancialGoal[] =
    payload.goal && payload.goal.name.trim().length > 0 && payload.goal.targetAmount > 0
      ? [
          {
            id: 'goal-wiz-1',
            name: payload.goal.name.trim(),
            targetAmount: Math.max(0, payload.goal.targetAmount),
            currency: payload.goal.currency,
            targetDate: payload.goal.targetDate || undefined,
            color: '#8b5cf6',
            enabled: true,
          },
        ]
      : [];

  const baseScenario: Scenario = {
    id: 'sc-base',
    name: 'Базовый план',
    color: '#10b981',
    description: 'Личный финансовый план (Быстрая настройка)',
    isBase: true,
    overrides: createDefaultOverrides(),
  };

  const scenarios: Scenario[] = [baseScenario];
  let compareScenarioId: string | null = null;

  if (payload.includeStressBranch) {
    const stressId = 'sc-stress';
    scenarios.push({
      id: stressId,
      name: 'Стресс: пауза дохода 2 мес',
      color: '#f59e0b',
      description: 'Проверка подушки при перерыве в доходе на 2 месяца',
      isBase: false,
      overrides: {
        ...createDefaultOverrides(),
        incomePauseMonths: 2,
      },
    });
    compareScenarioId = stressId;
  }

  const nextData: FinanceData = {
    version: 1,
    locale: currentData.locale ?? 'ru',
    uiMode: currentData.uiMode ?? 'simple',
    simpleConfig: currentData.simpleConfig,
    baseCurrency: payload.baseCurrency,
    fxRates: rebasedRates,
    fxUpdatedAt: currentData.fxUpdatedAt || todayIso,
    safetyBuffer: Math.max(0, payload.safetyBuffer),
    accounts,
    recurringFlows,
    oneTimeEvents,
    goals,
    snapshots: [],
    merchantRules: Array.isArray(currentData.merchantRules) ? currentData.merchantRules : [],
    scenarios,
    activeScenarioId: 'sc-base',
    compareScenarioId,
    horizon: currentData.horizon ?? '1y',
    theme: currentData.theme ?? 'dark',
  };

  // Capture initial snapshot on todayIso so Plan vs Actual starts tracking from day 1
  if (accounts.length > 0) {
    nextData.snapshots = [buildSnapshotFromState(nextData, todayIso, 'Старт (Быстрая настройка)')];
  }

  return nextData;
}
