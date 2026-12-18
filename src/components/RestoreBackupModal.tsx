import { useState } from 'react';
import { AlertTriangle, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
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
    <Sheet open onOpenChange={(open) => { if (!open && !restoring) onClose(); }}>
      <SheetContent>
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <SheetTitle>{t('restore.title')}</SheetTitle>
              <SheetDescription className="mt-0.5">
                {t('restore.selectFile')}
              </SheetDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={restoring}
              onClick={onClose}
              aria-label={t('common.close')}
              className="rounded-full -mr-1 -mt-1"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>

          <label className="block rounded-[20px] bg-secondary/70 p-4 cursor-pointer">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground mb-2.5">
              <Upload className="w-4 h-4 text-primary dark:text-foreground shrink-0" />
              <span>{t('restore.selectFile')}</span>
            </div>
            <input
              type="file"
              accept=".txt,.json,text/plain,application/json"
              onChange={handleFileChange}
              className="block w-full text-sm text-muted-foreground file:mr-3 file:min-h-[44px] file:py-2 file:px-4 file:rounded-[16px] file:border-0 file:bg-primary file:text-primary-foreground file:font-semibold file:cursor-pointer"
            />
          </label>

          {fileName && !error && summary && (
            <div className="rounded-[20px] bg-secondary/80 p-4 space-y-2">
              <div className="text-[16px] font-bold text-foreground">
                {t('restore.summary', {
                  families: summary.families,
                  students: summary.students,
                  sessions: summary.sessions,
                  payments: summary.payments,
                })}
              </div>
              <div className="text-[13px] text-due-fg font-medium flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{t('restore.replaceWarning')}</span>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-[18px] bg-due-bg text-due-fg p-3.5 text-sm">
              <div className="font-semibold">{t('restore.invalidFile')}</div>
              <div className="text-xs mt-0.5">{error}</div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={restoring}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={!payload || restoring}
            >
              {restoring ? t('restore.restoring') : t('restore.confirmButton')}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
