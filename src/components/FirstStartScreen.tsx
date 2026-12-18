import { useState } from 'react';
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
    <div className="min-h-screen bg-[#EBF3F3] text-[#1E293B] flex flex-col justify-center p-4">
      <div className="max-w-md w-full mx-auto rounded-2xl bg-white border border-[#D1E5E6] p-6 shadow-sm space-y-5">
        <div className="text-center">
          <h1 className="text-[22px] font-bold text-[#1F3A3D]">
            {t('app.name')}
          </h1>
        </div>

        {step === 'pin' && (
          <form onSubmit={handlePinNext} className="space-y-4">
            <h2 className="text-[18px] font-bold text-[#1F3A3D]">
              {t('firstStart.step1Title')}
            </h2>

            <label className="block space-y-1">
              <span className="block text-[16px] font-semibold">
                {t('firstStart.newPinLabel')}
              </span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder="••••"
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#D1E5E6] text-xl tracking-[0.5em] text-center"
                autoFocus
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-[16px] font-semibold">
                {t('firstStart.confirmPinLabel')}
              </span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) =>
                  setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder="••••"
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#D1E5E6] text-xl tracking-[0.5em] text-center"
              />
            </label>

            {pinError && (
              <p className="text-sm text-[#991B1B] bg-[#FEE2E2] rounded-xl px-3 py-2">
                {pinError}
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#1F3A3D] text-white font-semibold text-base cursor-pointer"
            >
              {t('common.next')}
            </button>
          </form>
        )}

        {step === 'question' && (
          <form onSubmit={handleQuestionSave} className="space-y-4">
            <h2 className="text-[18px] font-bold text-[#1F3A3D]">
              {t('firstStart.step2Title')}
            </h2>

            <label className="block space-y-1">
              <span className="block text-[16px] font-semibold">
                {t('firstStart.pickQuestion')}
              </span>
              <select
                value={selectedQuestionId}
                onChange={(e) => setSelectedQuestionId(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1E5E6] bg-white text-base"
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
              <label className="block space-y-1">
                <span className="block text-[16px] font-semibold">
                  {t('settings.customQuestion')}
                </span>
                <input
                  type="text"
                  value={customQuestion}
                  onChange={(e) => setCustomQuestion(e.target.value)}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1E5E6] text-base"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="block text-[16px] font-semibold">
                {t('settings.answer')}
              </span>
              <input
                type="text"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1E5E6] text-base"
              />
            </label>

            {questionError && (
              <p className="text-sm text-[#991B1B] bg-[#FEE2E2] rounded-xl px-3 py-2">
                {questionError}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep('pin')}
                className="min-h-[48px] px-4 rounded-xl border border-[#D1E5E6] font-semibold cursor-pointer"
              >
                {t('common.back')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 min-h-[48px] rounded-xl bg-[#1F3A3D] text-white font-semibold text-base disabled:opacity-50 cursor-pointer"
              >
                {saving ? t('common.saving') : t('common.save')}
              </button>
            </div>
          </form>
        )}

        {step === 'start_data' && (
          <div className="space-y-4">
            <h2 className="text-[18px] font-bold text-[#1F3A3D]">
              {t('firstStart.step3Title')}
            </h2>

            <button
              type="button"
              onClick={() => setShowRestoreModal(true)}
              className="w-full min-h-[56px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-left text-[16px] font-bold cursor-pointer"
            >
              {t('firstStart.restoreOption')}
            </button>

            <button
              type="button"
              onClick={onFinishToAddFamily}
              className="w-full min-h-[56px] rounded-xl bg-[#2C5357] text-white px-4 py-3 text-left text-[16px] font-bold cursor-pointer"
            >
              {t('firstStart.addFirstFamilyOption')}
            </button>

            <button
              type="button"
              onClick={onFinishToHome}
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] text-[#1E293B] font-semibold text-sm cursor-pointer"
            >
              {t('firstStart.goToHome')}
            </button>
          </div>
        )}
      </div>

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
