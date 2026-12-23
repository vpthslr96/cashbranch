import {
  CurrencyCode,
  MerchantRule,
  SpendCategory,
  SpendTier,
} from '../types/finance';
import { convertToBase } from './currency';
import { isInternalTransfer, normalizeMerchant } from './statementAnalyzer';
import { RawTransaction } from './statementParser';

export interface SpendCategoryMeta {
  id: SpendCategory;
  label: string;
  defaultTier: SpendTier;
  barColor: string;
}

export const SPEND_TIER_LABELS: Record<SpendTier, string> = {
  fixed: 'Обязательная база',
  essential_flex: 'Нужное (гибкое)',
  cuttable: 'Утечки (можно урезать)',
  uncategorized: 'Неразобранное',
};

export const SPEND_CATEGORIES: SpendCategoryMeta[] = [
  { id: 'housing', label: 'Жильё и ЖКУ', defaultTier: 'fixed', barColor: 'bg-slate-500' },
  { id: 'debt', label: 'Кредиты и рассрочки', defaultTier: 'fixed', barColor: 'bg-rose-500' },
  { id: 'telecom', label: 'Связь и интернет', defaultTier: 'fixed', barColor: 'bg-indigo-500' },
  {
    id: 'groceries',
    label: 'Продукты и супермаркеты',
    defaultTier: 'essential_flex',
    barColor: 'bg-emerald-500',
  },
  {
    id: 'health',
    label: 'Аптеки и здоровье',
    defaultTier: 'essential_flex',
    barColor: 'bg-teal-500',
  },
  {
    id: 'transport',
    label: 'Транспорт и топливо',
    defaultTier: 'essential_flex',
    barColor: 'bg-sky-500',
  },
  {
    id: 'personal_home',
    label: 'Дом, уход и питомцы',
    defaultTier: 'essential_flex',
    barColor: 'bg-cyan-500',
  },
  {
    id: 'dining',
    label: 'Кафе, кофе и доставка еды',
    defaultTier: 'cuttable',
    barColor: 'bg-amber-500',
  },
  { id: 'taxi', label: 'Такси', defaultTier: 'cuttable', barColor: 'bg-yellow-500' },
  {
    id: 'marketplaces',
    label: 'Маркетплейсы (WB / Ozon)',
    defaultTier: 'cuttable',
    barColor: 'bg-purple-500',
  },
  {
    id: 'subscriptions',
    label: 'Подписки и сервисы',
    defaultTier: 'cuttable',
    barColor: 'bg-pink-500',
  },
  {
    id: 'entertainment',
    label: 'Развлечения и досуг',
    defaultTier: 'cuttable',
    barColor: 'bg-orange-500',
  },
  {
    id: 'cash_transfers',
    label: 'Наличные и переводы',
    defaultTier: 'cuttable',
    barColor: 'bg-rose-400',
  },
  {
    id: 'uncategorized',
    label: 'Неразобранное',
    defaultTier: 'uncategorized',
    barColor: 'bg-slate-400',
  },
];

export const SPEND_CATEGORY_MAP: Record<SpendCategory, SpendCategoryMeta> = SPEND_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SpendCategory, SpendCategoryMeta>,
);

export function getDefaultTierForCategory(category: SpendCategory): SpendTier {
  return SPEND_CATEGORY_MAP[category]?.defaultTier ?? 'uncategorized';
}

const MCC_CATEGORY_MAP: Record<string, SpendCategory> = {
  '5411': 'groceries',
  '5422': 'groceries',
  '5441': 'groceries',
  '5451': 'groceries',
  '5462': 'groceries',
  '5499': 'groceries',
  '5812': 'dining',
  '5813': 'dining',
  '5814': 'dining',
  '4121': 'taxi',
  '5912': 'health',
  '8011': 'health',
  '8021': 'health',
  '8099': 'health',
  '4814': 'telecom',
  '4816': 'telecom',
  '4900': 'housing',
  '6513': 'housing',
  '4111': 'transport',
  '4131': 'transport',
  '5541': 'transport',
  '5542': 'transport',
  '7523': 'transport',
  '5262': 'marketplaces',
  '5311': 'marketplaces',
  '5964': 'marketplaces',
  '5969': 'marketplaces',
  '5815': 'subscriptions',
  '5816': 'subscriptions',
  '5817': 'subscriptions',
  '5818': 'subscriptions',
  '7832': 'entertainment',
  '7922': 'entertainment',
  '7991': 'entertainment',
  '7997': 'entertainment',
  '6012': 'debt',
  '6051': 'debt',
};

const BUILTIN_PATTERNS: { category: SpendCategory; re: RegExp }[] = [
  {
    category: 'housing',
    re: /(аренд|rent|жкх|коммунал|ерсц|водоканал|мингаз|энергосбыт|квартплат|электроэнерг)/i,
  },
  {
    category: 'debt',
    re: /(кредит|рассроч|халва|черепаха|ипотек|овердрафт|loan|долг|погашени[яе]\s+кредита)/i,
  },
  {
    category: 'telecom',
    re: /(^|\s)(a1|а1|мтс|mts|life)(\s|$)|(белтелеком|byfly|интернет|связь|\bmts\b)/i,
  },
  {
    category: 'taxi',
    re: /(такси|taxi|yandex\.?go|яндекс\.?go|яндекс такси|uber|bolt|\b135\b|\b7788\b)/i,
  },
  {
    category: 'marketplaces',
    re: /(wildberries|\bwb\b|ozon|21vek|emall|aliexpress|lamoda|kufar|onliner|озон|вайлдберриз)/i,
  },
  {
    category: 'subscriptions',
    re: /(netflix|spotify|youtube|яндекс плюс|кинопоиск|apple\.com|icloud|google\s+one|google|chatgpt|openai|cursor|claude|telegram|подписк|subscription|ivi|okko)/i,
  },
  {
    category: 'cash_transfers',
    re: /(получение денег в банкомате|recatmalf|банкомат|\batm\b|popolnenie\s+karti|popolnenie\s+scheta|p2p\s+transfer|перевод\s+ме\s*жду\s+счетами)/i,
  },
  {
    category: 'personal_home',
    re: /(materik|fix\s+price|zolotoe\s+yabloko|barbershop|topgun|garfield|neden|остров чистоты|kiosk)/i,
  },
  {
    category: 'dining',
    re: /(кофейн|coffee|кафе|cafe|ресторан|restoran|kfc|burger|mak\.by|макдональдс|додо|dodo\s+pizza|пицц|sushi|суши|яндекс еда|delivio|wolt|пекарн|булочн|шаурм|бар|паб|varka|paragraph|surf|stolovaya|siba-cafe|cofix|hotfix|kafe|gril-kebab|samsa|art\s+food|bar-kalyannaya|kalyannaya|myata|shishka|lounge|fast-fud|\bfork\b|sem\s+pyatnits|evanik\s+plyus|al'fagruppstolitsa|\btp\s*n\s*6\b)/i,
  },
  {
    category: 'groceries',
    re: /(евроопт|evroopt|euroopt|санта|santa|гиппо|gippo|корона|соседи|sosedi|green|грин|алми|almi|виталюр|грошык|хит|светофор|маяк|белмаркет|belmarket|доброном|копеечка|produkty|universam|sukhofrukty|mir\s+vody|krendelki|vaeltorg|chp\s+red|isfara|\bshop\b)/i,
  },
  {
    category: 'health',
    re: /(аптек|apteka|медцентр|лодэ|нордин|синэво|инвитро|стоматолог|поликлиник|врач|клиник)/i,
  },
  {
    category: 'transport',
    re: /(белнефтехим|а-100|а100|лукойл|газпромнефт|азс|топлив|бензин|метро|st\.?\s*metro|stantsiya\s+metro|metro|минсктранс|бжд|автомойк|шиномонтаж|\bсто\b|парковк)/i,
  },
  {
    category: 'entertainment',
    re: /(кино|cinema|silver screen|mooon|билет|ticket|afisha|24afisha|боулинг|фитнес|тренаж|спортзал|steam|playstation|xbox)/i,
  },
];

export interface ClassifiedExpense {
  category: SpendCategory;
  tier: SpendTier;
  source: 'rule' | 'mcc' | 'builtin' | 'uncategorized';
  matchedRuleId?: string;
  cleanMerchant: string;
}

export function classifyExpense(
  tx: RawTransaction,
  rules: MerchantRule[],
): ClassifiedExpense {
  const sourceText = tx.merchantRaw || tx.description;
  const cleanMerchant = normalizeMerchant(sourceText);
  const fullLow = `${sourceText} ${tx.description} ${cleanMerchant}`.toLowerCase();

  for (const rule of rules) {
    const pat = rule.pattern.trim().toLowerCase();
    if (!pat) continue;
    if (fullLow.includes(pat)) {
      return {
        category: rule.category,
        tier: rule.tier,
        source: 'rule',
        matchedRuleId: rule.id,
        cleanMerchant,
      };
    }
  }

  if (tx.mcc && MCC_CATEGORY_MAP[tx.mcc]) {
    const category = MCC_CATEGORY_MAP[tx.mcc];
    return {
      category,
      tier: getDefaultTierForCategory(category),
      source: 'mcc',
      cleanMerchant,
    };
  }

  for (const item of BUILTIN_PATTERNS) {
    if (item.re.test(fullLow)) {
      return {
        category: item.category,
        tier: getDefaultTierForCategory(item.category),
        source: 'builtin',
        cleanMerchant,
      };
    }
  }

  return {
    category: 'uncategorized',
    tier: 'uncategorized',
    source: 'uncategorized',
    cleanMerchant,
  };
}

export interface SpendAuditCategoryItem {
  category: SpendCategory;
  label: string;
  tier: SpendTier;
  barColor: string;
  total: number;
  count: number;
  sharePct: number;
}

export interface SpendAuditMerchantItem {
  cleanKey: string;
  name: string;
  category: SpendCategory;
  tier: SpendTier;
  total: number;
  count: number;
  sharePct: number;
}

export interface SpendAuditReport {
  availableMonths: string[];
  totalExpense: number;
  txCount: number;
  uncategorizedCount: number;
  categorizedPct: number;
  tierTotals: Record<SpendTier, number>;
  tierShares: Record<SpendTier, number>;
  categories: SpendAuditCategoryItem[];
  topMerchants: SpendAuditMerchantItem[];
  classifiedMap: Record<string, ClassifiedExpense>;
}

function toDisplayMerchant(raw: string): string {
  const norm = normalizeMerchant(raw);
  return norm
    .split(' ')
    .slice(0, 5)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function buildSpendAudit(
  transactions: RawTransaction[],
  rules: MerchantRule[],
  baseCurrency: CurrencyCode,
  fxRates: Record<string, number>,
  monthFilter: string | 'all' = 'all',
): SpendAuditReport {
  const monthSet = new Set<string>();
  const expenses: RawTransaction[] = [];

  for (const tx of transactions) {
    if (tx.amount >= 0) continue;
    if (isInternalTransfer(tx.description)) continue;
    monthSet.add(tx.date.slice(0, 7));
    expenses.push(tx);
  }

  const availableMonths = Array.from(monthSet).sort();
  const scopedExpenses =
    monthFilter === 'all'
      ? expenses
      : expenses.filter((tx) => tx.date.startsWith(monthFilter));

  const tierTotals: Record<SpendTier, number> = {
    fixed: 0,
    essential_flex: 0,
    cuttable: 0,
    uncategorized: 0,
  };
  const catMap = new Map<SpendCategory, { total: number; count: number }>();
  const merchMap = new Map<
    string,
    {
      cleanKey: string;
      name: string;
      category: SpendCategory;
      tier: SpendTier;
      total: number;
      count: number;
    }
  >();
  const classifiedMap: Record<string, ClassifiedExpense> = {};

  let totalExpense = 0;
  let uncategorizedCount = 0;

  for (const tx of scopedExpenses) {
    const classified = classifyExpense(tx, rules);
    classifiedMap[tx.id] = classified;

    const baseAmt = convertToBase(Math.abs(tx.amount), tx.currency, baseCurrency, fxRates);
    totalExpense += baseAmt;
    tierTotals[classified.tier] += baseAmt;

    if (classified.category === 'uncategorized') {
      uncategorizedCount += 1;
    }

    const prevCat = catMap.get(classified.category) ?? { total: 0, count: 0 };
    catMap.set(classified.category, {
      total: prevCat.total + baseAmt,
      count: prevCat.count + 1,
    });

    const mKey = classified.cleanMerchant;
    const prevMerch = merchMap.get(mKey);
    if (prevMerch) {
      prevMerch.total += baseAmt;
      prevMerch.count += 1;
    } else {
      merchMap.set(mKey, {
        cleanKey: mKey,
        name: toDisplayMerchant(tx.merchantRaw || tx.description),
        category: classified.category,
        tier: classified.tier,
        total: baseAmt,
        count: 1,
      });
    }
  }

  const tierShares: Record<SpendTier, number> = {
    fixed: totalExpense > 0 ? Math.round((tierTotals.fixed / totalExpense) * 100) : 0,
    essential_flex:
      totalExpense > 0 ? Math.round((tierTotals.essential_flex / totalExpense) * 100) : 0,
    cuttable: totalExpense > 0 ? Math.round((tierTotals.cuttable / totalExpense) * 100) : 0,
    uncategorized:
      totalExpense > 0 ? Math.round((tierTotals.uncategorized / totalExpense) * 100) : 0,
  };

  const categories: SpendAuditCategoryItem[] = Array.from(catMap.entries())
    .map(([category, val]) => {
      const meta = SPEND_CATEGORY_MAP[category];
      return {
        category,
        label: meta.label,
        tier: meta.defaultTier,
        barColor: meta.barColor,
        total: Math.round(val.total),
        count: val.count,
        sharePct: totalExpense > 0 ? Math.round((val.total / totalExpense) * 100) : 0,
      };
    })
    .sort((a, b) => b.total - a.total);

  const topMerchants: SpendAuditMerchantItem[] = Array.from(merchMap.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 10)
    .map((m) => ({
      ...m,
      total: Math.round(m.total),
      sharePct: totalExpense > 0 ? Math.round((m.total / totalExpense) * 100) : 0,
    }));

  const txCount = scopedExpenses.length;
  const categorizedPct =
    txCount > 0 ? Math.round(((txCount - uncategorizedCount) / txCount) * 100) : 100;

  return {
    availableMonths,
    totalExpense: Math.round(totalExpense),
    txCount,
    uncategorizedCount,
    categorizedPct,
    tierTotals: {
      fixed: Math.round(tierTotals.fixed),
      essential_flex: Math.round(tierTotals.essential_flex),
      cuttable: Math.round(tierTotals.cuttable),
      uncategorized: Math.round(tierTotals.uncategorized),
    },
    tierShares,
    categories,
    topMerchants,
    classifiedMap,
  };
}
