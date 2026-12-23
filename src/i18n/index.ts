import { useFinanceStore } from '../store/useFinanceStore';
import { Locale } from '../types/finance';

const RU = {
  // Header
  appSubtitle: 'Симулятор cash-flow и веток «Что если»',
  localBadge: '100% локально',
  dataMenu: 'Данные',
  exportJson: 'Экспорт в JSON',
  exportEncrypted: 'Зашифрованный бэкап (пароль)',
  importBackup: 'Импорт (JSON / .cbenc.json)',
  loadDemo: 'Загрузить демо-данные',
  resetEmpty: 'Начать с чистого листа',
  resetConfirm: 'Очистить все счета, потоки и события?',
  installPwa: 'Установить PWA',
  branchLabel: 'Ветка:',
  newBranchBtn: 'Ветка',
  branchPlaceholder: 'Название ветки...',
  createBtn: 'Создать',
  cancelBtn: 'Отмена',
  compareWith: 'Сравнить с:',
  noCompare: 'Без сравнения',
  importSuccess: 'Данные успешно импортированы',
  encryptedImportSuccess: 'Зашифрованный бэкап расшифрован и импортирован',

  // KPIs
  kpiLiquidNow: 'Ликвидность сейчас',
  kpiNetWorth: 'Чистый капитал:',
  kpiSafeToSpend: 'Safe-to-Spend',
  kpiMinPoint: 'Точка минимума',
  kpiNoGaps: 'Без кассовых разрывов',
  kpiGapFrom: 'Кассовый разрыв с',
  kpiBelowBufferFrom: 'Ниже буфера с',
  kpiRunway: 'Подушка (Runway)',
  kpiEssentialBurn: 'Обязательные траты:',
  kpiPerMonth: '/мес',
  kpiHorizonEnd: 'К концу горизонта:',
  kpiMonthsShort: 'мес',

  // Chart
  h3m: '3 мес',
  h1y: '1 год',
  h2y: '2 года',
  h5y: '5 лет',
  h10y: '10 лет',
  markersBtn: 'Маркеры',
  historyBtn: 'История',
  metricLiquid: 'Ликвидность',
  metricNetWorth: 'Чистый капитал',
  deltaEnd: 'Финал:',
  deltaMin: 'Минимум:',
  deltaSafe: 'Safe-to-Spend:',
  fxCashFlow: 'Cash-flow за горизонт',
  fxYield: 'Доходность / %',
  fxEffect: 'FX-эффект',
  fxSensitivity: 'Чувствительность FX (±10%)',
  todayLabel: 'Сегодня',

  // WhatIfPanel
  whatIfTitle: 'Что если? — живые ползунки для ветки',
  loanBuilderBtn: 'Кредит / Ипотека',
  resetSliders: 'Сбросить',
  saveAsBranch: 'Сохранить как ветку',
  saveBtn: 'Сохранить',
  sliderFx: 'Курс иностранных валют',
  sliderIncome: 'Изменение доходов',
  sliderExpense: 'Изменение расходов',
  sliderPause: 'Пауза дохода (саббатикал)',
  sliderInflation: 'Доп. инфляция расходов',
  sliderPurchase: 'Тестовая покупка через',
  daysShort: 'дн.',
  amountPlaceholder: 'Сумма',

  // Tabs
  tabAccounts: 'Счета',
  tabFlows: 'Регулярные потоки',
  tabEvents: 'Цели и события',
  tabLedger: 'Лента прогноза',
  tabSnapshots: 'План vs Факт',
  tabImport: 'Импорт выписки',
  tabSettings: 'Валюты и ветки',

  // BackupModal
  backupExportTitle: 'Зашифрованный бэкап (AES-256-GCM)',
  backupImportTitle: 'Расшифровка бэкапа',
  backupExportHint:
    'Файл шифруется локально в браузере (PBKDF2 + AES-GCM). Без пароля данные восстановить невозможно.',
  backupImportHint: 'Введите пароль для расшифровки файла бэкапа.',
  passwordLabel: 'Пароль',
  confirmPasswordLabel: 'Подтвердите пароль',
  passwordMismatch: 'Пароли не совпадают',
  passwordTooShort: 'Минимум 4 символа',
  downloadEncryptedBtn: 'Скачать .cbenc.json',
  decryptImportBtn: 'Расшифровать и импортировать',

  // Loading
  loadingDb: 'Загружаем локальную базу CashBranch...',
  helpBtn: 'Справка',
  wizardBtn: 'Настройка',
} as const;

export type TranslationKey = keyof typeof RU;

const EN: Record<TranslationKey, string> = {
  // Header
  appSubtitle: 'Cash-flow & What-If branch simulator',
  localBadge: '100% local',
  dataMenu: 'Data',
  exportJson: 'Export JSON',
  exportEncrypted: 'Encrypted backup (password)',
  importBackup: 'Import (JSON / .cbenc.json)',
  loadDemo: 'Load demo data',
  resetEmpty: 'Start from scratch',
  resetConfirm: 'Clear all accounts, flows, and events?',
  installPwa: 'Install PWA',
  branchLabel: 'Branch:',
  newBranchBtn: 'Branch',
  branchPlaceholder: 'Branch name...',
  createBtn: 'Create',
  cancelBtn: 'Cancel',
  compareWith: 'Compare with:',
  noCompare: 'No comparison',
  importSuccess: 'Data imported successfully',
  encryptedImportSuccess: 'Encrypted backup decrypted and imported',

  // KPIs
  kpiLiquidNow: 'Liquid cash now',
  kpiNetWorth: 'Net worth:',
  kpiSafeToSpend: 'Safe-to-Spend',
  kpiMinPoint: 'Lowest point',
  kpiNoGaps: 'No cash gaps',
  kpiGapFrom: 'Cash gap from',
  kpiBelowBufferFrom: 'Below buffer from',
  kpiRunway: 'Runway',
  kpiEssentialBurn: 'Essential burn:',
  kpiPerMonth: '/mo',
  kpiHorizonEnd: 'End of horizon:',
  kpiMonthsShort: 'mo',

  // Chart
  h3m: '3m',
  h1y: '1y',
  h2y: '2y',
  h5y: '5y',
  h10y: '10y',
  markersBtn: 'Markers',
  historyBtn: 'History',
  metricLiquid: 'Liquidity',
  metricNetWorth: 'Net worth',
  deltaEnd: 'End:',
  deltaMin: 'Min:',
  deltaSafe: 'Safe-to-Spend:',
  fxCashFlow: 'Horizon cash-flow',
  fxYield: 'Yield / interest',
  fxEffect: 'FX impact',
  fxSensitivity: 'FX sensitivity (±10%)',
  todayLabel: 'Today',

  // WhatIfPanel
  whatIfTitle: 'What-If? — live sliders for branch',
  loanBuilderBtn: 'Loan / Mortgage',
  resetSliders: 'Reset',
  saveAsBranch: 'Save as branch',
  saveBtn: 'Save',
  sliderFx: 'Foreign currency shock',
  sliderIncome: 'Income change',
  sliderExpense: 'Expense change',
  sliderPause: 'Income pause (sabbatical)',
  sliderInflation: 'Extra expense inflation',
  sliderPurchase: 'Test purchase in',
  daysShort: 'd',
  amountPlaceholder: 'Amount',

  // Tabs
  tabAccounts: 'Accounts',
  tabFlows: 'Recurring flows',
  tabEvents: 'Goals & events',
  tabLedger: 'Forecast ledger',
  tabSnapshots: 'Plan vs Actual',
  tabImport: 'Import statement',
  tabSettings: 'Currencies & branches',

  // BackupModal
  backupExportTitle: 'Encrypted backup (AES-256-GCM)',
  backupImportTitle: 'Decrypt backup',
  backupExportHint:
    'Encrypted locally in your browser (PBKDF2 + AES-GCM). Without the password, data cannot be recovered.',
  backupImportHint: 'Enter the password to decrypt the backup file.',
  passwordLabel: 'Password',
  confirmPasswordLabel: 'Confirm password',
  passwordMismatch: 'Passwords do not match',
  passwordTooShort: 'Minimum 4 characters',
  downloadEncryptedBtn: 'Download .cbenc.json',
  decryptImportBtn: 'Decrypt & import',

  // Loading
  loadingDb: 'Loading local CashBranch database...',
  helpBtn: 'Help',
  wizardBtn: 'Quick setup',
};

const TRANSLATIONS: Record<Locale, Record<TranslationKey, string>> = {
  ru: RU,
  en: EN,
};

export function useI18n() {
  const locale = useFinanceStore((s) => s.data.locale ?? 'ru');
  const dict = TRANSLATIONS[locale] ?? TRANSLATIONS.ru;
  const t = (key: TranslationKey): string => dict[key] ?? RU[key];
  return { locale, t };
}
