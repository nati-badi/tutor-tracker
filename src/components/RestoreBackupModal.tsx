import { useRef, useState } from 'react';
import { AlertTriangle, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import type { Settings } from '../db/types';
import { useI18n } from '../i18n';
import {
  parseAndValidateBackup,
  type BackupPayload,
  type BackupSummary,
} from '../logic/backup';
import { verifySecret } from '../logic/security';

interface RestoreBackupModalProps {
  settings?: Pick<Settings, 'pinHash' | 'pinSalt'>;
  onConfirmRestore: (payload: BackupPayload) => Promise<void>;
  onClose: () => void;
}

type RestoreStep = 'file' | 'pin';

export function RestoreBackupModal({
  settings,
  onConfirmRestore,
  onClose,
}: RestoreBackupModalProps) {
  const { t } = useI18n();
  const requiresPin = Boolean(settings?.pinHash && settings?.pinSalt);

  const [step, setStep] = useState<RestoreStep>('file');
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<BackupPayload | null>(null);
  const [summary, setSummary] = useState<BackupSummary | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const restoringRef = useRef(false);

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

  async function executeRestore() {
    if (!payload || restoringRef.current) return;
    restoringRef.current = true;
    setRestoring(true);
    setError(null);
    setPinError(null);
    try {
      await onConfirmRestore(payload);
      onClose();
    } catch {
      setError(t('restore.restoreFailed'));
      setStep('file');
    } finally {
      restoringRef.current = false;
      setRestoring(false);
    }
  }

  function handleContinueFromFile() {
    if (!payload || restoringRef.current) return;
    if (requiresPin) {
      setPin('');
      setPinError(null);
      setStep('pin');
      return;
    }
    void executeRestore();
  }

  async function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payload || restoringRef.current) return;
    setPinError(null);

    if (requiresPin && settings?.pinHash && settings?.pinSalt) {
      restoringRef.current = true;
      setRestoring(true);
      try {
        const ok = await verifySecret(pin, settings.pinSalt, settings.pinHash);
        if (!ok) {
          setPinError(t('pinLock.wrongPin'));
          setPin('');
          restoringRef.current = false;
          setRestoring(false);
          return;
        }
        await onConfirmRestore(payload);
        onClose();
      } catch {
        setError(t('restore.restoreFailed'));
        setStep('file');
      } finally {
        restoringRef.current = false;
        setRestoring(false);
      }
      return;
    }

    await executeRestore();
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !restoring) onClose();
      }}
    >
      <SheetContent data-testid="restore-backup-sheet" aria-label={t('restore.title')}>
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <SheetTitle>{t('restore.title')}</SheetTitle>
              <SheetDescription className="mt-0.5">
                {step === 'pin' ? t('restore.pinBody') : t('restore.selectFile')}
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

          {step === 'file' && (
            <>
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
                  data-testid="restore-continue-button"
                  onClick={handleContinueFromFile}
                  disabled={!payload || restoring}
                >
                  {restoring
                    ? t('restore.restoring')
                    : requiresPin
                      ? t('common.next')
                      : t('restore.confirmButton')}
                </Button>
              </div>
            </>
          )}

          {step === 'pin' && (
            <form onSubmit={handlePinSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <h3 className="text-[16px] font-bold text-foreground">
                  {t('restore.pinTitle')}
                </h3>
                <p className="text-[14px] leading-relaxed text-muted-foreground">
                  {t('restore.pinBody')}
                </p>
              </div>

              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder={t('erase.pinPlaceholder')}
                aria-label={t('restore.pinTitle')}
                data-testid="restore-pin-input"
                className="text-xl tracking-[0.5em] text-center"
                autoFocus
              />

              {pinError && (
                <p
                  data-testid="restore-pin-error"
                  className="text-sm font-medium text-due-fg bg-due-bg rounded-[16px] px-3.5 py-2.5"
                >
                  {pinError}
                </p>
              )}

              <div className="flex gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={restoring}
                  onClick={() => {
                    setPinError(null);
                    setStep('file');
                  }}
                >
                  {t('common.back')}
                </Button>
                <Button
                  type="submit"
                  data-testid="restore-confirm-button"
                  disabled={pin.length !== 4 || restoring}
                  className="flex-1"
                >
                  {restoring ? t('restore.restoring') : t('restore.confirmButton')}
                </Button>
              </div>
            </form>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
