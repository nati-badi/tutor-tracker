import { useState } from 'react';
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
      setPinError('4 አሃዝ ቁጥር ብቻ ያስገቡ / Enter exactly 4 digits');
      return;
    }
    if (pin !== confirmPin) {
      setPinError('ሁለቱ ፒኖች አይመሳሰሉም / PINs do not match');
      return;
    }
    setPinError(null);
    setStep('question');
  }

  async function handleQuestionSave(e: React.FormEvent) {
    e.preventDefault();
    const questionText =
      selectedQuestionId === 'custom'
        ? customQuestion.trim()
        : (SECURITY_QUESTIONS.find((q) => q.id === selectedQuestionId)?.am ??
          SECURITY_QUESTIONS[0].am);

    if (!questionText) {
      setQuestionError('ጥያቄ ይጻፉ / Please write a question');
      return;
    }
    const normalized = normalizeSecurityAnswer(answer);
    if (!normalized) {
      setQuestionError('መልስ ያስገቡ / Please enter an answer');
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
        <div className="text-center space-y-1">
          <h1 className="text-[22px] font-bold text-[#1F3A3D]">
            Tutor Tracker
          </h1>
          <p className="text-[12px] text-slate-500">
            የትምህርት መከታተያ · First-time setup
          </p>
        </div>

        {step === 'pin' && (
          <form onSubmit={handlePinNext} className="space-y-4">
            <div>
              <h2 className="text-[18px] font-bold text-[#1F3A3D]">
                1. ባለ 4 አሃዝ ፒን ያዘጋጁ
              </h2>
              <p className="text-[12px] text-slate-500">
                Set a 4-digit PIN to lock the app
              </p>
            </div>

            <label className="block space-y-1">
              <span className="block text-[16px] font-semibold">
                አዲስ ፒን (4 አሃዝ)
              </span>
              <span className="block text-[12px] text-slate-500">
                New 4-digit PIN
              </span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#D1E5E6] text-xl tracking-[0.5em] text-center"
                autoFocus
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-[16px] font-semibold">
                ፒንዎን በድጋሚ ያስገቡ
              </span>
              <span className="block text-[12px] text-slate-500">
                Confirm 4-digit PIN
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
              ቀጥል · Next
            </button>
          </form>
        )}

        {step === 'question' && (
          <form onSubmit={handleQuestionSave} className="space-y-4">
            <div>
              <h2 className="text-[18px] font-bold text-[#1F3A3D]">
                2. የደህንነት ጥያቄ ያዘጋጁ
              </h2>
              <p className="text-[12px] text-slate-500">
                Security question (used if you forget your PIN)
              </p>
            </div>

            <label className="block space-y-1">
              <span className="block text-[16px] font-semibold">
                ጥያቄ ይምረጡ
              </span>
              <span className="block text-[12px] text-slate-500">
                Pick a question or write your own
              </span>
              <select
                value={selectedQuestionId}
                onChange={(e) => setSelectedQuestionId(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1E5E6] bg-white text-base"
              >
                {SECURITY_QUESTIONS.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.am} ({q.en})
                  </option>
                ))}
                <option value="custom">
                  የራሴን ጥያቄ እጽፋለሁ (Write my own)
                </option>
              </select>
            </label>

            {selectedQuestionId === 'custom' && (
              <label className="block space-y-1">
                <span className="block text-[16px] font-semibold">
                  የራስዎ ጥያቄ
                </span>
                <span className="block text-[12px] text-slate-500">
                  Your custom question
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
              <span className="block text-[16px] font-semibold">መልስ</span>
              <span className="block text-[12px] text-slate-500">
                Answer (capital letters and extra spaces are ignored)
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
                ተመለስ · Back
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 min-h-[48px] rounded-xl bg-[#1F3A3D] text-white font-semibold text-base disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'በማስቀመጥ ላይ...' : 'አስቀምጥ · Save'}
              </button>
            </div>
          </form>
        )}

        {step === 'start_data' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-[18px] font-bold text-[#1F3A3D]">
                3. እንዴት መጀመር ይፈልጋሉ?
              </h2>
              <p className="text-[12px] text-slate-500">
                Restore a backup or add your first family
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowRestoreModal(true)}
              className="w-full min-h-[56px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-left cursor-pointer"
            >
              <div className="text-[16px] font-bold">
                መረጃ ከፋይል መልስ (Restore)
              </div>
              <div className="text-[12px] text-[#D1E5E6]">
                Restore from a backup file
              </div>
            </button>

            <button
              type="button"
              onClick={onFinishToAddFamily}
              className="w-full min-h-[56px] rounded-xl bg-[#2C5357] text-white px-4 py-3 text-left cursor-pointer"
            >
              <div className="text-[16px] font-bold">
                የመጀመሪያውን ቤተሰብ ጨምር
              </div>
              <div className="text-[12px] text-[#D1E5E6]">
                Add your first family
              </div>
            </button>

            <button
              type="button"
              onClick={onFinishToHome}
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] text-[#1E293B] font-semibold text-sm cursor-pointer"
            >
              ወደ መነሻ ሂድ · Go to Home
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
