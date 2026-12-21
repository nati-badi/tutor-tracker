import { useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  FieldError,
  FieldHint,
  FieldLabel,
  SaveErrorBanner,
  getSaveErrorMessage,
} from '@/components/ui/field-label';
import { Input } from '@/components/ui/input';
import type { Language, Settings } from '../db/types';
import { useI18n } from '../i18n';
import type { BackupPayload } from '../logic/backup';
import {
  FIRST_START_STEPS,
  getNextFirstStartStep,
  getPrevFirstStartStep,
  type FirstStartStep,
} from '../logic/firstStart';
import {
  SECURITY_QUESTIONS,
  generateSalt,
  hashSecret,
  isValidPin,
  normalizeSecurityAnswer,
} from '../logic/security';
import { RestoreBackupModal } from './RestoreBackupModal';

interface FirstStartScreenProps {
  settings?: Pick<Settings, 'pinHash' | 'pinSalt'>;
  hasExistingFamilies: boolean;
  initialLanguage: Language;
  initialTeacherName?: string;
  onSelectLanguage: (language: Language) => Promise<void>;
  onSaveSecuritySetup: (setup: {
    language: Language;
    teacherName?: string;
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
  settings,
  hasExistingFamilies,
  initialLanguage,
  initialTeacherName = '',
  onSelectLanguage,
  onSaveSecuritySetup,
  onRestoreBackup,
  onFinishToAddFamily,
  onFinishToHome,
}: FirstStartScreenProps) {
  const { lang, t } = useI18n();
  const [step, setStep] = useState<FirstStartStep>(FIRST_START_STEPS[0]);

  // Step 1: Language
  const [selectedLanguage, setSelectedLanguage] =
    useState<Language>(initialLanguage);

  // Step 2: Your name (teacherName)
  const [teacherName, setTeacherName] = useState(initialTeacherName);

  // Step 3: PIN
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  // Step 4: Security question
  const [selectedQuestionId, setSelectedQuestionId] = useState(
    SECURITY_QUESTIONS[0].id,
  );
  const [customQuestion, setCustomQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  // Step 5: Restore modal
  const [showRestoreModal, setShowRestoreModal] = useState(false);

  function goBack() {
    const prev = getPrevFirstStartStep(step);
    if (prev) {
      setStep(prev);
    }
  }

  function handleLanguageNext() {
    const next = getNextFirstStartStep('language', { hasExistingFamilies });
    if (next) setStep(next);
  }

  function handleNameNext(e: React.FormEvent) {
    e.preventDefault();
    const next = getNextFirstStartStep('name', { hasExistingFamilies });
    if (next) setStep(next);
  }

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
    const next = getNextFirstStartStep('pin', { hasExistingFamilies });
    if (next) setStep(next);
  }

  async function handleQuestionSave(e: React.FormEvent) {
    e.preventDefault();
    if (savingRef.current) return;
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

    savingRef.current = true;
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
        language: selectedLanguage,
        teacherName: teacherName.trim() || undefined,
        pinHash,
        pinSalt,
        securityQuestion: questionText,
        securityAnswerHash,
        securityAnswerSalt,
      });

      const next = getNextFirstStartStep('question', { hasExistingFamilies });
      if (next) {
        setStep(next);
      } else {
        onFinishToHome();
      }
    } catch (err) {
      setQuestionError(getSaveErrorMessage(err, t));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="app-canvas safe-area-screen min-h-dvh text-foreground flex flex-col justify-center">
      <Card className="max-w-md w-full mx-auto p-6 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-[18px] bg-secondary flex items-center justify-center text-primary dark:text-foreground">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-[1.375rem] font-bold text-foreground">
            {t('app.name')}
          </h1>
        </div>

        {step === 'language' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-foreground">
              {t('firstStart.languageTitle')}
            </h2>

            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: 'am', label: 'አማርኛ' },
                  { id: 'en', label: 'English' },
                ] as const satisfies ReadonlyArray<{ id: Language; label: string }>
              ).map((opt) => {
                const selected = selectedLanguage === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelectedLanguage(opt.id);
                      void onSelectLanguage(opt.id);
                    }}
                    className={`min-h-[56px] rounded-[20px] px-4 py-3 text-center text-base font-bold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'bg-secondary/75 text-foreground hover:bg-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <Button
              type="button"
              size="lg"
              onClick={handleLanguageNext}
              className="w-full"
            >
              {t('common.next')}
            </Button>
          </div>
        )}

        {step === 'name' && (
          <form onSubmit={handleNameNext} className="space-y-4">
            <h2 className="text-lg font-bold text-foreground">
              {t('firstStart.nameTitle')}
            </h2>

            <div className="space-y-1.5">
              <FieldLabel htmlFor="first-start-name" optional>
                {t('firstStart.nameLabel')}
              </FieldLabel>
              <Input
                id="first-start-name"
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder={t('firstStart.namePlaceholder')}
                autoFocus
              />
              <FieldHint>{t('firstStart.nameHint')}</FieldHint>
            </div>

            <div className="flex gap-2.5">
              <Button type="button" variant="outline" onClick={goBack}>
                {t('common.back')}
              </Button>
              <Button type="submit" size="lg" className="flex-1">
                {t('common.next')}
              </Button>
            </div>
          </form>
        )}

        {step === 'pin' && (
          <form onSubmit={handlePinNext} className="space-y-4">
            <h2 className="text-lg font-bold text-foreground">
              {t('firstStart.step1Title')}
            </h2>

            <div className="space-y-1.5">
              <FieldLabel htmlFor="first-start-pin" required>
                {t('firstStart.newPinLabel')}
              </FieldLabel>
              <Input
                id="first-start-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setPinError(null);
                }}
                placeholder="••••"
                className="text-xl tracking-[0.5em] text-center"
                autoFocus
              />
              <FieldHint>{t('hint.pinExample')}</FieldHint>
            </div>

            <div className="space-y-1.5">
              <FieldLabel htmlFor="first-start-pin-confirm" required>
                {t('firstStart.confirmPinLabel')}
              </FieldLabel>
              <Input
                id="first-start-pin-confirm"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setPinError(null);
                }}
                placeholder="••••"
                className="text-xl tracking-[0.5em] text-center"
              />
              <FieldError message={pinError} />
            </div>

            <div className="flex gap-2.5">
              <Button type="button" variant="outline" onClick={goBack}>
                {t('common.back')}
              </Button>
              <Button type="submit" size="lg" className="flex-1">
                {t('common.next')}
              </Button>
            </div>
          </form>
        )}

        {step === 'question' && (
          <form onSubmit={handleQuestionSave} className="space-y-4">
            <h2 className="text-lg font-bold text-foreground">
              {t('firstStart.step2Title')}
            </h2>

            <div className="space-y-1.5">
              <FieldLabel htmlFor="first-start-question" required>
                {t('firstStart.pickQuestion')}
              </FieldLabel>
              <select
                id="first-start-question"
                value={selectedQuestionId}
                onChange={(e) => setSelectedQuestionId(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-[18px] border border-input bg-white/80 dark:bg-card text-base text-foreground"
              >
                {SECURITY_QUESTIONS.map((q) => (
                  <option key={q.id} value={q.id}>
                    {lang === 'en' ? q.en : q.am}
                  </option>
                ))}
                <option value="custom">{t('settings.writeOwnQuestion')}</option>
              </select>
            </div>

            {selectedQuestionId === 'custom' && (
              <div className="space-y-1.5">
                <FieldLabel htmlFor="first-start-custom-q" required>
                  {t('settings.customQuestion')}
                </FieldLabel>
                <Input
                  id="first-start-custom-q"
                  type="text"
                  value={customQuestion}
                  onChange={(e) => {
                    setCustomQuestion(e.target.value);
                    setQuestionError(null);
                  }}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <FieldLabel htmlFor="first-start-answer" required>
                {t('settings.answer')}
              </FieldLabel>
              <Input
                id="first-start-answer"
                type="text"
                value={answer}
                onChange={(e) => {
                  setAnswer(e.target.value);
                  setQuestionError(null);
                }}
              />
            </div>

            {questionError && <SaveErrorBanner message={questionError} />}

            <div className="flex gap-2.5">
              <Button type="button" variant="outline" onClick={goBack}>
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
            <h2 className="text-lg font-bold text-foreground">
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
          settings={settings}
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
