import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  FileSpreadsheet,
  History,
  Landmark,
  ListChecks,
  Repeat,
  Settings,
} from 'lucide-react';
import { AccountsTab } from './components/AccountsTab';
import { CashFlowChart } from './components/CashFlowChart';
import { EventsTab } from './components/EventsTab';
import { FlowsTab } from './components/FlowsTab';
import { Header } from './components/Header';
import { ImportTab } from './components/ImportTab';
import { KpiCards } from './components/KpiCards';
import { LedgerTab } from './components/LedgerTab';
import { SettingsTab } from './components/SettingsTab';
import { SimpleDashboard } from './components/SimpleDashboard';
import { SnapshotsTab } from './components/SnapshotsTab';
import { WhatIfPanel } from './components/WhatIfPanel';
import { convertToBase } from './engine/currency';
import { getTodayIso } from './engine/dateUtils';
import { simulateScenario } from './engine/simulator';
import { useI18n } from './i18n';
import { useFinanceStore } from './store/useFinanceStore';

type TabKey = 'accounts' | 'flows' | 'events' | 'ledger' | 'snapshots' | 'import' | 'settings';

export function App() {
  const { data, hydrated, hydrate, setHorizon } = useFinanceStore();
  const { t } = useI18n();
  const [tab, setTab] = useState<TabKey>('accounts');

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

  const baseScenario = useMemo(
    () => data.scenarios.find((s) => s.isBase) ?? data.scenarios[0],
    [data.scenarios],
  );

  const historicalPoints = useMemo(
    () =>
      [...(data.snapshots ?? [])]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((s) => ({
          date: s.date,
          liquidBalance: Math.round(
            convertToBase(s.liquidBalance, s.baseCurrency, data.baseCurrency, data.fxRates, 0),
          ),
          netWorth: Math.round(
            convertToBase(s.netWorth, s.baseCurrency, data.baseCurrency, data.fxRates, 0),
          ),
        })),
    [data.snapshots, data.baseCurrency, data.fxRates],
  );

  const isPro = data.uiMode === 'pro';

  const activeSim = useMemo(
    () => (isPro ? simulateScenario(data, activeScenario, todayIso, data.horizon) : null),
    [isPro, data, activeScenario, todayIso],
  );

  const compareSim = useMemo(
    () =>
      isPro && compareScenario
        ? simulateScenario(data, compareScenario, todayIso, data.horizon)
        : null,
    [isPro, data, compareScenario, todayIso],
  );

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; count?: number }[] = [
    {
      key: 'accounts',
      label: t('tabAccounts'),
      icon: <Landmark className="h-4 w-4" />,
      count: data.accounts.length,
    },
    {
      key: 'flows',
      label: t('tabFlows'),
      icon: <Repeat className="h-4 w-4" />,
      count: data.recurringFlows.length + activeScenario.overrides.extraFlows.length,
    },
    {
      key: 'events',
      label: t('tabEvents'),
      icon: <CalendarClock className="h-4 w-4" />,
      count:
        (data.goals?.length ?? 0) +
        data.oneTimeEvents.length +
        activeScenario.overrides.extraEvents.length,
    },
    {
      key: 'ledger',
      label: t('tabLedger'),
      icon: <ListChecks className="h-4 w-4" />,
    },
    {
      key: 'snapshots',
      label: t('tabSnapshots'),
      icon: <History className="h-4 w-4" />,
      count: data.snapshots?.length ?? 0,
    },
    {
      key: 'import',
      label: t('tabImport'),
      icon: <FileSpreadsheet className="h-4 w-4" />,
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
        {!isPro || !activeSim ? (
          <SimpleDashboard todayIso={todayIso} />
        ) : (
          <>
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
              historicalPoints={historicalPoints}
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
                {tabs.map((t) => {
                  const active = tab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setTab(t.key)}
                      className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                        active
                          ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                          : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      {t.icon}
                      <span>{t.label}</span>
                      {t.count !== undefined && (
                        <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {t.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Active Tab Content */}
            <section className="pb-12">
              {tab === 'accounts' && <AccountsTab />}
              {tab === 'flows' && <FlowsTab activeScenario={activeScenario} />}
              {tab === 'events' && <EventsTab activeScenario={activeScenario} sim={activeSim} />}
              {tab === 'ledger' && (
                <LedgerTab
                  sim={activeSim}
                  baseCurrency={data.baseCurrency}
                  safetyBuffer={data.safetyBuffer}
                />
              )}
              {tab === 'snapshots' && <SnapshotsTab baseScenario={baseScenario} todayIso={todayIso} />}
              {tab === 'import' && <ImportTab activeScenario={activeScenario} />}
              {tab === 'settings' && <SettingsTab />}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default App;
