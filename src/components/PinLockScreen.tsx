import { useEffect, useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import type { Settings } from '../db/types';
import { useI18n } from '../i18n';
import {
  generateSalt,
  getPinLockoutSeconds,
  getRemainingLockoutSeconds,
  hashSecret,
  isValidPin,
  normalizeSecurityAnswer,
  verifySecret,
} from '../logic/security';

interface PinLockScreenProps {
  settings: Settings;
  onUnlock: () => Promise<void>;
  onRecordFailedAttempt: (
    failedPinAttempts: number,
    pinLockedUntil?: string,
  ) => Promise<void>;
  onResetPin: (pinHash: string, pinSalt: string) => Promise<void>;
  onEraseAllData: () => Promise<void>;
}

export function PinLockScreen({
  settings,
  onUnlock,
  onRecordFailedAttempt,
  onResetPin,
  onEraseAllData,
}: PinLockScreenProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'pin' | 'forgot' | 'new_pin' | 'erase'>('pin');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    getRemainingLockoutSeconds(settings.pinLockedUntil, Date.now()),
  );

  // Forgot PIN state
  const [answer, setAnswer] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');

  useEffect(() => {
    const update = () => {
      setRemainingSeconds(
        getRemainingLockoutSeconds(settings.pinLockedUntil, Date.now()),
      );
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [settings.pinLockedUntil]);

  async function verifyPinValue(candidate: string) {
    if (remainingSeconds > 0 || checking) return;
    if (!settings.pinHash || !settings.pinSalt) return;

    setChecking(true);
    setError(null);
    try {
      const ok = await verifySecret(candidate, settings.pinSalt, settings.pinHash);
      if (ok) {
        setPin('');
        await onUnlock();
      } else {
        const nextAttempts = (settings.failedPinAttempts ?? 0) + 1;
        const lockSecs = getPinLockoutSeconds(nextAttempts);
        const lockedUntil =
          lockSecs > 0
            ? new Date(Date.now() + lockSecs * 1000).toISOString()
            : undefined;
        await onRecordFailedAttempt(nextAttempts, lockedUntil);
        setPin('');
        setError(
          lockSecs > 0
            ? t('pinLock.tooManyTries', { seconds: lockSecs })
            : t('pinLock.wrongPin'),
        );
      }
    } finally {
      setChecking(false);
    }
  }

  function handleDigit(digit: string) {
    if (remainingSeconds > 0 || checking) return;
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      void verifyPinValue(next);
    }
  }

  function handleBackspace() {
    if (checking) return;
    setPin((p) => p.slice(0, -1));
  }

  async function handleVerifyAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (!settings.securityAnswerHash || !settings.securityAnswerSalt) {
      setError(t('pinLock.noQuestionSaved'));
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const normalized = normalizeSecurityAnswer(answer);
      const ok = await verifySecret(
        normalized,
        settings.securityAnswerSalt,
        settings.securityAnswerHash,
      );
      if (ok) {
        setAnswer('');
        setMode('new_pin');
      } else {
        setError(t('pinLock.incorrectAnswer'));
      }
    } finally {
      setChecking(false);
    }
  }

  async function handleSaveNewPin(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidPin(newPin)) {
      setError(t('firstStart.enter4Digits'));
      return;
    }
    if (newPin !== confirmNewPin) {
      setError(t('settings.pinsDoNotMatch'));
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const salt = generateSalt();
      const hash = await hashSecret(newPin, salt);
      await onResetPin(hash, salt);
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="app-canvas safe-area-screen min-h-dvh text-foreground flex flex-col justify-center">
      <Card className="max-w-sm w-full mx-auto p-6 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-[18px] bg-secondary flex items-center justify-center text-primary dark:text-foreground">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-[20px] font-bold text-foreground">
            {t('app.name')}
          </h1>
        </div>

        {mode === 'pin' && (
          <div className="space-y-5">
            <div className="text-center">
              <h2 className="text-[16px] font-semibold text-muted-foreground">
                {t('pinLock.enterPin')}
              </h2>
            </div>

            {/* 4 PIN dots */}
            <div className="flex justify-center gap-4 py-1">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`w-4 h-4 rounded-full border-2 transition-colors ${
                    i < pin.length
                      ? 'bg-primary border-primary'
                      : 'border-muted-foreground/40 bg-transparent'
                  }`}
                />
              ))}
            </div>

            {remainingSeconds > 0 && (
              <div className="rounded-[18px] bg-due-bg text-due-fg px-4 py-3 text-center text-sm font-semibold">
                {t('pinLock.pleaseWait', { seconds: remainingSeconds })}
              </div>
            )}

            {error && remainingSeconds === 0 && (
              <div className="rounded-[18px] bg-due-bg text-due-fg px-4 py-3 text-center text-sm font-medium">
                {error}
              </div>
            )}

            {/* Numeric keypad */}
            <div className="grid grid-cols-3 gap-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={remainingSeconds > 0 || checking}
                  onClick={() => handleDigit(d)}
                  className="min-h-[60px] rounded-[20px] bg-secondary/80 hover:bg-secondary text-foreground text-2xl font-bold disabled:opacity-40 cursor-pointer active:scale-95 transition-transform tabular-nums"
                >
                  {d}
                </button>
              ))}
              <div />
              <button
                type="button"
                disabled={remainingSeconds > 0 || checking}
                onClick={() => handleDigit('0')}
                className="min-h-[60px] rounded-[20px] bg-secondary/80 hover:bg-secondary text-foreground text-2xl font-bold disabled:opacity-40 cursor-pointer active:scale-95 transition-transform tabular-nums"
              >
                0
              </button>
              <button
                type="button"
                disabled={checking || pin.length === 0}
                onClick={handleBackspace}
                aria-label="Backspace"
                className="min-h-[60px] rounded-[20px] bg-white/55 dark:bg-white/[0.06] text-foreground flex items-center justify-center disabled:opacity-35 cursor-pointer active:scale-95 transition-transform"
              >
                <Delete className="w-6 h-6" />
              </button>
            </div>

            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setError(null);
                setMode('forgot');
              }}
              className="w-full text-muted-foreground"
            >
              {t('pinLock.forgotPin')}
            </Button>
          </div>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleVerifyAnswer} className="space-y-4">
            <h2 className="text-[18px] font-bold text-foreground">
              {t('pinLock.securityQuestionTitle')}
            </h2>

            <div className="rounded-[18px] bg-secondary/80 p-3.5 text-base font-semibold text-foreground">
              {settings.securityQuestion ?? t('pinLock.noQuestionSaved')}
            </div>

            <label className="block space-y-1.5">
              <span className="block text-[15px] font-semibold text-foreground">
                {t('pinLock.yourAnswer')}
              </span>
              <Input
                type="text"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                autoFocus
              />
            </label>

            {error && (
              <p className="text-sm text-due-fg bg-due-bg rounded-[18px] px-4 py-3 font-medium">
                {error}
              </p>
            )}

            <div className="flex gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setError(null);
                  setMode('pin');
                }}
              >
                {t('common.back')}
              </Button>
              <Button type="submit" disabled={checking} className="flex-1">
                {t('common.verify')}
              </Button>
            </div>

            <Separator />

            <div className="text-center">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setError(null);
                  setMode('erase');
                }}
                className="text-due-fg text-sm"
              >
                {t('pinLock.forgotAnswerToo')}
              </Button>
            </div>
          </form>
        )}

        {mode === 'new_pin' && (
          <form onSubmit={handleSaveNewPin} className="space-y-4">
            <h2 className="text-[18px] font-bold text-foreground">
              {t('pinLock.setNewPinTitle')}
            </h2>

            <Input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) =>
                setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder={t('pinLock.newPinPlaceholder')}
              className="text-center text-lg tracking-[0.3em]"
              autoFocus
            />

            <Input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={confirmNewPin}
              onChange={(e) =>
                setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder={t('pinLock.confirmPinPlaceholder')}
              className="text-center text-lg tracking-[0.3em]"
            />

            {error && (
              <p className="text-sm text-due-fg bg-due-bg rounded-[18px] px-4 py-3 font-medium">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" disabled={checking} className="w-full">
              {t('pinLock.saveNewPin')}
            </Button>
          </form>
        )}

        {mode === 'erase' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-[18px] font-bold text-due-fg">
                {t('pinLock.eraseTitle')}
              </h2>
              <p className="text-[14px] text-muted-foreground leading-relaxed">
                {t('pinLock.eraseBody')}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setMode('forgot')}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => void onEraseAllData()}
              >
                {t('pinLock.eraseButton')}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
