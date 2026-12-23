import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  GitBranch,
  HelpCircle,
  Lock,
  Moon,
  Plus,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { isEncryptedBackup } from '../engine/cryptoBackup';
import { useI18n } from '../i18n';
import { useFinanceStore } from '../store/useFinanceStore';
import { CurrencyCode } from '../types/finance';
import { BackupModal } from './BackupModal';
import { HelpModal } from './HelpModal';
import { SetupWizardModal } from './SetupWizardModal';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const Header: React.FC = () => {
  const {
    data,
    setUiMode,
    setActiveScenario,
    setCompareScenario,
    cloneScenario,
    setBaseCurrency,
    setLocale,
    toggleTheme,
    exportJson,
    importJson,
    loadDemoData,
    resetToEmpty,
  } = useFinanceStore();

  const { locale, t } = useI18n();

  const [newBranchOpen, setNewBranchOpen] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [dataMenuOpen, setDataMenuOpen] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [backupMode, setBackupMode] = useState<'export' | 'import' | null>(null);
  const [pendingEncrypted, setPendingEncrypted] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const currencies = Object.keys(data.fxRates);

  const showToast = (msg: string) => {
    setImportFeedback(msg);
    setTimeout(() => setImportFeedback(null), 3500);
  };

  const handleCreateBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim()) return;
    cloneScenario(data.activeScenarioId, branchName.trim());
    setBranchName('');
    setNewBranchOpen(false);
  };

  const handleExport = () => {
    const json = exportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cashbranch-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setDataMenuOpen(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setDataMenuOpen(false);
    e.target.value = '';

    if (isEncryptedBackup(text)) {
      setPendingEncrypted(text);
      setBackupMode('import');
      return;
    }

    const res = importJson(text);
    showToast(res.ok ? t('importSuccess') : (res.error ?? 'Error'));
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6">
        {/* Top Row: Brand + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/30 dark:text-emerald-400">
              <GitBranch className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  CashBranch
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-500/25 dark:text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  {t('localBadge')}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('appSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {installPrompt && (
              <button
                type="button"
                onClick={() => void handleInstallPwa()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                <Smartphone className="h-3.5 w-3.5" />
                {t('installPwa')}
              </button>
            )}

            {/* Simple / Pro mode switcher */}
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100/70 p-0.5 dark:border-slate-800 dark:bg-slate-900">
              {(['simple', 'pro'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setUiMode(mode)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    data.uiMode === mode
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {mode === 'simple' ? t('modeSimple') : t('modePro')}
                </button>
              ))}
            </div>

            {/* RU / EN switcher */}
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100/70 p-0.5 dark:border-slate-800 dark:bg-slate-900">
              {(['ru', 'en'] as const).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocale(loc)}
                  className={`rounded-md px-2 py-1 text-[11px] font-bold uppercase transition ${
                    locale === loc
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>

            {/* Base currency selector */}
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100/70 p-0.5 dark:border-slate-800 dark:bg-slate-900">
              {currencies.slice(0, 4).map((cur: CurrencyCode) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setBaseCurrency(cur)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    data.baseCurrency === cur
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>

            {/* Quick Setup Wizard button (Pro mode only) */}
            {data.uiMode === 'pro' && (
              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                className="flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                <Wand2 className="h-3.5 w-3.5" />
                {t('wizardBtn')}
              </button>
            )}

            {/* Help / Guide button */}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <HelpCircle className="h-3.5 w-3.5 text-emerald-500" />
              {t('helpBtn')}
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {data.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Data menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setDataMenuOpen((v) => !v)}
                className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                {t('dataMenu')}
              </button>
              {dataMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setDataMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={handleExport}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5 text-emerald-500" />
                      {t('exportJson')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDataMenuOpen(false);
                        setBackupMode('export');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Lock className="h-3.5 w-3.5 text-emerald-500" />
                      {t('exportEncrypted')}
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Upload className="h-3.5 w-3.5 text-blue-500" />
                      {t('importBackup')}
                    </button>
                    <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                    <button
                      type="button"
                      onClick={() => {
                        loadDemoData();
                        setDataMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-amber-500" />
                      {t('loadDemo')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(t('resetConfirm'))) {
                          resetToEmpty();
                        }
                        setDataMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t('resetEmpty')}
                    </button>
                  </div>
                </>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json,.cbenc.json"
                className="hidden"
                onChange={handleImportFile}
              />
            </div>
          </div>
        </div>

        {/* Bottom Row: Scenario Branches + Compare Selector (Pro mode only) */}
        {data.uiMode === 'pro' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800/70">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-400">{t('branchLabel')}</span>
            {data.scenarios.map((sc) => {
              const active = sc.id === data.activeScenarioId;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setActiveScenario(sc.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-950'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: sc.color }}
                  />
                  {sc.name}
                </button>
              );
            })}

            {newBranchOpen ? (
              <form onSubmit={handleCreateBranch} className="flex items-center gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder={t('branchPlaceholder')}
                  className="h-7 w-40 rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="h-7 rounded-lg bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  {t('createBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setNewBranchOpen(false)}
                  className="h-7 rounded-lg px-2 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  {t('cancelBtn')}
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setNewBranchOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-emerald-500 hover:text-emerald-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-emerald-500 dark:hover:text-emerald-400"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('newBranchBtn')}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 dark:text-slate-400">{t('compareWith')}</label>
            <select
              value={data.compareScenarioId ?? ''}
              onChange={(e) => setCompareScenario(e.target.value || null)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-emerald-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">{t('noCompare')}</option>
              {data.scenarios
                .filter((s) => s.id !== data.activeScenarioId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </div>
        </div>
        )}

        {importFeedback && (
          <div className="rounded-lg bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {importFeedback}
          </div>
        )}
      </div>

      <BackupModal
        mode={backupMode}
        pendingEncryptedText={pendingEncrypted}
        onClose={() => {
          setBackupMode(null);
          setPendingEncrypted(null);
        }}
        onSuccess={showToast}
      />

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <SetupWizardModal open={wizardOpen} onClose={() => setWizardOpen(false)} />
    </header>
  );
};
