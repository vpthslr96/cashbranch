import { CurrencyCode, Locale } from '../types/finance';
import { parseIsoDate } from '../engine/dateUtils';

const RU_MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

const EN_MONTHS_FULL = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const RU_MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'май',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

const CURRENCY_SYMBOLS: Record<string, string> = {
  BYN: 'Br',
  USD: '$',
  EUR: '€',
  RUB: '₽',
  USDT: 'USDT',
};

export function currencySymbol(currency: CurrencyCode): string {
  return CURRENCY_SYMBOLS[currency] ?? currency;
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  options?: { signed?: boolean; decimals?: number; locale?: Locale },
): string {
  const decimals = options?.decimals ?? 0;
  const loc = options?.locale === 'en' ? 'en-US' : 'ru-RU';
  const absVal = Math.abs(amount);
  const formatted = new Intl.NumberFormat(loc, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(absVal);

  const sign = amount < 0 ? '−' : options?.signed && amount > 0 ? '+' : '';
  const sym = currencySymbol(currency);
  return `${sign}${formatted} ${sym}`;
}

export function formatCompactAxis(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  }
  return `${sign}${Math.round(abs)}`;
}

export function formatFullDate(iso: string, locale: Locale = 'ru'): string {
  const { year, month, day } = parseIsoDate(iso);
  if (locale === 'en') {
    return `${EN_MONTHS_FULL[month - 1] ?? ''} ${day}, ${year}`;
  }
  return `${day} ${RU_MONTHS_GENITIVE[month - 1] ?? ''} ${year}`;
}

export function formatFullRuDate(iso: string): string {
  return formatFullDate(iso, 'ru');
}

export function formatShortDate(
  iso: string,
  locale: Locale = 'ru',
  includeYear: boolean = false,
): string {
  const { year, month, day } = parseIsoDate(iso);
  const m = (locale === 'en' ? EN_MONTHS_FULL : RU_MONTHS_SHORT)[month - 1] ?? '';
  return includeYear ? `${day} ${m} ${String(year).slice(-2)}` : `${day} ${m}`;
}
