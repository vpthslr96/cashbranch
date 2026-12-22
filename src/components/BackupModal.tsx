import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { decryptBackupJson, encryptBackupJson } from '../engine/cryptoBackup';
import { useI18n } from '../i18n';
import { useFinanceStore } from '../store/useFinanceStore';

interface BackupModalProps {
  mode: 'export' | 'import' | null;
  pendingEncryptedText?: string | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  mode,
  pendingEncryptedText,
  onClose,
  onSuccess,
}) => {
  const { t } = useI18n();
  const { exportJson, importJson } = useFinanceStore();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!mode) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 4) {
      setError(t('passwordTooShort'));
      return;
    }

    if (mode === 'export' && password !== confirm) {
      setError(t('passwordMismatch'));
      return;
    }

    setBusy(true);
    try {
      if (mode === 'export') {
        const encrypted = await encryptBackupJson(exportJson(), password);
        const blob = new Blob([encrypted], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `cashbranch-encrypted-${new Date().toISOString().slice(0, 10)}.cbenc.json`;
        a.click();
        URL.revokeObjectURL(url);
        setPassword('');
        setConfirm('');
        onSuccess(t('downloadEncryptedBtn'));
        onClose();
      } else if (mode === 'import' && pendingEncryptedText) {
        const plain = await decryptBackupJson(pendingEncryptedText, password);
        const res = importJson(plain);
        if (!res.ok) {
          setError(res.error ?? 'Import error');
          return;
        }
        setPassword('');
        onSuccess(t('encryptedImportSuccess'));
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Crypto error');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-emerald-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {mode === 'export' ? t('backupExportTitle') : t('backupImportTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 flex items-start gap-2 rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{mode === 'export' ? t('backupExportHint') : t('backupImportHint')}</span>
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('passwordLabel')}
            </label>
            <input
              type="password"
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {mode === 'export' && (
            <div>
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('confirmPasswordLabel')}
              </label>
              <input
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-xl px-4 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              {t('cancelBtn')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="h-9 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {mode === 'export' ? t('downloadEncryptedBtn') : t('decryptImportBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
