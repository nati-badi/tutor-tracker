import { useState } from 'react';
import { useI18n } from '../i18n';
import {
  parseAndValidateBackup,
  type BackupPayload,
  type BackupSummary,
} from '../logic/backup';

interface RestoreBackupModalProps {
  onConfirmRestore: (payload: BackupPayload) => Promise<void>;
  onClose: () => void;
}

export function RestoreBackupModal({
  onConfirmRestore,
  onClose,
}: RestoreBackupModalProps) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<BackupPayload | null>(null);
  const [summary, setSummary] = useState<BackupSummary | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setError(null);
    setPayload(null);
    setSummary(null);
    if (!file) {
      setFileName(null);
      return;
    }
    setFileName(file.name);
    try {
      const text = await file.text();
      const result = parseAndValidateBackup(text);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPayload(result.payload);
      setSummary(result.summary);
    } catch {
      setError(t('restore.readError'));
    }
  }

  async function handleConfirm() {
    if (!payload) return;
    setRestoring(true);
    setError(null);
    try {
      await onConfirmRestore(payload);
      onClose();
    } catch {
      setError(t('restore.restoreFailed'));
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#D1E5E6] p-5 space-y-4 shadow-xl">
        <h2 className="text-[18px] font-bold text-[#1F3A3D]">
          {t('restore.title')}
        </h2>

        <label className="block">
          <span className="block text-[16px] font-semibold text-[#1E293B] mb-2">
            {t('restore.selectFile')}
          </span>
          <input
            type="file"
            accept=".txt,.json,text/plain,application/json"
            onChange={handleFileChange}
            className="block w-full text-sm text-slate-600 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:bg-[#2C5357] file:text-white file:font-semibold file:cursor-pointer"
          />
        </label>

        {fileName && !error && summary && (
          <div className="rounded-xl bg-[#EBF3F3] border border-[#D1E5E6] p-3.5 space-y-1.5">
            <div className="text-[16px] font-bold text-[#1F3A3D]">
              {t('restore.summary', {
                families: summary.families,
                students: summary.students,
                sessions: summary.sessions,
                payments: summary.payments,
              })}
            </div>
            <div className="text-[12px] text-[#991B1B] pt-1 font-medium">
              {t('restore.replaceWarning')}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] p-3 text-sm">
            <div className="font-semibold">{t('restore.invalidFile')}</div>
            <div className="text-xs mt-0.5">{error}</div>
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={restoring}
            className="flex-1 min-h-[48px] rounded-xl border border-[#D1E5E6] text-[#1E293B] font-semibold text-base cursor-pointer"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!payload || restoring}
            className="flex-1 min-h-[48px] rounded-xl bg-[#1F3A3D] text-white font-semibold text-base disabled:opacity-40 cursor-pointer"
          >
            {restoring ? t('restore.restoring') : t('restore.confirmButton')}
          </button>
        </div>
      </div>
    </div>
  );
}
