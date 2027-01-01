import { useRef, useState } from 'react';
import { AlertTriangle, ChevronLeft, Download, Trash2 } from 'lucide-react';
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
import { verifySecret } from '../logic/security';

interface EraseAllDataModalProps {
  settings: Settings;
  onBackupNow: () => Promise<'shared' | 'downloaded' | 'cancelled'>;
  onConfirmErase: () => Promise<void>;
  onClose: () => void;
}

type EraseStep = 'backup' | 'pin' | 'confirm';

export function EraseAllDataModal({
  settings,
  onBackupNow,
  onConfirmErase,
  onClose,
}: EraseAllDataModalProps) {
  const { t } = useI18n();
  const [step, setStep] = useState<EraseStep>('backup');
  const [backedUp, setBackedUp] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [erasing, setErasing] = useState(false);
  const erasingRef = useRef(false);

  async function handleBackup() {
    setBackupMsg(null);
    const result = await onBackupNow();
    if (result === 'shared') {
      setBackedUp(true);
      setBackupMsg(t('settings.backupShared'));
    } else if (result === 'downloaded') {
      setBackedUp(true);
      setBackupMsg(t('settings.backupDownloaded'));
    } else {
      setBackupMsg(t('settings.backupCancelled'));
    }
  }

  function handleContinueFromBackup() {
    if (settings.pinHash && settings.pinSalt) {
      setStep('pin');
    } else {
      setStep('confirm');
    }
  }

  async function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPinError(null);
    if (!settings.pinHash || !settings.pinSalt) {
      setStep('confirm');
      return;
    }
    const ok = await verifySecret(pin, settings.pinSalt, settings.pinHash);
    if (!ok) {
      setPinError(t('pinLock.wrongPin'));
      setPin('');
      return;
    }
    setStep('confirm');
  }

  async function handleFinalErase() {
    if (erasingRef.current) return;
    erasingRef.current = true;
    setErasing(true);
    try {
      await onConfirmErase();
      onClose();
    } finally {
      erasingRef.current = false;
      setErasing(false);
    }
  }

  return (
    <Sheet open onOpenChange={(open) => { if (!open && !erasing) onClose(); }}>
      <SheetContent aria-label={t('erase.title')}>
        <div className="space-y-4">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={erasing}
              onClick={onClose}
              aria-label={t('common.back')}
              title={t('common.back')}
              className="rounded-full -ml-3 shrink-0 text-accent-text"
            >
              <ChevronLeft className="w-6 h-6" strokeWidth={2.2} aria-hidden="true" />
            </Button>
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-5 h-5 text-due-fg shrink-0" />
              <SheetTitle>{t('erase.title')}</SheetTitle>
            </div>
          </div>

          {step === 'backup' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-foreground">
                  {t('erase.step1Title')}
                </h3>
                <SheetDescription className="text-sm leading-relaxed text-foreground">
                  {t('erase.step1Body')}
                </SheetDescription>
              </div>

              <Button
                type="button"
                size="lg"
                onClick={() => void handleBackup()}
                className="w-full"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>{t('home.backupNow')}</span>
              </Button>

              {backupMsg && (
                <p className="text-xs font-semibold text-paid-fg bg-paid-bg rounded-[16px] px-3.5 py-2.5">
                  {backupMsg}
                </p>
              )}

              <div className="flex gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  className="flex-1"
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  variant="destructiveSoft"
                  onClick={handleContinueFromBackup}
                  className="flex-1"
                >
                  {backedUp
                    ? t('erase.continueAfterBackup')
                    : t('erase.continueWithoutBackup')}
                </Button>
              </div>
            </div>
          )}

          {step === 'pin' && (
            <form onSubmit={handlePinSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-foreground">
                  {t('erase.step2Title')}
                </h3>
                <SheetDescription className="text-sm leading-relaxed text-foreground">
                  {t('erase.step2Body')}
                </SheetDescription>
              </div>

              <div className="space-y-1.5">
                <FieldLabel htmlFor="erase-pin-input" required>
                  {t('erase.step2Title')}
                </FieldLabel>
                <Input
                  id="erase-pin-input"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setPinError(null);
                  }}
                  placeholder={t('erase.pinPlaceholder')}
                  className="text-xl tracking-[0.5em] text-center"
                  autoFocus
                />
                <FieldError message={pinError} />
              </div>

              <div className="flex gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setPinError(null);
                    setStep('backup');
                  }}
                >
                  {t('common.back')}
                </Button>
                <Button
                  type="submit"
                  disabled={pin.length !== 4}
                  className="flex-1"
                >
                  {t('common.verify')}
                </Button>
              </div>
            </form>
          )}

          {step === 'confirm' && (
            <div className="space-y-4">
              <div className="rounded-[18px] bg-due-bg text-due-fg p-4 space-y-1.5">
                <h3 className="text-base font-bold">
                  {t('erase.step3Title')}
                </h3>
                <SheetDescription className="text-sm leading-relaxed text-due-fg">
                  {t('erase.step3Body')}
                </SheetDescription>
              </div>

              <div className="flex gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={erasing}
                  onClick={onClose}
                  className="flex-1"
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={erasing}
                  onClick={() => void handleFinalErase()}
                  className="flex-1"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>
                    {erasing ? t('common.deleting') : t('erase.finalButton')}
                  </span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
