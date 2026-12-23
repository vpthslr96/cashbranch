import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Repeat,
  Settings,
  Target,
} from 'lucide-react';
import { AccountsTab } from './components/AccountsTab';
import { CashFlowChart } from './components/CashFlowChart';
import { EventsTab } from './components/EventsTab';
import { FlowsTab } from './components/FlowsTab';
import { Header } from './components/Header';
import { ImportTab } from './components/ImportTab';
import { KpiCards } from './components/KpiCards';
import { SettingsTab } from './components/SettingsTab';
import { WhatIfPanel } from './components/WhatIfPanel';
import { getTodayIso } from './engine/dateUtils';
import { simulateScenario } from './engine/simulator';
import { useI18n } from './i18n';
import { useFinanceStore } from './store/useFinanceStore';

type TabKey = 'expenses' | 'goals' | 'flows' | 'settings';

export function App() {
  const { data, hydrated, hydrate, setHorizon } = useFinanceStore();
  const { t } = useI18n();
  const [tab, setTab] = useState<TabKey>('expenses');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const root = document.documentElement;
    if (data.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = data.locale ?? 'ru';
  }, [data.theme, data.locale]);

  const todayIso = useMemo(() => getTodayIso(), []);

  const activeScenario = useMemo(
    () => data.scenarios.find((s) => s.id === data.activeScenarioId) ?? data.scenarios[0],
    [data.scenarios, data.activeScenarioId],
  );

  const compareScenario = useMemo(
    () =>
      data.compareScenarioId
        ? (data.scenarios.find((s) => s.id === data.compareScenarioId) ?? null)
        : null,
    [data.scenarios, data.compareScenarioId],
  );

  const activeSim = useMemo(
    () => simulateScenario(data, activeScenario, todayIso, data.horizon),
    [data, activeScenario, todayIso],
  );

  const compareSim = useMemo(
    () =>
      compareScenario
        ? simulateScenario(data, compareScenario, todayIso, data.horizon)
        : null,
    [data, compareScenario, todayIso],
  );

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; count?: number }[] = [
    {
      key: 'expenses',
      label: t('tabExpenses'),
      icon: <FileSpreadsheet className="h-4 w-4" />,
      count: data.importedTransactions?.length ?? 0,
    },
    {
      key: 'goals',
      label: t('tabGoalsAccounts'),
      icon: <Target className="h-4 w-4" />,
      count:
        data.accounts.length +
        (data.goals?.length ?? 0) +
        data.oneTimeEvents.length +
        activeScenario.overrides.extraEvents.length,
    },
    {
      key: 'flows',
      label: t('tabFlows'),
      icon: <Repeat className="h-4 w-4" />,
      count: data.recurringFlows.length + activeScenario.overrides.extraFlows.length,
    },
    {
      key: 'settings',
      label: t('tabSettings'),
      icon: <Settings className="h-4 w-4" />,
    },
  ];

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        {t('loadingDb')}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Header />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        <KpiCards
          sim={activeSim}
          baseCurrency={data.baseCurrency}
          safetyBuffer={data.safetyBuffer}
        />

        <CashFlowChart
          activeScenario={activeScenario}
          activeSim={activeSim}
          compareScenario={compareScenario}
          compareSim={compareSim}
          todayIso={todayIso}
          horizon={data.horizon}
          onHorizonChange={setHorizon}
          baseCurrency={data.baseCurrency}
          safetyBuffer={data.safetyBuffer}
          isDark={data.theme === 'dark'}
        />

        <WhatIfPanel activeScenario={activeScenario} />

        {/* Navigation Tabs */}
        <div className="border-b border-slate-200 dark:border-slate-800">
          <nav className="-mb-px flex gap-1 overflow-x-auto pb-0.5">
            {tabs.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                      : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.count !== undefined && (
                    <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Active Tab Content */}
        <section className="pb-12">
          {tab === 'expenses' && <ImportTab activeScenario={activeScenario} sim={activeSim} />}
          {tab === 'goals' && (
            <div className="space-y-6">
              <AccountsTab />
              <EventsTab activeScenario={activeScenario} sim={activeSim} />
            </div>
          )}
          {tab === 'flows' && <FlowsTab activeScenario={activeScenario} />}
          {tab === 'settings' && <SettingsTab />}
        </section>
      </main>
    </div>
  );
}

export default App;
