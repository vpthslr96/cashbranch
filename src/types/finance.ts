export type CurrencyCode = 'BYN' | 'USD' | 'EUR' | 'RUB' | 'USDT' | (string & {});

export type AccountType = 'checking' | 'cash' | 'savings' | 'investment' | 'credit';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: CurrencyCode;
  /** Always >= 0. For 'credit' accounts, represents current debt owed. */
  balance: number;
  annualRatePct?: number;
  isLiquid: boolean;
  updatedAt: string;
}

export type FlowKind = 'income' | 'expense';

export type RecurrenceFrequency =
  | 'daily'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly';

export type FlowCategory =
  | 'salary'
  | 'freelance'
  | 'housing'
  | 'living'
  | 'debt'
  | 'subscription'
  | 'savings_transfer'
  | 'other';

export interface RecurringFlow {
  id: string;
  name: string;
  kind: FlowKind;
  category: FlowCategory;
  amount: number;
  currency: CurrencyCode;
  frequency: RecurrenceFrequency;
  dayOfMonth?: number;
  dayOfWeek?: number;
  monthOfYear?: number;
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD */
  endDate?: string;
  annualGrowthPct?: number;
  essential: boolean;
  enabled: boolean;
}

export interface OneTimeEvent {
  id: string;
  name: string;
  kind: FlowKind;
  amount: number;
  currency: CurrencyCode;
  /** YYYY-MM-DD */
  date: string;
  enabled: boolean;
  note?: string;
}

export interface FinancialGoal {
  id: string;
  name: string;
  targetAmount: number;
  currency: CurrencyCode;
  targetDate?: string;
  color: string;
  enabled: boolean;
}

export interface SnapshotAccountEntry {
  accountId: string;
  name: string;
  currency: CurrencyCode;
  balance: number;
  type: AccountType;
  isLiquid: boolean;
}

export interface BalanceSnapshot {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  baseCurrency: CurrencyCode;
  liquidBalance: number;
  netWorth: number;
  debtBalance: number;
  note?: string;
  accounts: SnapshotAccountEntry[];
}

export interface ScenarioOverrides {
  disabledFlowIds: string[];
  disabledEventIds: string[];
  flowAmountOverrides?: Record<string, number>;
  extraFlows: RecurringFlow[];
  extraEvents: OneTimeEvent[];
  fxShockPct: number;
  incomeDeltaPct: number;
  expenseDeltaPct: number;
  inflationPct: number;
  savingsYieldPct: number;
  incomePauseMonths: number;
  /** In baseCurrency */
  extraPurchaseAmount: number;
  extraPurchaseInDays: number;
}

export interface Scenario {
  id: string;
  name: string;
  color: string;
  description?: string;
  isBase: boolean;
  overrides: ScenarioOverrides;
}

export type HorizonKey = '3m' | '1y' | '2y' | '5y' | '10y';

export type ThemeMode = 'dark' | 'light';

export type Locale = 'ru' | 'en';

export type UiMode = 'simple' | 'pro';

export type SimpleHorizonMonths = 6 | 12 | 24 | 60;

export type SpendTier = 'fixed' | 'essential_flex' | 'cuttable' | 'uncategorized';

export type SpendCategory =
  | 'housing'
  | 'debt'
  | 'telecom'
  | 'groceries'
  | 'health'
  | 'transport'
  | 'personal_home'
  | 'dining'
  | 'taxi'
  | 'marketplaces'
  | 'subscriptions'
  | 'entertainment'
  | 'cash_transfers'
  | 'uncategorized';

export interface MerchantRule {
  id: string;
  pattern: string;
  category: SpendCategory;
  tier: SpendTier;
  label?: string;
}

export interface SimpleConfig {
  currentCash: number;
  foreignStashUsd: number;
  monthlyIncome: number;
  monthlyExpense: number;
  safetyBuffer: number;
  horizonMonths: SimpleHorizonMonths;
  purchaseName: string;
  purchaseAmount: number;
  purchaseInMonths: number;
  goalName: string;
  goalAmount: number;
}

export interface FinanceData {
  version: 1;
  locale: Locale;
  uiMode: UiMode;
  simpleConfig: SimpleConfig;
  baseCurrency: CurrencyCode;
  /** fxRates[c] = value of 1 unit of c in baseCurrency. fxRates[baseCurrency] === 1 */
  fxRates: Record<string, number>;
  fxUpdatedAt: string;
  safetyBuffer: number;
  accounts: Account[];
  recurringFlows: RecurringFlow[];
  oneTimeEvents: OneTimeEvent[];
  goals: FinancialGoal[];
  snapshots: BalanceSnapshot[];
  merchantRules: MerchantRule[];
  scenarios: Scenario[];
  activeScenarioId: string;
  compareScenarioId: string | null;
  horizon: HorizonKey;
  theme: ThemeMode;
}

export interface DayEventItem {
  name: string;
  amount: number;
  kind: FlowKind;
}

export interface DailySnapshot {
  dayIndex: number;
  date: string;
  liquidBalance: number;
  investmentBalance: number;
  debtBalance: number;
  netWorth: number;
  netChange: number;
  events: DayEventItem[];
}

export interface ChartPoint {
  dayIndex: number;
  date: string;
  label: string;
  liquidBalance: number;
  netWorth: number;
  events: DayEventItem[];
}

export interface LedgerEntry {
  dayIndex: number;
  date: string;
  liquidBalance: number;
  netWorth: number;
  netChange: number;
  events: DayEventItem[];
}

export interface CurrencyExposure {
  currency: CurrencyCode;
  nativeAmount: number;
  baseAmount: number;
  sharePct: number;
  displayPct: number;
}

export interface GoalProgress {
  goalId: string;
  name: string;
  targetInBase: number;
  currentProgressPct: number;
  reachedDate: string | null;
  daysToGoal: number | null;
  color: string;
  onTrack: boolean | null;
}

export interface ChartEventMarker {
  id: string;
  name: string;
  date: string;
  label: string;
  kind: FlowKind;
  amountInBase: number;
  liquidBalance: number;
  netWorth: number;
}

export interface FxImpactSummary {
  immediateFxEffect: number;
  endFxEffect: number;
  sensitivityPer10PctFx: number;
  foreignLiquidSharePct: number;
  cumulativeCashFlow: number;
  cumulativeInterest: number;
}

export interface SimulationResult {
  scenarioId: string;
  horizon: HorizonKey;
  currentLiquid: number;
  currentNetWorth: number;
  currentDebt: number;
  endLiquid: number;
  endNetWorth: number;
  minPoint: {
    dayIndex: number;
    date: string;
    liquidBalance: number;
  };
  cashGapDate: string | null;
  bufferBreachDate: string | null;
  safeToSpend: number;
  tacticalWindowDays: number;
  monthlyEssentialBurn: number;
  runwayMonths: number | null;
  currencyExposure: CurrencyExposure[];
  eventPostBalances: Record<string, number>;
  goalProgress: GoalProgress[];
  eventMarkers: ChartEventMarker[];
  fxImpact: FxImpactSummary;
  chartSeries: ChartPoint[];
  ledgerEntries: LedgerEntry[];
  dailyMap?: Record<string, { liquidBalance: number; netWorth: number }>;
}

export interface CompareChartPoint {
  dayIndex: number;
  date: string;
  label: string;
  activeLiquid: number;
  compareLiquid: number;
  activeNetWorth: number;
  compareNetWorth: number;
  events: DayEventItem[];
}

export interface ScenarioComparison {
  endLiquidDelta: number;
  endNetWorthDelta: number;
  minLiquidDelta: number;
  safeToSpendDelta: number;
  chartSeries: CompareChartPoint[];
}
