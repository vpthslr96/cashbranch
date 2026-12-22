import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Compass, FileSpreadsheet, Search, ShieldCheck, X } from 'lucide-react';
import { useI18n } from '../i18n';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

type HelpTab = 'quickstart' | 'glossary' | 'import_guide';

interface GlossaryItem {
  term: string;
  plain: string;
  example: string;
}

const QUICKSTART_RU = [
  {
    step: '1',
    title: 'Начните с чистого листа или изучите демо',
    desc: 'Сейчас загружен готовый пример, чтобы можно было покрутить ползунки. Когда будете готовы ввести свои цифры, нажмите «Данные → Начать с чистого листа».',
  },
  {
    step: '2',
    title: 'Заведите остатки по счетам или загрузите выписку',
    desc: 'Во вкладке «Счета» укажите текущие суммы на картах, наличных, вкладах и долгах. Либо сразу перейдите в «Импорт выписки» и загрузите CSV/PDF из банка.',
  },
  {
    step: '3',
    title: 'Настройте «скелет» регулярных потоков',
    desc: 'Вместо учёта каждого кофе задайте зарплату, обязательные счета (аренда, ЖКУ, кредиты) и 1 общий недельный буфер на повседневную жизнь.',
  },
  {
    step: '4',
    title: 'Добавьте крупные события и финансовые цели',
    desc: 'Во вкладке «Цели и события» внесите отпуск, страховку, налоги или премию, а также поставьте цель (например, резерв 30 000 Br) — на графике появится дата её достижения.',
  },
  {
    step: '5',
    title: 'Проверяйте решения в ветках «Что если?»',
    desc: 'Создайте ветку сценария (или откройте «Кредит / Ипотека»), покрутите ползунки курса валют, паузы дохода или инфляции и сравните с «Базовым планом» на одном графике.',
  },
  {
    step: '6',
    title: 'Фиксируйте снимки раз в 2–4 недели',
    desc: 'Кликните по сумме счёта для быстрой калибровки за 5 секунд и нажмите «Зафиксировать снимок» во вкладке «План vs Факт» — увидите, идёте ли выше или ниже прогноза.',
  },
];

const QUICKSTART_EN = [
  {
    step: '1',
    title: 'Explore the demo or start fresh',
    desc: 'A realistic sample plan is loaded so you can test sliders immediately. When ready for your own numbers, click "Data → Start from scratch".',
  },
  {
    step: '2',
    title: 'Add account balances or import a bank statement',
    desc: 'Enter your current card, cash, savings, and debt balances in "Accounts" — or upload a CSV/PDF statement in "Import statement".',
  },
  {
    step: '3',
    title: 'Set up your recurring cash-flow skeleton',
    desc: 'Skip tracking every coffee: just add salary, fixed bills (rent, utilities, loans), and one weekly living-expense buffer.',
  },
  {
    step: '4',
    title: 'Add major events and financial goals',
    desc: 'Add upcoming vacations, taxes, bonuses, and target savings goals in "Goals & events" to see exact target-hit dates on the chart.',
  },
  {
    step: '5',
    title: 'Stress-test decisions with What-If branches',
    desc: 'Clone a branch or use "Loan / Mortgage", adjust FX shock or income pause sliders, and compare trajectories against your baseline.',
  },
  {
    step: '6',
    title: 'Capture snapshots every 2–4 weeks',
    desc: 'Click any account balance for 5-second calibration and save a snapshot in "Plan vs Actual" to track real progress against your forecast.',
  },
];

const GLOSSARY_RU: GlossaryItem[] = [
  {
    term: 'Cash-flow (Денежный поток)',
    plain: 'Разница между всеми поступлениями и расходами за период. Показывает не «сколько у вас есть сейчас», а куда движется остаток денег день за днём.',
    example: 'Пример: если на карте 5 000 Br, но 5-го числа спишут 1 500 Br за аренду, ваш cash-flow покажет реальную просадку заранее.',
  },
  {
    term: 'Ликвидность (Ликвидные средства)',
    plain: 'Деньги, которые можно быстро и без потерь потратить сегодня: карты, наличные, накопительные счета.',
    example: 'Инвестиции или недвижимость входят в Чистый капитал, но не в Ликвидность, если их нельзя мгновенно вывести.',
  },
  {
    term: 'Чистый капитал (Net Worth)',
    plain: 'Всё ваше имущество и накопления (ликвидные + долгосрочные инвестиции) минус все долги и кредиты.',
    example: 'Формула: Ликвидность + Инвестиции − Долги. Погашение кредита уменьшает ликвидность, но не снижает чистый капитал.',
  },
  {
    term: 'Safe-to-Spend (Безопасно потратить)',
    plain: 'Сколько можно смело потратить прямо сегодня, чтобы ни в один день ближайшего года не пробить минимальную подушку безопасности.',
    example: 'Если на счёте 10 000 Br, подушка 3 500 Br, а через неделю крупная оплата 4 000 Br — Safe-to-Spend покажет 2 500 Br, а не 10 000 Br.',
  },
  {
    term: 'Кассовый разрыв и Точка минимума',
    plain: 'Точка минимума — самая низкая сумма на счёте за выбранный период. Кассовый разрыв — ситуация, когда баланс уходит ниже нуля.',
    example: 'Даже при хорошей зарплате разрыв может случиться 18-го числа, если все крупные списания идут до получки.',
  },
  {
    term: 'Подушка безопасности (Буфер) и Runway',
    plain: 'Буфер — неприкосновенный запас денег. Runway («запас хода») — сколько месяцев вы спокойно проживёте, если доход завтра станет равен 0.',
    example: 'При ликвидности 18 000 Br и обязательных тратах 3 000 Br/мес ваш Runway равен 6.0 месяцев.',
  },
  {
    term: 'Ветка сценария (Compare Mode)',
    plain: 'Копия вашего финансового плана для безопасных экспериментов (как ветка в Git), не портящая основной расчёт.',
    example: 'Создайте ветку «Покупка авто» или «Смена работы», включите «Сравнить с: Базовый план» и сразу увидите разницу в деньгах.',
  },
  {
    term: 'FX-эффект и чувствительность (±10%)',
    plain: 'FX (Foreign Exchange) — влияние колебаний курса валют на ваш капитал и валютные расходы.',
    example: 'Если 60% подушки хранится в USD/EUR, рост курса на +10% автоматически увеличит ваш капитал в базовой валюте.',
  },
  {
    term: 'Саббатикал / Пауза дохода',
    plain: 'Стресс-тест на случай перерыва в работе, творческого отпуска или задержки выплат на N месяцев, пока обязательные расходы продолжаются.',
    example: 'Ползунок «Пауза дохода: 3 мес» обнуляет все поступления на 90 дней и показывает, хватит ли подушки.',
  },
  {
    term: 'Аннуитетный vs Дифференцированный кредит',
    plain: 'Аннуитет — равный платёж каждый месяц на весь срок. Дифференцированный — первые платежи выше, но каждый месяц уменьшаются, а итоговая переплата чуть ниже.',
    example: 'В конструкторе кредита можно переключить оба типа и сразу увидеть разницу в переплате.',
  },
  {
    term: 'Досрочное погашение',
    plain: 'Дополнительная сумма сверх обязательного платежа, которая целиком идёт на уменьшение тела долга.',
    example: 'Даже +200 Br в месяц на длинной ипотеке способны сократить срок на несколько лет и сэкономить десятки тысяч на процентах.',
  },
  {
    term: 'План vs Факт и формат .cbenc.json',
    plain: 'Снимки сохраняют реальные остатки на конкретную дату для сверки с прогнозом. Файл .cbenc.json — ваш бэкап, зашифрованный паролем прямо в браузере (AES-256-GCM).',
    example: 'Зашифрованный файл можно спокойно хранить в Telegram «Избранное» или в облаке — без пароля его нельзя прочитать.',
  },
];

const GLOSSARY_EN: GlossaryItem[] = [
  {
    term: 'Cash-flow',
    plain: 'The net movement of money in and out of your accounts over time. Shows where your balance is heading day by day, not just a static snapshot.',
    example: 'Example: if you have $2,000 today but $1,500 rent hits on the 5th, cash-flow highlights that dip in advance.',
  },
  {
    term: 'Liquidity (Liquid cash)',
    plain: 'Money you can access immediately without selling long-term assets: checking accounts, cash, and flexible savings.',
    example: 'Investments count toward Net Worth, not Liquidity, if they cannot be spent instantly.',
  },
  {
    term: 'Net Worth',
    plain: 'Everything you own (liquid cash + investments) minus everything you owe (loans, credit cards, installments).',
    example: 'Formula: Liquidity + Investments − Debt. Paying down principal reduces cash but keeps Net Worth unchanged.',
  },
  {
    term: 'Safe-to-Spend',
    plain: 'The maximum you can spend today without ever dipping below your safety buffer on any upcoming day.',
    example: 'If you hold $5,000 with a $1,500 buffer and a $2,000 bill next week, Safe-to-Spend is $1,500.',
  },
  {
    term: 'Cash Gap & Lowest Point',
    plain: 'Lowest Point is your minimum projected cash balance over the horizon. A Cash Gap occurs when that balance drops below zero.',
    example: 'Even with high monthly income, a gap can happen mid-month if bills clear before payday.',
  },
  {
    term: 'Safety Buffer & Runway',
    plain: 'Buffer is your untouchable cash floor. Runway is how many months you can survive on liquid cash if income drops to zero.',
    example: 'With $12,000 liquid cash and $2,000/mo essential expenses, your Runway is 6.0 months.',
  },
  {
    term: 'Scenario Branch (Compare Mode)',
    plain: 'An isolated copy of your baseline plan (like a Git branch) for testing life decisions without altering your base numbers.',
    example: 'Create a "New Car" branch and compare it against "Baseline" to see the exact delta.',
  },
  {
    term: 'FX Impact & Sensitivity (±10%)',
    plain: 'How currency exchange rate swings affect your consolidated balances and foreign-currency expenses.',
    example: 'If 60% of your savings are in USD/EUR, a +10% FX move shifts your base-currency total accordingly.',
  },
  {
    term: 'Sabbatical / Income Pause',
    plain: 'A stress-test setting all income to zero for N months while fixed expenses keep running.',
    example: 'Set "Income pause: 3 mo" to check if your buffer survives a 90-day career break.',
  },
  {
    term: 'Annuity vs Differentiated Loan',
    plain: 'Annuity keeps monthly payments equal. Differentiated starts higher and shrinks every month with slightly lower total interest.',
    example: 'Toggle both in the Loan Builder to compare monthly load and total interest.',
  },
  {
    term: 'Early Repayment',
    plain: 'Extra monthly principal payments that directly shrink loan balance and cut future interest.',
    example: 'Adding even a modest extra monthly payment can shave years off a mortgage.',
  },
  {
    term: 'Plan vs Actual & .cbenc.json',
    plain: 'Snapshots record real balances over time to compare against your baseline forecast. .cbenc.json is a password-encrypted AES-256-GCM backup.',
    example: 'Encrypted backups can be safely stored in cloud drives or Saved Messages.',
  },
];

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose }) => {
  const { locale } = useI18n();
  const [tab, setTab] = useState<HelpTab>('quickstart');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const glossaryItems = locale === 'en' ? GLOSSARY_EN : GLOSSARY_RU;
  const quickstartItems = locale === 'en' ? QUICKSTART_EN : QUICKSTART_RU;

  const filteredGlossary = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return glossaryItems;
    return glossaryItems.filter(
      (item) =>
        item.term.toLowerCase().includes(q) ||
        item.plain.toLowerCase().includes(q) ||
        item.example.toLowerCase().includes(q),
    );
  }, [glossaryItems, query]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-emerald-500" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {locale === 'en' ? 'CashBranch Guide & Glossary' : 'Инструкция и словарь терминов CashBranch'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {locale === 'en'
                  ? 'Quickstart, plain-language finance terms, and bank statement import tips'
                  : 'Как пользоваться приложением, простые объяснения терминов и загрузка выписок'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-1 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={() => setTab('quickstart')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'quickstart'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Compass className="h-3.5 w-3.5 text-emerald-500" />
            {locale === 'en' ? 'How to use' : 'Как пользоваться'}
          </button>
          <button
            type="button"
            onClick={() => setTab('glossary')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'glossary'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 text-blue-500" />
            {locale === 'en' ? 'Glossary' : 'Словарь терминов'}
          </button>
          <button
            type="button"
            onClick={() => setTab('import_guide')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'import_guide'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-amber-500" />
            {locale === 'en' ? 'Bank statements & privacy' : 'Выписки из банка'}
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'quickstart' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {quickstartItems.map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      {item.step}
                    </span>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          )}

          {tab === 'glossary' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    locale === 'en'
                      ? 'Search term (e.g. Runway, Safe-to-Spend)...'
                      : 'Поиск термина (например: Runway, кассовый, ликвидность)...'
                  }
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="space-y-2.5">
                {filteredGlossary.map((item) => (
                  <div
                    key={item.term}
                    className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      {item.term}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.plain}
                    </p>
                    <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                      {item.example}
                    </p>
                  </div>
                ))}
                {filteredGlossary.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-400">
                    {locale === 'en' ? 'No matching terms found.' : 'Ничего не найдено.'}
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === 'import_guide' && (
            <div className="space-y-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-emerald-800 dark:text-emerald-200">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                <div>
                  <div className="font-bold">
                    {locale === 'en'
                      ? 'Your bank files never leave your device'
                      : 'Ваши выписки никогда не покидают устройство'}
                  </div>
                  <p className="mt-1">
                    {locale === 'en'
                      ? 'CSV and PDF parsing runs 100% locally in your browser memory. Zero uploads, zero servers.'
                      : 'Парсинг CSV и PDF выполняется полностью в памяти вашего браузера. Файлы никуда не отправляются и работают даже без интернета.'}
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                <h3 className="font-bold text-slate-900 dark:text-white">
                  {locale === 'en'
                    ? 'How to test on your real bank accounts:'
                    : 'Как загрузить реальную выписку из банка:'}
                </h3>
                <ol className="list-inside list-decimal space-y-1.5">
                  <li>
                    {locale === 'en'
                      ? 'Open your internet banking / mobile app and export a statement for the last 2–3 months (CSV is most accurate; PDF is also supported).'
                      : 'В интернет-банке или приложении выберите карту/счёт и выгрузите выписку за последние 2–3 месяца (лучше всего CSV — он точнее, но PDF тоже поддерживается).'}
                  </li>
                  <li>
                    {locale === 'en'
                      ? 'Open the "Import statement" tab and drop the file. UTF-8 and Windows-1251 encodings are detected automatically.'
                      : 'Откройте вкладку «Импорт выписки» и перетащите файл. Кодировки UTF-8 и Windows-1251 (стандарт банков СНГ) определяются автоматически.'}
                  </li>
                  <li>
                    {locale === 'en'
                      ? 'Expand "Column mapping" to verify the first 5 parsed rows, adjust columns if needed, and review detected recurring flows.'
                      : 'Раскройте «Настройка колонок», чтобы проверить первые 5 распознанных строк, отметьте нужные регулярные потоки и нажмите «Добавить выбранные».'}
                  </li>
                  <li>
                    {locale === 'en'
                      ? 'Click "Apply as weekly buffer" to replace guesswork with your actual everyday spending pace, then calibrate your account balance.'
                      : 'Нажмите «Применить как еженедельный буфер» — приложение подставит ваш реальный средний расход на жизнь и предложит обновить остаток счёта.'}
                  </li>
                  <li>
                    {locale === 'en'
                      ? 'Have multiple accounts? Import each account statement one by one and calibrate each balance separately.'
                      : 'Если у вас несколько карт/счетов — просто загрузите их выписки по очереди и привяжите остаток каждой к своему счёту.'}
                  </li>
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
