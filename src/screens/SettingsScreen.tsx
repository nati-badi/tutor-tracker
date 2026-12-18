import { useState } from 'react';
import { EthiopianDatePicker } from '../components/EthiopianDatePicker';
import { RestoreBackupModal } from '../components/RestoreBackupModal';
import type {
  GradePrice,
  Session,
  Settings,
  StudentGrade,
  Subject,
  ThemeMode,
} from '../db/types';
import type { BackupPayload } from '../logic/backup';
import { formatEthiopianDate, getTodayGregorian } from '../logic/dates';
import { birrToSantim, formatBirr, type DueRule } from '../logic/money';
import {
  SECURITY_QUESTIONS,
  generateSalt,
  hashSecret,
  isValidPin,
  normalizeSecurityAnswer,
  verifySecret,
} from '../logic/security';
import {
  canDeleteGradePrice,
  groupGradePrices,
} from '../logic/settingsRules';

interface SettingsScreenProps {
  gradePrices: GradePrice[];
  studentGrades: StudentGrade[];
  sessions: Session[];
  subjects: Subject[];
  settings: Settings;
  seeding: boolean;
  onAddGradePrice: (price: GradePrice) => Promise<void>;
  onDeleteGradePrice: (priceId: string) => Promise<void>;
  onAddSubject: (name: string) => Promise<void>;
  onRenameSubject: (subjectId: string, name: string) => Promise<void>;
  onToggleSubjectActive: (subjectId: string, active: boolean) => Promise<void>;
  onUpdateSettings: (patch: Partial<Settings>) => Promise<void>;
  onLoadDemoData: () => Promise<void>;
  onBackupNow: () => Promise<'shared' | 'downloaded' | 'cancelled'>;
  onRestoreBackup: (payload: BackupPayload) => Promise<void>;
  onEraseAllData: () => Promise<void>;
  onLockNow: () => void;
}

export function SettingsScreen({
  gradePrices,
  studentGrades,
  sessions,
  subjects,
  settings,
  seeding,
  onAddGradePrice,
  onDeleteGradePrice,
  onAddSubject,
  onRenameSubject,
  onToggleSubjectActive,
  onUpdateSettings,
  onLoadDemoData,
  onBackupNow,
  onRestoreBackup,
  onEraseAllData,
  onLockNow,
}: SettingsScreenProps) {
  const today = getTodayGregorian();

  // Add grade price form
  const [newPriceGrade, setNewPriceGrade] = useState('11');
  const [newPriceBirr, setNewPriceBirr] = useState('');
  const [newPriceFromDate, setNewPriceFromDate] = useState(today);
  const [confirmDeletePriceId, setConfirmDeletePriceId] = useState<string | null>(
    null,
  );

  // Subject form
  const [newSubjectName, setNewSubjectName] = useState('');
  const [showHiddenSubjects, setShowHiddenSubjects] = useState(false);
  const [renamingSubjectId, setRenamingSubjectId] = useState<string | null>(null);
  const [renamingValue, setRenamingValue] = useState('');

  // Defaults form
  const [defaultCycleHours, setDefaultCycleHours] = useState(
    String(settings.defaultCycleHours),
  );
  const [defaultMonthDays, setDefaultMonthDays] = useState(
    String(settings.defaultMonthDays),
  );
  const [defaultExpectedHours, setDefaultExpectedHours] = useState(
    String(settings.defaultExpectedHours),
  );
  const [defaultDueRule, setDefaultDueRule] = useState<DueRule>(
    settings.defaultDueRule,
  );
  const [backupEveryDays, setBackupEveryDays] = useState(
    String(settings.backupEveryDays),
  );
  const [defaultsSaved, setDefaultsSaved] = useState(false);

  // Backup & restore state
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);

  // Change PIN state
  const [showChangePin, setShowChangePin] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);

  // Change security question state
  const [showChangeQuestion, setShowChangeQuestion] = useState(false);
  const [qCurrentPin, setQCurrentPin] = useState('');
  const [qSelectedId, setQSelectedId] = useState(SECURITY_QUESTIONS[0].id);
  const [qCustom, setQCustom] = useState('');
  const [qAnswer, setQAnswer] = useState('');
  const [qMsg, setQMsg] = useState<string | null>(null);

  async function handleBackupClick() {
    setBackupStatus(null);
    const result = await onBackupNow();
    if (result === 'shared') {
      setBackupStatus('ምትኬ ተጋርቷል ✓ / Backup shared');
    } else if (result === 'downloaded') {
      setBackupStatus('ምትኬ ወደ ስልኩ ተቀምጧል ✓ / Backup downloaded');
    } else {
      setBackupStatus('ምትኬ ተሰርዟል / Backup cancelled');
    }
  }

  async function handleChangePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPinMsg(null);
    if (!settings.pinHash || !settings.pinSalt) return;
    const validCurrent = await verifySecret(
      currentPin,
      settings.pinSalt,
      settings.pinHash,
    );
    if (!validCurrent) {
      setPinMsg('የአሁኑ ፒን የተሳሳተ ነው / Current PIN is wrong');
      return;
    }
    if (!isValidPin(newPin)) {
      setPinMsg('አዲሱ ፒን 4 አሃዝ መሆን አለበት / New PIN must be 4 digits');
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinMsg('ሁለቱ አዲስ ፒኖች አይመሳሰሉም / New PINs do not match');
      return;
    }
    const salt = generateSalt();
    const hash = await hashSecret(newPin, salt);
    await onUpdateSettings({ pinHash: hash, pinSalt: salt });
    setCurrentPin('');
    setNewPin('');
    setConfirmNewPin('');
    setShowChangePin(false);
    setPinMsg('ፒን ተቀይሯል ✓ / PIN updated');
  }

  async function handleChangeQuestionSubmit(e: React.FormEvent) {
    e.preventDefault();
    setQMsg(null);
    if (!settings.pinHash || !settings.pinSalt) return;
    const validCurrent = await verifySecret(
      qCurrentPin,
      settings.pinSalt,
      settings.pinHash,
    );
    if (!validCurrent) {
      setQMsg('ፒንዎ የተሳሳተ ነው / Current PIN is wrong');
      return;
    }
    const questionText =
      qSelectedId === 'custom'
        ? qCustom.trim()
        : (SECURITY_QUESTIONS.find((q) => q.id === qSelectedId)?.am ??
          SECURITY_QUESTIONS[0].am);
    const normalized = normalizeSecurityAnswer(qAnswer);
    if (!questionText || !normalized) {
      setQMsg('ጥያቄ እና መልስ ያስገቡ / Enter question and answer');
      return;
    }
    const salt = generateSalt();
    const hash = await hashSecret(normalized, salt);
    await onUpdateSettings({
      securityQuestion: questionText,
      securityAnswerHash: hash,
      securityAnswerSalt: salt,
    });
    setQCurrentPin('');
    setQAnswer('');
    setQCustom('');
    setShowChangeQuestion(false);
    setQMsg('የደህንነት ጥያቄ ተቀይሯል ✓ / Security question updated');
  }

  const priceGroups = groupGradePrices(gradePrices, today);
  const visibleSubjects = subjects.filter((s) => showHiddenSubjects || s.active);

  async function handleSubmitGradePrice(e: React.FormEvent) {
    e.preventDefault();
    const gradeNum = Number(newPriceGrade);
    const birrNum = Number(newPriceBirr);
    if (!Number.isInteger(gradeNum) || gradeNum < 1) return;
    if (!Number.isFinite(birrNum) || birrNum <= 0) return;

    await onAddGradePrice({
      id: crypto.randomUUID(),
      grade: gradeNum,
      fromDate: newPriceFromDate,
      pricePerHour: birrToSantim(birrNum),
    });
    setNewPriceBirr('');
  }

  async function handleSubmitSubject(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;
    await onAddSubject(trimmed);
    setNewSubjectName('');
  }

  async function handleSaveRename(subjectId: string) {
    const trimmed = renamingValue.trim();
    if (!trimmed) return;
    await onRenameSubject(subjectId, trimmed);
    setRenamingSubjectId(null);
    setRenamingValue('');
  }

  async function handleSaveDefaults(e: React.FormEvent) {
    e.preventDefault();
    await onUpdateSettings({
      defaultCycleHours: Math.max(1, Number(defaultCycleHours) || 12),
      defaultMonthDays: Math.max(1, Number(defaultMonthDays) || 30),
      defaultExpectedHours: Math.max(1, Number(defaultExpectedHours) || 12),
      defaultDueRule,
      backupEveryDays: Math.max(0, Number(backupEveryDays) || 0),
    });
    setDefaultsSaved(true);
    window.setTimeout(() => setDefaultsSaved(false), 2500);
  }

  return (
    <div className="space-y-5 pb-24">
      {/* 1. Grade Prices */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-4 shadow-sm">
        <div>
          <h2 className="text-[18px] font-bold text-[#1F3A3D]">የክፍል ዋጋዎች</h2>
          <p className="text-[12px] text-slate-500">
            Grade prices (changing a price never changes past sessions)
          </p>
        </div>

        {priceGroups.length > 0 && (
          <div className="space-y-3">
            {priceGroups.map((group) => (
              <div
                key={group.grade}
                className="rounded-xl border border-[#D1E5E6] p-3 bg-[#F8FBFB] space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[16px] font-bold text-[#1F3A3D]">
                    ክፍል {group.grade} · Grade {group.grade}
                  </span>
                  {group.currentPrice && (
                    <span className="px-2.5 py-1 rounded-lg bg-[#FEF3C7] text-[#92400E] text-sm font-bold">
                      {formatBirr(group.currentPrice.pricePerHour)} ብር/ሰዓት
                    </span>
                  )}
                </div>

                <ul className="space-y-1.5">
                  {group.history.map((entry) => {
                    const deletable = canDeleteGradePrice(
                      entry.id,
                      gradePrices,
                      studentGrades,
                      sessions,
                    );
                    const isConfirming = confirmDeletePriceId === entry.id;

                    return (
                      <li
                        key={entry.id}
                        className="flex items-center justify-between gap-2 text-xs bg-white rounded-lg px-2.5 py-2 border border-[#D1E5E6]"
                      >
                        <div>
                          <span className="font-semibold text-[#1E293B]">
                            {formatBirr(entry.pricePerHour)} ብር
                          </span>
                          <span className="text-slate-500 ml-2">
                            ከ {formatEthiopianDate(entry.fromDate)}
                          </span>
                        </div>

                        {deletable && (
                          <div className="flex items-center gap-1">
                            {isConfirming ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePriceId(null)}
                                  className="px-2 py-1 rounded bg-slate-100 text-slate-600 cursor-pointer"
                                >
                                  ተው
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteGradePrice(entry.id);
                                    setConfirmDeletePriceId(null);
                                  }}
                                  className="px-2 py-1 rounded bg-[#FEE2E2] text-[#991B1B] font-semibold cursor-pointer"
                                >
                                  ሰርዝ · Delete
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePriceId(entry.id)}
                                className="px-2 py-1 rounded text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                              >
                                ሰርዝ
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={handleSubmitGradePrice}
          className="pt-3 border-t border-[#D1E5E6] space-y-3"
        >
          <p className="text-sm font-semibold text-[#2C5357]">
            አዲስ ዋጋ ጨምር · Add new grade price
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                ክፍል · Grade
              </label>
              <select
                value={newPriceGrade}
                onChange={(e) => setNewPriceGrade(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm bg-white mt-1"
              >
                {[9, 10, 11, 12].map((g) => (
                  <option key={g} value={g}>
                    ክፍል {g} (Grade {g})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                ዋጋ (ብር/ሰዓት) · Birr/hr
              </label>
              <input
                type="number"
                required
                min="1"
                step="any"
                value={newPriceBirr}
                onChange={(e) => setNewPriceBirr(e.target.value)}
                placeholder="500"
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm mt-1"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1F3A3D] mb-1">
              የሚጀምርበት ቀን · Effective from
            </label>
            <EthiopianDatePicker
              value={newPriceFromDate}
              onChange={setNewPriceFromDate}
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#1F3A3D] text-white px-4 py-2 text-center cursor-pointer"
          >
            <span className="block text-[16px] font-semibold">ዋጋ አስቀምጥ</span>
            <span className="block text-[11px] text-[#D1E5E6]">Save grade price</span>
          </button>
        </form>
      </section>

      {/* 2. Subjects */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-bold text-[#1F3A3D]">የትምህርት ዓይነቶች</h2>
            <p className="text-[12px] text-slate-500">
              Subjects (hidden instead of deleted so old sessions keep their subject)
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={showHiddenSubjects}
            onChange={(e) => setShowHiddenSubjects(e.target.checked)}
            className="w-4 h-4 accent-[#1F3A3D]"
          />
          <span>የተደበቁ አሳይ · Show hidden</span>
        </label>

        <ul className="space-y-2">
          {visibleSubjects.map((subject) => {
            const isRenaming = renamingSubjectId === subject.id;
            return (
              <li
                key={subject.id}
                className={`flex items-center justify-between gap-2 rounded-xl border border-[#D1E5E6] px-3 py-2 bg-[#F8FBFB] ${
                  !subject.active ? 'opacity-65' : ''
                }`}
              >
                {isRenaming ? (
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={renamingValue}
                      onChange={(e) => setRenamingValue(e.target.value)}
                      className="flex-1 min-h-[40px] rounded-lg border border-[#D1E5E6] px-2.5 text-sm bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveRename(subject.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#1F3A3D] text-white text-xs font-semibold cursor-pointer"
                    >
                      አስቀምጥ
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingSubjectId(null)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs text-slate-600 cursor-pointer"
                    >
                      ተው
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="text-[15px] font-semibold text-[#1F3A3D]">
                      {subject.name}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingSubjectId(subject.id);
                          setRenamingValue(subject.name);
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs font-semibold text-[#1F3A3D] cursor-pointer"
                      >
                        ስም ቀይር · Rename
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onToggleSubjectActive(subject.id, !subject.active)
                        }
                        className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs text-slate-600 cursor-pointer"
                      >
                        {subject.active ? 'ደብቅ · Hide' : 'መልስ · Show'}
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>

        <form onSubmit={handleSubmitSubject} className="flex gap-2">
          <input
            type="text"
            value={newSubjectName}
            onChange={(e) => setNewSubjectName(e.target.value)}
            placeholder="አዲስ ትምህርት / New subject"
            className="flex-1 min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
          />
          <button
            type="submit"
            className="min-h-[48px] px-4 rounded-xl bg-[#2C5357] text-white text-sm font-semibold shrink-0 cursor-pointer"
          >
            + ጨምር · Add
          </button>
        </form>
      </section>

      {/* 3. Theme */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
        <div>
          <h2 className="text-[18px] font-bold text-[#1F3A3D]">ገጽታ</h2>
          <p className="text-[12px] text-slate-500">Theme</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'light', am: 'ብርሃን', en: 'Light' },
              { id: 'dark', am: 'ጨለማ', en: 'Dark' },
              { id: 'auto', am: 'ራስ-ሰር', en: 'Auto' },
            ] as const satisfies ReadonlyArray<{ id: ThemeMode; am: string; en: string }>
          ).map((opt) => {
            const selected = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ theme: opt.id })}
                className={`min-h-[48px] rounded-xl border px-2 py-2 text-center cursor-pointer ${
                  selected
                    ? 'bg-[#1F3A3D] text-white border-[#1F3A3D]'
                    : 'bg-white text-[#1E293B] border-[#D1E5E6]'
                }`}
              >
                <span className="block text-[15px] font-semibold">{opt.am}</span>
                <span
                  className={`block text-[11px] ${
                    selected ? 'text-[#D1E5E6]' : 'text-slate-500'
                  }`}
                >
                  {opt.en}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Defaults */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-4 shadow-sm">
        <div>
          <h2 className="text-[18px] font-bold text-[#1F3A3D]">ነባሪ ቅንብሮች</h2>
          <p className="text-[12px] text-slate-500">
            Default settings for new families and students
          </p>
        </div>

        <form onSubmit={handleSaveDefaults} className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                የዑደት ሰዓት
              </label>
              <p className="text-[10px] text-slate-500 mb-1">Cycle hrs</p>
              <input
                type="number"
                min="1"
                step="0.5"
                value={defaultCycleHours}
                onChange={(e) => setDefaultCycleHours(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                የወር ቀናት
              </label>
              <p className="text-[10px] text-slate-500 mb-1">Month days</p>
              <input
                type="number"
                min="1"
                value={defaultMonthDays}
                onChange={(e) => setDefaultMonthDays(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                የሚጠበቅ ሰዓት
              </label>
              <p className="text-[10px] text-slate-500 mb-1">Expected hrs</p>
              <input
                type="number"
                min="1"
                step="0.5"
                value={defaultExpectedHours}
                onChange={(e) => setDefaultExpectedHours(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                የክፍያ ህግ · Due rule
              </label>
              <select
                value={defaultDueRule}
                onChange={(e) => setDefaultDueRule(e.target.value as DueRule)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2.5 text-sm bg-white mt-1"
              >
                <option value="all">ሁሉም ሲጨርሱ (All)</option>
                <option value="any">አንዱ ሲጨርስ (Any)</option>
                <option value="familyHours">የቤተሰብ ሰዓት (Family hrs)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                የምትኬ ቀናት · Backup days
              </label>
              <input
                type="number"
                min="0"
                value={backupEveryDays}
                onChange={(e) => setBackupEveryDays(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2.5 text-sm mt-1"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#2C5357] text-white px-4 py-2 text-center cursor-pointer"
          >
            <span className="block text-[16px] font-semibold">
              {defaultsSaved ? 'ተቀምጧል ✓' : 'ነባሪዎችን አስቀምጥ'}
            </span>
            <span className="block text-[11px] text-[#D1E5E6]">
              {defaultsSaved ? 'Saved' : 'Save defaults'}
            </span>
          </button>
        </form>
      </section>

      {/* 5. Backup & Restore */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
        <div>
          <h2 className="text-[18px] font-bold text-[#1F3A3D]">ምትኬ እና መመለስ</h2>
          <p className="text-[12px] text-slate-500">Backup and restore</p>
        </div>

        {settings.lastBackupAt && (
          <p className="text-xs text-slate-500">
            የመጨረሻው ምትኬ · Last backup:{' '}
            {formatEthiopianDate(settings.lastBackupAt.slice(0, 10))} (
            {settings.lastBackupAt.slice(0, 10)})
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleBackupClick()}
            className="min-h-[48px] rounded-xl bg-[#1F3A3D] text-white px-4 py-2.5 text-center cursor-pointer"
          >
            <span className="block text-[16px] font-semibold leading-tight">
              አሁን ምትኬ ያዝ
            </span>
            <span className="block text-[11px] text-[#D1E5E6]">Back up now</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRestoreModal(true)}
            className="min-h-[48px] rounded-xl bg-[#2C5357] text-white px-4 py-2.5 text-center cursor-pointer"
          >
            <span className="block text-[16px] font-semibold leading-tight">
              መረጃ መልስ
            </span>
            <span className="block text-[11px] text-[#D1E5E6]">
              Restore from backup
            </span>
          </button>
        </div>

        {backupStatus && (
          <p className="text-xs font-semibold text-[#065F46] bg-[#D1FAE5] rounded-xl px-3 py-2">
            {backupStatus}
          </p>
        )}
      </section>

      {/* 6. PIN & Security */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
        <div>
          <h2 className="text-[18px] font-bold text-[#1F3A3D]">ፒን እና ደህንነት</h2>
          <p className="text-[12px] text-slate-500">PIN lock and security question</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setShowChangePin((v) => !v);
              setPinMsg(null);
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D1E5E6] text-sm font-semibold text-[#1F3A3D] cursor-pointer"
          >
            ፒን ቀይር · Change PIN
          </button>
          <button
            type="button"
            onClick={() => {
              setShowChangeQuestion((v) => !v);
              setQMsg(null);
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D1E5E6] text-sm font-semibold text-[#1F3A3D] cursor-pointer"
          >
            የደህንነት ጥያቄ · Security question
          </button>
          <button
            type="button"
            onClick={onLockNow}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#EBF3F3] text-sm font-semibold text-[#1F3A3D] cursor-pointer"
          >
            አሁን ቆልፍ · Lock now
          </button>
        </div>

        {pinMsg && (
          <p className="text-xs font-semibold text-[#1F3A3D] bg-[#EBF3F3] rounded-xl px-3 py-2">
            {pinMsg}
          </p>
        )}

        {showChangePin && (
          <form onSubmit={handleChangePinSubmit} className="space-y-2.5 pt-1">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={currentPin}
              onChange={(e) =>
                setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="የአሁኑ ፒን · Current PIN"
              className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) =>
                setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="አዲስ ፒን (4 አሃዝ) · New 4-digit PIN"
              className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={confirmNewPin}
              onChange={(e) =>
                setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="አዲስ ፒን በድጋሚ · Confirm new PIN"
              className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm"
            />
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#1F3A3D] text-white text-sm font-semibold cursor-pointer"
            >
              ፒን አስቀምጥ · Save PIN
            </button>
          </form>
        )}

        {qMsg && (
          <p className="text-xs font-semibold text-[#1F3A3D] bg-[#EBF3F3] rounded-xl px-3 py-2">
            {qMsg}
          </p>
        )}

        {showChangeQuestion && (
          <form onSubmit={handleChangeQuestionSubmit} className="space-y-2.5 pt-1">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={qCurrentPin}
              onChange={(e) =>
                setQCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="የአሁኑ ፒን · Current PIN"
              className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm"
            />
            <select
              value={qSelectedId}
              onChange={(e) => setQSelectedId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm bg-white"
            >
              {SECURITY_QUESTIONS.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.am} ({q.en})
                </option>
              ))}
              <option value="custom">የራሴን ጥያቄ እጽፋለሁ (Write my own)</option>
            </select>
            {qSelectedId === 'custom' && (
              <input
                type="text"
                value={qCustom}
                onChange={(e) => setQCustom(e.target.value)}
                placeholder="የራስዎ ጥያቄ · Your custom question"
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm"
              />
            )}
            <input
              type="text"
              value={qAnswer}
              onChange={(e) => setQAnswer(e.target.value)}
              placeholder="መልስ · Answer"
              className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm"
            />
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#1F3A3D] text-white text-sm font-semibold cursor-pointer"
            >
              ጥያቄ አስቀምጥ · Save security question
            </button>
          </form>
        )}
      </section>

      {/* 7. Demo Data & Erase */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
        <div>
          <h2 className="text-[18px] font-bold text-[#1F3A3D]">የሙከራ መረጃ እና ማጥፋት</h2>
          <p className="text-[12px] text-slate-500">Demo data & erase</p>
        </div>
        <button
          type="button"
          onClick={onLoadDemoData}
          disabled={seeding}
          className="w-full min-h-[52px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center active:opacity-90 disabled:opacity-60 cursor-pointer"
        >
          <span className="block text-[18px] font-semibold leading-tight">
            {seeding ? 'በመጫን ላይ...' : 'የሙከራ መረጃ ጫን'}
          </span>
          <span className="block text-[12px] text-[#D1E5E6] mt-0.5">
            {seeding ? 'Loading...' : 'Load demo data'}
          </span>
        </button>

        {!confirmErase ? (
          <button
            type="button"
            onClick={() => setConfirmErase(true)}
            className="w-full min-h-[48px] rounded-xl border border-[#FCA5A5] text-[#991B1B] font-semibold text-sm cursor-pointer"
          >
            ሁሉንም መረጃ አጥፋ · Erase all data
          </button>
        ) : (
          <div className="rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] p-3 space-y-2">
            <p className="text-sm font-semibold text-[#991B1B]">
              እርግጠኛ ነዎት? ሁሉም መረጃ እና ፒን ይጠፋል።
              <span className="block text-xs font-normal">
                Are you sure? All data and your PIN will be erased.
              </span>
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmErase(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-white border border-[#D1E5E6] text-sm font-semibold cursor-pointer"
              >
                ተወው · Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmErase(false);
                  void onEraseAllData();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
              >
                አዎ አጥፋ · Erase
              </button>
            </div>
          </div>
        )}
      </section>

      {showRestoreModal && (
        <RestoreBackupModal
          onConfirmRestore={onRestoreBackup}
          onClose={() => setShowRestoreModal(false)}
        />
      )}
    </div>
  );
}
