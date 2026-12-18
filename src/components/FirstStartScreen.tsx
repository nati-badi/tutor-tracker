import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useI18n } from '../i18n';
import type { BackupPayload } from '../logic/backup';
import {
  SECURITY_QUESTIONS,
  generateSalt,
  hashSecret,
  isValidPin,
  normalizeSecurityAnswer,
} from '../logic/security';
import { RestoreBackupModal } from './RestoreBackupModal';

interface FirstStartScreenProps {
  hasExistingFamilies: boolean;
  onSaveSecuritySetup: (setup: {
    pinHash: string;
    pinSalt: string;
    securityQuestion: string;
    securityAnswerHash: string;
    securityAnswerSalt: string;
  }) => Promise<void>;
  onRestoreBackup: (payload: BackupPayload) => Promise<void>;
  onFinishToAddFamily: () => void;
  onFinishToHome: () => void;
}

export function FirstStartScreen({
  hasExistingFamilies,
  onSaveSecuritySetup,
  onRestoreBackup,
  onFinishToAddFamily,
  onFinishToHome,
}: FirstStartScreenProps) {
  const { lang, t } = useI18n();
  const [step, setStep] = useState<'pin' | 'question' | 'start_data'>('pin');

  // Step 1: PIN
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  // Step 2: Security question
  const [selectedQuestionId, setSelectedQuestionId] = useState(
    SECURITY_QUESTIONS[0].id,
  );
  const [customQuestion, setCustomQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Step 3: Restore modal
  const [showRestoreModal, setShowRestoreModal] = useState(false);

  function handlePinNext(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidPin(pin)) {
      setPinError(t('firstStart.enter4Digits'));
      return;
    }
    if (pin !== confirmPin) {
      setPinError(t('settings.pinsDoNotMatch'));
      return;
    }
    setPinError(null);
    setStep('question');
  }

  async function handleQuestionSave(e: React.FormEvent) {
    e.preventDefault();
    const matchedQuestion =
      SECURITY_QUESTIONS.find((q) => q.id === selectedQuestionId) ??
      SECURITY_QUESTIONS[0];
    const questionText =
      selectedQuestionId === 'custom'
        ? customQuestion.trim()
        : lang === 'en'
          ? matchedQuestion.en
          : matchedQuestion.am;

    if (!questionText) {
      setQuestionError(t('firstStart.writeQuestionError'));
      return;
    }
    const normalized = normalizeSecurityAnswer(answer);
    if (!normalized) {
      setQuestionError(t('firstStart.enterAnswerError'));
      return;
    }

    setSaving(true);
    setQuestionError(null);
    try {
      const pinSalt = generateSalt();
      const pinHash = await hashSecret(pin, pinSalt);
      const securityAnswerSalt = generateSalt();
      const securityAnswerHash = await hashSecret(
        normalized,
        securityAnswerSalt,
      );

      await onSaveSecuritySetup({
        pinHash,
        pinSalt,
        securityQuestion: questionText,
        securityAnswerHash,
        securityAnswerSalt,
      });

      if (hasExistingFamilies) {
        onFinishToHome();
      } else {
        setStep('start_data');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="app-canvas min-h-screen text-foreground flex flex-col justify-center p-4">
      <Card className="max-w-md w-full mx-auto p-6 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-[18px] bg-secondary flex items-center justify-center text-primary dark:text-foreground">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-[22px] font-bold text-foreground">
            {t('app.name')}
          </h1>
        </div>

        {step === 'pin' && (
          <form onSubmit={handlePinNext} className="space-y-4">
            <h2 className="text-[18px] font-bold text-foreground">
              {t('firstStart.step1Title')}
            </h2>

            <label className="block space-y-1.5">
              <span className="block text-[15px] font-semibold text-foreground">
                {t('firstStart.newPinLabel')}
              </span>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder="••••"
                className="text-xl tracking-[0.5em] text-center"
                autoFocus
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-[15px] font-semibold text-foreground">
                {t('firstStart.confirmPinLabel')}
              </span>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) =>
                  setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder="••••"
                className="text-xl tracking-[0.5em] text-center"
              />
            </label>

            {pinError && (
              <p className="text-sm text-due-fg bg-due-bg rounded-[18px] px-4 py-3 font-medium">
                {pinError}
              </p>
            )}

            <Button type="submit" size="lg" className="w-full">
              {t('common.next')}
            </Button>
          </form>
        )}

        {step === 'question' && (
          <form onSubmit={handleQuestionSave} className="space-y-4">
            <h2 className="text-[18px] font-bold text-foreground">
              {t('firstStart.step2Title')}
            </h2>

            <label className="block space-y-1.5">
              <span className="block text-[15px] font-semibold text-foreground">
                {t('firstStart.pickQuestion')}
              </span>
              <select
                value={selectedQuestionId}
                onChange={(e) => setSelectedQuestionId(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-[18px] border border-input bg-white/80 dark:bg-card text-[16px] text-foreground"
              >
                {SECURITY_QUESTIONS.map((q) => (
                  <option key={q.id} value={q.id}>
                    {lang === 'en' ? q.en : q.am}
                  </option>
                ))}
                <option value="custom">{t('settings.writeOwnQuestion')}</option>
              </select>
            </label>

            {selectedQuestionId === 'custom' && (
              <label className="block space-y-1.5">
                <span className="block text-[15px] font-semibold text-foreground">
                  {t('settings.customQuestion')}
                </span>
                <Input
                  type="text"
                  value={customQuestion}
                  onChange={(e) => setCustomQuestion(e.target.value)}
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="block text-[15px] font-semibold text-foreground">
                {t('settings.answer')}
              </span>
              <Input
                type="text"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
              />
            </label>

            {questionError && (
              <p className="text-sm text-due-fg bg-due-bg rounded-[18px] px-4 py-3 font-medium">
                {questionError}
              </p>
            )}

            <div className="flex gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep('pin')}
              >
                {t('common.back')}
              </Button>
              <Button type="submit" disabled={saving} className="flex-1">
                {saving ? t('common.saving') : t('common.save')}
              </Button>
            </div>
          </form>
        )}

        {step === 'start_data' && (
          <div className="space-y-3.5">
            <h2 className="text-[18px] font-bold text-foreground">
              {t('firstStart.step3Title')}
            </h2>

            <Button
              type="button"
              size="lg"
              onClick={() => setShowRestoreModal(true)}
              className="w-full justify-start"
            >
              {t('firstStart.restoreOption')}
            </Button>

            <Button
              type="button"
              variant="accent"
              size="lg"
              onClick={onFinishToAddFamily}
              className="w-full justify-start"
            >
              {t('firstStart.addFirstFamilyOption')}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={onFinishToHome}
              className="w-full"
            >
              {t('firstStart.goToHome')}
            </Button>
          </div>
        )}
      </Card>

      {showRestoreModal && (
        <RestoreBackupModal
          onConfirmRestore={async (payload) => {
            await onRestoreBackup(payload);
            onFinishToHome();
          }}
          onClose={() => setShowRestoreModal(false)}
        />
      )}
    </div>
  );
}
