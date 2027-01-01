import { useRef, useState } from 'react';
import { AlertTriangle, ChevronLeft, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FieldError, FieldLabel } from '@/components/ui/field-label';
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
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={restoring}
                onClick={onClose}
                aria-label={t('common.back')}
                title={t('common.back')}
                className="rounded-full -ml-3 shrink-0 text-accent-text"
              >
                <ChevronLeft className="w-6 h-6" strokeWidth={2.2} aria-hidden="true" />
              </Button>
              <SheetTitle>{t('restore.title')}</SheetTitle>
            </div>
            <SheetDescription>
              {step === 'pin' ? t('restore.pinBody') : t('restore.selectFile')}
            </SheetDescription>
          </div>

          {step === 'file' && (
            <>
              <label className="block rounded-[20px] bg-secondary/70 p-4 cursor-pointer">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground mb-2.5">
                  <Upload className="w-4 h-4 text-primary dark:text-foreground shrink-0" aria-hidden="true" />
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
                  <div className="text-base font-bold text-foreground">
                    {t('restore.summary', {
                      families: summary.families,
                      students: summary.students,
                      sessions: summary.sessions,
                      payments: summary.payments,
                    })}
                  </div>
                  <div className="text-[0.8125rem] text-due-fg font-medium flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{t('restore.replaceWarning')}</span>
                  </div>
                </div>
              )}

              {error && (
                <div role="alert" className="rounded-[18px] bg-due-bg text-due-fg p-3.5 text-sm">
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
                <h3 className="text-base font-bold text-foreground">
                  {t('restore.pinTitle')}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t('restore.pinBody')}
                </p>
              </div>

              <div className="space-y-1.5">
                <FieldLabel htmlFor="restore-pin-input" required>
                  {t('restore.pinTitle')}
                </FieldLabel>
                <Input
                  id="restore-pin-input"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setPinError(null);
                  }}
                  placeholder={t('erase.pinPlaceholder')}
                  data-testid="restore-pin-input"
                  className="text-xl tracking-[0.5em] text-center"
                  autoFocus
                />
                {pinError && (
                  <div data-testid="restore-pin-error">
                    <FieldError message={pinError} />
                  </div>
                )}
              </div>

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
