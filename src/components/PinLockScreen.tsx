import { useEffect, useState } from 'react';
import type { Settings } from '../db/types';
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
            ? `ብዙ የተሳሳቱ ሙከራዎች። ${lockSecs} ሰከንድ ይጠብቁ / Too many tries. Wait ${lockSecs}s.`
            : 'የተሳሳተ ፒን / Wrong PIN',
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
      setError('የደህንነት ጥያቄ አልተዘጋጀም / No security question set');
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
        setError('መልሱ ትክክል አይደለም / Incorrect answer');
      }
    } finally {
      setChecking(false);
    }
  }

  async function handleSaveNewPin(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidPin(newPin)) {
      setError('4 አሃዝ ቁጥር ያስገቡ / Enter 4 digits');
      return;
    }
    if (newPin !== confirmNewPin) {
      setError('ሁለቱ ፒኖች አይመሳሰሉም / PINs do not match');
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
    <div className="min-h-screen bg-[#EBF3F3] text-[#1E293B] flex flex-col justify-center p-4">
      <div className="max-w-sm w-full mx-auto rounded-2xl bg-white border border-[#D1E5E6] p-6 shadow-sm space-y-5">
        <div className="text-center space-y-1">
          <h1 className="text-[20px] font-bold text-[#1F3A3D]">Tutor Tracker</h1>
          <p className="text-[12px] text-slate-500">የትምህርት መከታተያ</p>
        </div>

        {mode === 'pin' && (
          <div className="space-y-5">
            <div className="text-center">
              <h2 className="text-[18px] font-bold text-[#1F3A3D]">
                ፒንዎን ያስገቡ
              </h2>
              <p className="text-[12px] text-slate-500">Enter your 4-digit PIN</p>
            </div>

            {/* 4 PIN dots */}
            <div className="flex justify-center gap-4 py-1">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`w-4 h-4 rounded-full border-2 transition-colors ${
                    i < pin.length
                      ? 'bg-[#1F3A3D] border-[#1F3A3D]'
                      : 'border-[#2C5357] bg-transparent'
                  }`}
                />
              ))}
            </div>

            {remainingSeconds > 0 && (
              <div className="rounded-xl bg-[#FEE2E2] text-[#991B1B] px-3 py-2 text-center text-sm font-semibold">
                እባክዎ {remainingSeconds} ሰከንድ ይጠብቁ
                <span className="block text-xs font-normal">
                  Please wait {remainingSeconds} seconds
                </span>
              </div>
            )}

            {error && remainingSeconds === 0 && (
              <div className="rounded-xl bg-[#FEE2E2] text-[#991B1B] px-3 py-2 text-center text-sm">
                {error}
              </div>
            )}

            {/* Numeric keypad */}
            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={remainingSeconds > 0 || checking}
                  onClick={() => handleDigit(d)}
                  className="min-h-[56px] rounded-xl bg-[#EBF3F3] text-[#1F3A3D] text-2xl font-bold disabled:opacity-40 cursor-pointer active:bg-[#D1E5E6]"
                >
                  {d}
                </button>
              ))}
              <div />
              <button
                type="button"
                disabled={remainingSeconds > 0 || checking}
                onClick={() => handleDigit('0')}
                className="min-h-[56px] rounded-xl bg-[#EBF3F3] text-[#1F3A3D] text-2xl font-bold disabled:opacity-40 cursor-pointer active:bg-[#D1E5E6]"
              >
                0
              </button>
              <button
                type="button"
                disabled={checking || pin.length === 0}
                onClick={handleBackspace}
                className="min-h-[56px] rounded-xl border border-[#D1E5E6] text-[#1E293B] text-lg font-semibold disabled:opacity-40 cursor-pointer"
              >
                ⌫
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode('forgot');
              }}
              className="w-full min-h-[44px] text-sm font-semibold text-[#2C5357] cursor-pointer"
            >
              ፒን ረሳሁ? · Forgot PIN?
            </button>
          </div>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleVerifyAnswer} className="space-y-4">
            <div>
              <h2 className="text-[18px] font-bold text-[#1F3A3D]">
                የደህንነት ጥያቄ
              </h2>
              <p className="text-[12px] text-slate-500">
                Answer your security question to set a new PIN
              </p>
            </div>

            <div className="rounded-xl bg-[#EBF3F3] p-3 text-base font-semibold text-[#1F3A3D]">
              {settings.securityQuestion ?? 'No security question saved'}
            </div>

            <label className="block space-y-1">
              <span className="block text-[16px] font-semibold">መልስዎ</span>
              <span className="block text-[12px] text-slate-500">
                Your answer
              </span>
              <input
                type="text"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1E5E6] text-base"
                autoFocus
              />
            </label>

            {error && (
              <p className="text-sm text-[#991B1B] bg-[#FEE2E2] rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('pin');
                }}
                className="min-h-[48px] px-4 rounded-xl border border-[#D1E5E6] font-semibold cursor-pointer"
              >
                ተመለስ · Back
              </button>
              <button
                type="submit"
                disabled={checking}
                className="flex-1 min-h-[48px] rounded-xl bg-[#1F3A3D] text-white font-semibold cursor-pointer"
              >
                አረጋግጥ · Verify
              </button>
            </div>

            <div className="pt-2 border-t border-[#D1E5E6] text-center">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('erase');
                }}
                className="text-xs text-[#991B1B] font-semibold cursor-pointer"
              >
                መልሱንም ረሳሁ (መረጃ ሁሉ አጥፋ) · Forgot answer too (Erase data)
              </button>
            </div>
          </form>
        )}

        {mode === 'new_pin' && (
          <form onSubmit={handleSaveNewPin} className="space-y-4">
            <div>
              <h2 className="text-[18px] font-bold text-[#1F3A3D]">
                አዲስ ፒን ያዘጋጁ
              </h2>
              <p className="text-[12px] text-slate-500">
                Set a new 4-digit PIN. Your data is safe.
              </p>
            </div>

            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) =>
                setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="አዲስ ፒን · New PIN"
              className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1E5E6] text-center text-lg tracking-[0.3em]"
              autoFocus
            />

            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={confirmNewPin}
              onChange={(e) =>
                setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="በድጋሚ · Confirm PIN"
              className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1E5E6] text-center text-lg tracking-[0.3em]"
            />

            {error && (
              <p className="text-sm text-[#991B1B] bg-[#FEE2E2] rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={checking}
              className="w-full min-h-[48px] rounded-xl bg-[#1F3A3D] text-white font-semibold cursor-pointer"
            >
              አዲስ ፒን አስቀምጥ · Save new PIN
            </button>
          </form>
        )}

        {mode === 'erase' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-[18px] font-bold text-[#991B1B]">
                ሁሉንም መረጃ ያጥፉ?
              </h2>
              <p className="text-[12px] text-slate-600">
                This erases all families, students, sessions, payments, and your PIN on this phone. You can restore from a backup file afterward.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('forgot')}
                className="flex-1 min-h-[48px] rounded-xl border border-[#D1E5E6] font-semibold cursor-pointer"
              >
                ተወው · Cancel
              </button>
              <button
                type="button"
                onClick={() => void onEraseAllData()}
                className="flex-1 min-h-[48px] rounded-xl bg-[#991B1B] text-white font-semibold cursor-pointer"
              >
                ሁሉንም አጥፋ · Erase
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
