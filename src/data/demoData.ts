import { CurrencyCode, FinanceData, ScenarioOverrides, SimpleConfig } from '../types/finance';
import { addDays, addMonths, getTodayIso } from '../engine/dateUtils';

export const DEFAULT_CURRENCIES: CurrencyCode[] = ['BYN', 'USD', 'EUR', 'RUB', 'USDT'];

export const DEFAULT_FX_BYN: Record<string, number> = {
  BYN: 1,
  USD: 3.25,
  EUR: 3.52,
  RUB: 0.034,
  USDT: 3.25,
};

export function createDefaultOverrides(): ScenarioOverrides {
  return {
    disabledFlowIds: [],
    disabledEventIds: [],
    flowAmountOverrides: {},
    extraFlows: [],
    extraEvents: [],
    fxShockPct: 0,
    incomeDeltaPct: 0,
    expenseDeltaPct: 0,
    inflationPct: 0,
    savingsYieldPct: 0,
    incomePauseMonths: 0,
    extraPurchaseAmount: 0,
    extraPurchaseInDays: 30,
  };
}

export function createDemoSimpleConfig(): SimpleConfig {
  return {
    currentCash: 2500,
    foreignStashUsd: 1000,
    monthlyIncome: 3800,
    monthlyExpense: 2600,
    safetyBuffer: 3000,
    horizonMonths: 12,
    purchaseName: 'Отпуск / Ноутбук',
    purchaseAmount: 4000,
    purchaseInMonths: 4,
    goalName: 'Крупная цель',
    goalAmount: 15000,
  };
}

export function createEmptySimpleConfig(): SimpleConfig {
  return {
    currentCash: 0,
    foreignStashUsd: 0,
    monthlyIncome: 0,
    monthlyExpense: 0,
    safetyBuffer: 0,
    horizonMonths: 12,
    purchaseName: '',
    purchaseAmount: 0,
    purchaseInMonths: 3,
    goalName: '',
    goalAmount: 0,
  };
}

export function createDemoData(todayIso: string = getTodayIso()): FinanceData {
  const debtEndDate = addMonths(todayIso, 4);

  return {
    version: 1,
    locale: 'ru',
    uiMode: 'simple',
    simpleConfig: createDemoSimpleConfig(),
    baseCurrency: 'BYN',
    fxRates: { ...DEFAULT_FX_BYN },
    fxUpdatedAt: todayIso,
    safetyBuffer: 3500,
    accounts: [
      {
        id: 'acc-main',
        name: 'Основная карта',
        type: 'checking',
        currency: 'BYN',
        balance: 3800,
        annualRatePct: 0,
        isLiquid: true,
        updatedAt: todayIso,
      },
      {
        id: 'acc-usd',
        name: 'Подушка USD',
        type: 'savings',
        currency: 'USD',
        balance: 4500,
        annualRatePct: 3,
        isLiquid: true,
        updatedAt: todayIso,
      },
      {
        id: 'acc-eur',
        name: 'Вклад EUR',
        type: 'savings',
        currency: 'EUR',
        balance: 1200,
        annualRatePct: 2,
        isLiquid: true,
        updatedAt: todayIso,
      },
      {
        id: 'acc-inv',
        name: 'Инвестиции',
        type: 'investment',
        currency: 'USDT',
        balance: 2000,
        annualRatePct: 8,
        isLiquid: false,
        updatedAt: todayIso,
      },
      {
        id: 'acc-credit',
        name: 'Рассрочка',
        type: 'credit',
        currency: 'BYN',
        balance: 950,
        annualRatePct: 0,
        isLiquid: false,
        updatedAt: todayIso,
      },
    ],
    recurringFlows: [
      {
        id: 'flow-advance',
        name: 'Аванс',
        kind: 'income',
        category: 'salary',
        amount: 2200,
        currency: 'BYN',
        frequency: 'monthly',
        dayOfMonth: 10,
        startDate: todayIso,
        annualGrowthPct: 5,
        essential: true,
        enabled: true,
      },
      {
        id: 'flow-salary',
        name: 'Зарплата',
        kind: 'income',
        category: 'salary',
        amount: 4600,
        currency: 'BYN',
        frequency: 'monthly',
        dayOfMonth: 25,
        startDate: todayIso,
        annualGrowthPct: 5,
        essential: true,
        enabled: true,
      },
      {
        id: 'flow-rent',
        name: 'Аренда жилья',
        kind: 'expense',
        category: 'housing',
        amount: 450,
        currency: 'USD',
        frequency: 'monthly',
        dayOfMonth: 5,
        startDate: todayIso,
        annualGrowthPct: 0,
        essential: true,
        enabled: true,
      },
      {
        id: 'flow-utils',
        name: 'Коммуналка и связь',
        kind: 'expense',
        category: 'housing',
        amount: 220,
        currency: 'BYN',
        frequency: 'monthly',
        dayOfMonth: 18,
        startDate: todayIso,
        annualGrowthPct: 6,
        essential: true,
        enabled: true,
      },
      {
        id: 'flow-living',
        name: 'Еда и повседневные траты',
        kind: 'expense',
        category: 'living',
        amount: 450,
        currency: 'BYN',
        frequency: 'weekly',
        dayOfWeek: 1,
        startDate: todayIso,
        annualGrowthPct: 5,
        essential: true,
        enabled: true,
      },
      {
        id: 'flow-subs',
        name: 'Подписки и сервисы',
        kind: 'expense',
        category: 'subscription',
        amount: 110,
        currency: 'BYN',
        frequency: 'monthly',
        dayOfMonth: 12,
        startDate: todayIso,
        annualGrowthPct: 0,
        essential: false,
        enabled: true,
      },
      {
        id: 'flow-debt',
        name: 'Платёж по рассрочке',
        kind: 'expense',
        category: 'debt',
        amount: 250,
        currency: 'BYN',
        frequency: 'monthly',
        dayOfMonth: 20,
        startDate: todayIso,
        endDate: debtEndDate,
        annualGrowthPct: 0,
        essential: true,
        enabled: true,
      },
    ],
    oneTimeEvents: [
      {
        id: 'evt-car',
        name: 'ТО и страховка авто',
        kind: 'expense',
        amount: 900,
        currency: 'BYN',
        date: addDays(todayIso, 45),
        enabled: true,
        note: 'Ежегодное обслуживание',
      },
      {
        id: 'evt-vacation',
        name: 'Отпуск',
        kind: 'expense',
        amount: 1500,
        currency: 'EUR',
        date: addDays(todayIso, 120),
        enabled: true,
        note: 'Билеты и проживание',
      },
      {
        id: 'evt-bonus',
        name: 'Годовая премия',
        kind: 'income',
        amount: 3200,
        currency: 'BYN',
        date: addDays(todayIso, 180),
        enabled: true,
        note: 'Ожидаемый бонус',
      },
    ],
    goals: [
      {
        id: 'goal-1',
        name: 'Первый взнос / Крупная цель',
        targetAmount: 45000,
        currency: 'BYN',
        targetDate: addMonths(todayIso, 14),
        color: '#8b5cf6',
        enabled: true,
      },
    ],
    snapshots: [
      {
        id: 'snap-demo-1',
        date: addDays(todayIso, -60),
        baseCurrency: 'BYN',
        liquidBalance: 17900,
        netWorth: 22800,
        debtBalance: 1450,
        note: 'Старт наблюдений',
        accounts: [],
      },
      {
        id: 'snap-demo-2',
        date: addDays(todayIso, -30),
        baseCurrency: 'BYN',
        liquidBalance: 20400,
        netWorth: 25600,
        debtBalance: 1200,
        note: 'Конец прошлого месяца',
        accounts: [],
      },
      {
        id: 'snap-demo-3',
        date: todayIso,
        baseCurrency: 'BYN',
        liquidBalance: 22649,
        netWorth: 28199,
        debtBalance: 950,
        note: 'Текущий срез',
        accounts: [],
      },
    ],
    scenarios: [
      {
        id: 'sc-base',
        name: 'Базовый план',
        color: '#10b981',
        description: 'Текущие доходы, расходы и запланированные события',
        isBase: true,
        overrides: createDefaultOverrides(),
      },
      {
        id: 'sc-stress',
        name: 'Стресс: USD +20% и пауза 2 мес',
        color: '#f59e0b',
        description: 'Проверка устойчивости при скачке валют и 2 месяцах без дохода',
        isBase: false,
        overrides: {
          ...createDefaultOverrides(),
          fxShockPct: 20,
          incomePauseMonths: 2,
        },
      },
    ],
    activeScenarioId: 'sc-base',
    compareScenarioId: 'sc-stress',
    horizon: '1y',
    theme: 'dark',
  };
}

export function createEmptyData(baseCurrency: CurrencyCode = 'BYN'): FinanceData {
  const todayIso = getTodayIso();
  const baseRates: Record<string, number> = { ...DEFAULT_FX_BYN };
  if (baseCurrency !== 'BYN' && baseRates[baseCurrency]) {
    const divisor = baseRates[baseCurrency];
    for (const k of Object.keys(baseRates)) {
      baseRates[k] = Number((baseRates[k] / divisor).toFixed(6));
    }
    baseRates[baseCurrency] = 1;
  }

  return {
    version: 1,
    locale: 'ru',
    uiMode: 'simple',
    simpleConfig: createEmptySimpleConfig(),
    baseCurrency,
    fxRates: baseRates,
    fxUpdatedAt: todayIso,
    safetyBuffer: 0,
    accounts: [],
    recurringFlows: [],
    oneTimeEvents: [],
    goals: [],
    snapshots: [],
    scenarios: [
      {
        id: 'sc-base',
        name: 'Базовый план',
        color: '#10b981',
        description: 'Основная финансовая ветка',
        isBase: true,
        overrides: createDefaultOverrides(),
      },
    ],
    activeScenarioId: 'sc-base',
    compareScenarioId: null,
    horizon: '1y',
    theme: 'dark',
  };
}
