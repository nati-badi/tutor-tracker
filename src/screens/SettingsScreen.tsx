import { useState } from 'react';
import { RestoreBackupModal } from '../components/RestoreBackupModal';
import type {
  Grade,
  GradePrice,
  Language,
  Session,
  Settings,
  StudentGrade,
  Subject,
  ThemeMode,
} from '../db/types';
import { getLocalizedName, useI18n } from '../i18n';
import type { BackupPayload } from '../logic/backup';
import { formatEthiopianDate, getTodayGregorian } from '../logic/dates';
import {
  birrToSantim,
  formatBirr,
  santimToBirr,
  type DueRule,
} from '../logic/money';
import {
  SECURITY_QUESTIONS,
  generateSalt,
  hashSecret,
  isValidPin,
  normalizeSecurityAnswer,
  verifySecret,
} from '../logic/security';
import {
  canDeleteGrade,
  getCurrentGradePrice,
  sortGrades,
} from '../logic/settingsRules';

type SettingsSubScreen = 'main' | 'grades' | 'subjects';

interface SettingsScreenProps {
  grades: Grade[];
  gradePrices: GradePrice[];
  studentGrades: StudentGrade[];
  sessions: Session[];
  subjects: Subject[];
  settings: Settings;
  seeding: boolean;
  onAddGrade: (input: {
    nameAm: string;
    nameEn?: string;
    initialPriceSantim?: number;
  }) => Promise<void>;
  onRenameGrade: (gradeId: string, nameAm: string, nameEn?: string) => Promise<void>;
  onReorderGrade: (gradeId: string, direction: 'up' | 'down') => Promise<void>;
  onToggleGradeActive: (gradeId: string, active: boolean) => Promise<void>;
  onDeleteGrade: (gradeId: string) => Promise<void>;
  onSetGradePrice: (gradeId: string, pricePerHourSantim: number) => Promise<void>;
  onAddSubject: (nameAm: string, nameEn?: string) => Promise<void>;
  onRenameSubject: (subjectId: string, nameAm: string, nameEn?: string) => Promise<void>;
  onToggleSubjectActive: (subjectId: string, active: boolean) => Promise<void>;
  onUpdateSettings: (patch: Partial<Settings>) => Promise<void>;
  onLoadDemoData: () => Promise<void>;
  onBackupNow: () => Promise<'shared' | 'downloaded' | 'cancelled'>;
  onRestoreBackup: (payload: BackupPayload) => Promise<void>;
  onEraseAllData: () => Promise<void>;
  onLockNow: () => void;
}

export function SettingsScreen({
  grades,
  gradePrices,
  studentGrades,
  sessions,
  subjects,
  settings,
  seeding,
  onAddGrade,
  onRenameGrade,
  onReorderGrade,
  onToggleGradeActive,
  onDeleteGrade,
  onSetGradePrice,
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
  const { lang, t } = useI18n();
  const today = getTodayGregorian();
  const [subScreen, setSubScreen] = useState<SettingsSubScreen>('main');

  // Grades sub-screen state
  const [showHiddenGrades, setShowHiddenGrades] = useState(false);
  const [newGradeNameAm, setNewGradeNameAm] = useState('');
  const [newGradeNameEn, setNewGradeNameEn] = useState('');
  const [newGradePriceBirr, setNewGradePriceBirr] = useState('');
  const [renamingGradeId, setRenamingGradeId] = useState<string | null>(null);
  const [renameGradeAm, setRenameGradeAm] = useState('');
  const [renameGradeEn, setRenameGradeEn] = useState('');
  const [editingPriceGradeId, setEditingPriceGradeId] = useState<string | null>(null);
  const [editPriceBirr, setEditPriceBirr] = useState('');
  const [confirmDeleteGradeId, setConfirmDeleteGradeId] = useState<string | null>(null);

  // Subjects sub-screen state
  const [newSubjectNameAm, setNewSubjectNameAm] = useState('');
  const [newSubjectNameEn, setNewSubjectNameEn] = useState('');
  const [showHiddenSubjects, setShowHiddenSubjects] = useState(false);
  const [renamingSubjectId, setRenamingSubjectId] = useState<string | null>(null);
  const [renameSubjectAm, setRenameSubjectAm] = useState('');
  const [renameSubjectEn, setRenameSubjectEn] = useState('');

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
      setBackupStatus(t('settings.backupShared'));
    } else if (result === 'downloaded') {
      setBackupStatus(t('settings.backupDownloaded'));
    } else {
      setBackupStatus(t('settings.backupCancelled'));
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
      setPinMsg(t('settings.wrongCurrentPin'));
      return;
    }
    if (!isValidPin(newPin)) {
      setPinMsg(t('settings.pinMustBe4Digits'));
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinMsg(t('settings.pinsDoNotMatch'));
      return;
    }
    const salt = generateSalt();
    const hash = await hashSecret(newPin, salt);
    await onUpdateSettings({ pinHash: hash, pinSalt: salt });
    setCurrentPin('');
    setNewPin('');
    setConfirmNewPin('');
    setShowChangePin(false);
    setPinMsg(t('settings.pinUpdated'));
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
      setQMsg(t('settings.wrongCurrentPin'));
      return;
    }
    const matchedQuestion =
      SECURITY_QUESTIONS.find((q) => q.id === qSelectedId) ??
      SECURITY_QUESTIONS[0];
    const questionText =
      qSelectedId === 'custom'
        ? qCustom.trim()
        : lang === 'en'
          ? matchedQuestion.en
          : matchedQuestion.am;
    const normalized = normalizeSecurityAnswer(qAnswer);
    if (!questionText || !normalized) {
      setQMsg(t('settings.enterQuestionAndAnswer'));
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
    setQMsg(t('settings.questionUpdated'));
  }

  async function handleAddGradeSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nameAm = newGradeNameAm.trim();
    if (!nameAm) return;
    const nameEn = newGradeNameEn.trim() || undefined;
    const priceBirr = newGradePriceBirr.trim() ? Number(newGradePriceBirr) : NaN;
    const initialPriceSantim =
      Number.isFinite(priceBirr) && priceBirr > 0
        ? birrToSantim(priceBirr)
        : undefined;

    await onAddGrade({ nameAm, nameEn, initialPriceSantim });
    setNewGradeNameAm('');
    setNewGradeNameEn('');
    setNewGradePriceBirr('');
  }

  async function handleSaveGradeRename(gradeId: string) {
    const nameAm = renameGradeAm.trim();
    if (!nameAm) return;
    await onRenameGrade(gradeId, nameAm, renameGradeEn.trim() || undefined);
    setRenamingGradeId(null);
    setRenameGradeAm('');
    setRenameGradeEn('');
  }

  async function handleSaveGradePrice(gradeId: string) {
    const birr = Number(editPriceBirr);
    if (!Number.isFinite(birr) || birr <= 0) return;
    await onSetGradePrice(gradeId, birrToSantim(birr));
    setEditingPriceGradeId(null);
    setEditPriceBirr('');
  }

  async function handleSubmitSubject(e: React.FormEvent) {
    e.preventDefault();
    const nameAm = newSubjectNameAm.trim();
    if (!nameAm) return;
    await onAddSubject(nameAm, newSubjectNameEn.trim() || undefined);
    setNewSubjectNameAm('');
    setNewSubjectNameEn('');
  }

  async function handleSaveSubjectRename(subjectId: string) {
    const nameAm = renameSubjectAm.trim();
    if (!nameAm) return;
    await onRenameSubject(subjectId, nameAm, renameSubjectEn.trim() || undefined);
    setRenamingSubjectId(null);
    setRenameSubjectAm('');
    setRenameSubjectEn('');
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

  const orderedGrades = sortGrades(grades);
  const visibleGrades = orderedGrades.filter((g) => showHiddenGrades || g.active);
  const visibleSubjects = subjects.filter((s) => showHiddenSubjects || s.active);

  // Grades sub-screen
  if (subScreen === 'grades') {
    return (
      <div className="space-y-4 pb-24">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[20px] font-bold text-[#1F3A3D] leading-tight">
            {t('settings.gradesAndPrices')}
          </h2>
          <button
            type="button"
            onClick={() => setSubScreen('main')}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D1E5E6] bg-white text-sm font-semibold text-[#1F3A3D] cursor-pointer"
          >
            {t('common.back')}
          </button>
        </div>

        <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showHiddenGrades}
              onChange={(e) => setShowHiddenGrades(e.target.checked)}
              className="w-4 h-4 accent-[#1F3A3D]"
            />
            <span>{t('common.showHidden')}</span>
          </label>

          {visibleGrades.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">
              {t('settings.noGrades')}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {visibleGrades.map((grade) => {
                const currentPrice = getCurrentGradePrice(
                  gradePrices,
                  grade.id,
                  today,
                );
                const fullIndex = orderedGrades.findIndex(
                  (g) => g.id === grade.id,
                );
                const canMoveUp = fullIndex > 0;
                const canMoveDown =
                  fullIndex >= 0 && fullIndex < orderedGrades.length - 1;
                const deletable = canDeleteGrade(
                  grade.id,
                  studentGrades,
                  sessions,
                  gradePrices,
                );
                const isRenaming = renamingGradeId === grade.id;
                const isEditingPrice = editingPriceGradeId === grade.id;
                const isConfirmingDelete = confirmDeleteGradeId === grade.id;

                return (
                  <li
                    key={grade.id}
                    className={`rounded-xl border border-[#D1E5E6] p-3 bg-[#F8FBFB] space-y-2.5 ${
                      !grade.active ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[16px] font-bold text-[#1F3A3D] leading-tight">
                          {getLocalizedName(grade, lang)}
                        </span>
                        {!grade.active && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                            {t('common.hidden')}
                          </span>
                        )}
                      </div>

                      {currentPrice ? (
                        <span className="px-2.5 py-1 rounded-lg bg-[#FEF3C7] text-[#92400E] text-sm font-bold shrink-0">
                          {formatBirr(currentPrice.pricePerHour)}{' '}
                          {t('common.birrPerHour')}
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-xs shrink-0">
                          {t('settings.noPrice')}
                        </span>
                      )}
                    </div>

                    {isRenaming && (
                      <div className="space-y-2 pt-1 border-t border-[#D1E5E6]">
                        <input
                          type="text"
                          value={renameGradeAm}
                          onChange={(e) => setRenameGradeAm(e.target.value)}
                          placeholder={t('settings.amharicName')}
                          className="w-full min-h-[42px] rounded-lg border border-[#D1E5E6] px-3 text-sm bg-white"
                        />
                        <input
                          type="text"
                          value={renameGradeEn}
                          onChange={(e) => setRenameGradeEn(e.target.value)}
                          placeholder={t('settings.englishNameOptional')}
                          className="w-full min-h-[42px] rounded-lg border border-[#D1E5E6] px-3 text-sm bg-white"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSaveGradeRename(grade.id)}
                            className="min-h-[40px] px-3.5 rounded-lg bg-[#1F3A3D] text-white text-xs font-semibold cursor-pointer"
                          >
                            {t('common.save')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingGradeId(null)}
                            className="min-h-[40px] px-3 rounded-lg border border-[#D1E5E6] bg-white text-xs text-slate-600 cursor-pointer"
                          >
                            {t('common.cancel')}
                          </button>
                        </div>
                      </div>
                    )}

                    {isEditingPrice && (
                      <div className="space-y-2 pt-1 border-t border-[#D1E5E6]">
                        <label className="block text-xs font-semibold text-[#1F3A3D]">
                          {t('settings.newPriceLabel')}
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            value={editPriceBirr}
                            onChange={(e) => setEditPriceBirr(e.target.value)}
                            placeholder="500"
                            className="flex-1 min-h-[42px] rounded-lg border border-[#D1E5E6] px-3 text-sm bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveGradePrice(grade.id)}
                            className="min-h-[42px] px-3.5 rounded-lg bg-[#1F3A3D] text-white text-xs font-semibold cursor-pointer"
                          >
                            {t('common.save')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPriceGradeId(null)}
                            className="min-h-[42px] px-3 rounded-lg border border-[#D1E5E6] bg-white text-xs text-slate-600 cursor-pointer"
                          >
                            {t('common.cancel')}
                          </button>
                        </div>
                      </div>
                    )}

                    {isConfirmingDelete && (
                      <div className="rounded-lg bg-[#FEE2E2] p-2.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#991B1B]">
                          {t('settings.confirmDeleteGrade')}
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGradeId(null)}
                            className="min-h-[34px] px-2.5 rounded bg-white text-xs text-slate-600 cursor-pointer"
                          >
                            {t('common.cancel')}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteGrade(grade.id);
                              setConfirmDeleteGradeId(null);
                            }}
                            className="min-h-[34px] px-2.5 rounded bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
                          >
                            {t('common.delete')}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!canMoveUp}
                        onClick={() => void onReorderGrade(grade.id, 'up')}
                        aria-label={t('settings.moveGradeUp')}
                        className="min-h-[36px] min-w-[36px] px-2 rounded-lg border border-[#D1E5E6] bg-white text-xs font-bold text-[#1F3A3D] disabled:opacity-35 cursor-pointer"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={!canMoveDown}
                        onClick={() => void onReorderGrade(grade.id, 'down')}
                        aria-label={t('settings.moveGradeDown')}
                        className="min-h-[36px] min-w-[36px] px-2 rounded-lg border border-[#D1E5E6] bg-white text-xs font-bold text-[#1F3A3D] disabled:opacity-35 cursor-pointer"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPriceGradeId(grade.id);
                          setEditPriceBirr(
                            currentPrice
                              ? String(santimToBirr(currentPrice.pricePerHour))
                              : '',
                          );
                          setRenamingGradeId(null);
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#2C5357] text-white text-xs font-semibold cursor-pointer"
                      >
                        {t('settings.price')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingGradeId(grade.id);
                          setRenameGradeAm(grade.nameAm);
                          setRenameGradeEn(grade.nameEn ?? '');
                          setEditingPriceGradeId(null);
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs font-semibold text-[#1F3A3D] cursor-pointer"
                      >
                        {t('common.rename')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onToggleGradeActive(grade.id, !grade.active)
                        }
                        className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs text-slate-600 cursor-pointer"
                      >
                        {grade.active ? t('common.hide') : t('common.show')}
                      </button>
                      {deletable && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGradeId(grade.id)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-[#FCA5A5] bg-white text-xs font-semibold text-[#991B1B] cursor-pointer"
                        >
                          {t('common.delete')}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Add grade form */}
        <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
          <h3 className="text-[17px] font-bold text-[#1F3A3D]">
            {t('settings.addNewGrade')}
          </h3>
          <form onSubmit={handleAddGradeSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                {t('settings.amharicName')}
              </label>
              <input
                type="text"
                required
                value={newGradeNameAm}
                onChange={(e) => setNewGradeNameAm(e.target.value)}
                placeholder={t('settings.gradeAmPlaceholder')}
                className="w-full min-h-[46px] rounded-xl border border-[#D1E5E6] px-3 text-base mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                {t('settings.englishNameOptional')}
              </label>
              <input
                type="text"
                value={newGradeNameEn}
                onChange={(e) => setNewGradeNameEn(e.target.value)}
                placeholder={t('settings.gradeEnPlaceholder')}
                className="w-full min-h-[46px] rounded-xl border border-[#D1E5E6] px-3 text-base mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                {t('settings.pricePerHourOptional')}
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={newGradePriceBirr}
                onChange={(e) => setNewGradePriceBirr(e.target.value)}
                placeholder="400"
                className="w-full min-h-[46px] rounded-xl border border-[#D1E5E6] px-3 text-base mt-1"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#1F3A3D] text-white px-4 py-2 text-center text-[16px] font-semibold cursor-pointer"
            >
              {t('settings.addGradeButton')}
            </button>
          </form>
        </section>
      </div>
    );
  }

  // Subjects sub-screen
  if (subScreen === 'subjects') {
    return (
      <div className="space-y-4 pb-24">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[20px] font-bold text-[#1F3A3D] leading-tight">
            {t('settings.subjects')}
          </h2>
          <button
            type="button"
            onClick={() => setSubScreen('main')}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D1E5E6] bg-white text-sm font-semibold text-[#1F3A3D] cursor-pointer"
          >
            {t('common.back')}
          </button>
        </div>

        <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-4 shadow-sm">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showHiddenSubjects}
              onChange={(e) => setShowHiddenSubjects(e.target.checked)}
              className="w-4 h-4 accent-[#1F3A3D]"
            />
            <span>{t('common.showHidden')}</span>
          </label>

          <ul className="space-y-2">
            {visibleSubjects.map((subject) => {
              const isRenaming = renamingSubjectId === subject.id;
              return (
                <li
                  key={subject.id}
                  className={`rounded-xl border border-[#D1E5E6] px-3 py-2.5 bg-[#F8FBFB] ${
                    !subject.active ? 'opacity-65' : ''
                  }`}
                >
                  {isRenaming ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={renameSubjectAm}
                        onChange={(e) => setRenameSubjectAm(e.target.value)}
                        placeholder={t('settings.amharicName')}
                        className="w-full min-h-[42px] rounded-lg border border-[#D1E5E6] px-2.5 text-sm bg-white"
                      />
                      <input
                        type="text"
                        value={renameSubjectEn}
                        onChange={(e) => setRenameSubjectEn(e.target.value)}
                        placeholder={t('settings.englishNameOptional')}
                        className="w-full min-h-[42px] rounded-lg border border-[#D1E5E6] px-2.5 text-sm bg-white"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveSubjectRename(subject.id)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#1F3A3D] text-white text-xs font-semibold cursor-pointer"
                        >
                          {t('common.save')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingSubjectId(null)}
                          className="min-h-[38px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs text-slate-600 cursor-pointer"
                        >
                          {t('common.cancel')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[16px] font-semibold text-[#1F3A3D]">
                          {getLocalizedName(subject, lang)}
                        </span>
                        {!subject.active && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                            {t('common.hidden')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingSubjectId(subject.id);
                            setRenameSubjectAm(subject.nameAm);
                            setRenameSubjectEn(subject.nameEn ?? '');
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs font-semibold text-[#1F3A3D] cursor-pointer"
                        >
                          {t('common.rename')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void onToggleSubjectActive(
                              subject.id,
                              !subject.active,
                            )
                          }
                          className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs text-slate-600 cursor-pointer"
                        >
                          {subject.active ? t('common.hide') : t('common.show')}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
          <h3 className="text-[17px] font-bold text-[#1F3A3D]">
            {t('settings.addNewSubject')}
          </h3>
          <form onSubmit={handleSubmitSubject} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                {t('settings.amharicName')}
              </label>
              <input
                type="text"
                required
                value={newSubjectNameAm}
                onChange={(e) => setNewSubjectNameAm(e.target.value)}
                placeholder={t('settings.subjectAmPlaceholder')}
                className="w-full min-h-[46px] rounded-xl border border-[#D1E5E6] px-3 text-base mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                {t('settings.englishNameOptional')}
              </label>
              <input
                type="text"
                value={newSubjectNameEn}
                onChange={(e) => setNewSubjectNameEn(e.target.value)}
                placeholder={t('settings.subjectEnPlaceholder')}
                className="w-full min-h-[46px] rounded-xl border border-[#D1E5E6] px-3 text-base mt-1"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#2C5357] text-white px-4 py-2 text-center text-[16px] font-semibold cursor-pointer"
            >
              {t('settings.addSubjectButton')}
            </button>
          </form>
        </section>
      </div>
    );
  }

  // Main Settings screen
  const activeGradesCount = grades.filter((g) => g.active).length;
  const activeSubjectsCount = subjects.filter((s) => s.active).length;

  return (
    <div className="space-y-5 pb-24">
      {/* 1. Grades & Subjects navigation */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
        <h2 className="text-[18px] font-bold text-[#1F3A3D]">
          {t('settings.gradesAndSubjects')}
        </h2>

        <button
          type="button"
          onClick={() => setSubScreen('grades')}
          className="w-full min-h-[56px] rounded-xl border border-[#D1E5E6] bg-[#F8FBFB] px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div>
            <div className="text-[17px] font-bold text-[#1F3A3D] leading-tight">
              {t('settings.gradesAndPrices')}
            </div>
            <div className="text-[12px] text-slate-500">
              {t('settings.gradesCount', { count: activeGradesCount })}
            </div>
          </div>
          <span className="text-lg font-bold text-[#2C5357]">›</span>
        </button>

        <button
          type="button"
          onClick={() => setSubScreen('subjects')}
          className="w-full min-h-[56px] rounded-xl border border-[#D1E5E6] bg-[#F8FBFB] px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div>
            <div className="text-[17px] font-bold text-[#1F3A3D] leading-tight">
              {t('settings.subjects')}
            </div>
            <div className="text-[12px] text-slate-500">
              {t('settings.subjectsCount', { count: activeSubjectsCount })}
            </div>
          </div>
          <span className="text-lg font-bold text-[#2C5357]">›</span>
        </button>
      </section>

      {/* 2. Language */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
        <h2 className="text-[18px] font-bold text-[#1F3A3D]">
          {t('settings.language')}
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'am', label: 'አማርኛ' },
              { id: 'en', label: 'English' },
            ] as const satisfies ReadonlyArray<{ id: Language; label: string }>
          ).map((opt) => {
            const selected = (settings.language ?? 'am') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ language: opt.id })}
                className={`min-h-[48px] rounded-xl border px-3 py-2 text-center text-[16px] font-semibold cursor-pointer ${
                  selected
                    ? 'bg-[#1F3A3D] text-white border-[#1F3A3D]'
                    : 'bg-white text-[#1E293B] border-[#D1E5E6]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Theme */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
        <h2 className="text-[18px] font-bold text-[#1F3A3D]">
          {t('settings.theme')}
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'light', labelKey: 'settings.themeLight' },
              { id: 'dark', labelKey: 'settings.themeDark' },
              { id: 'auto', labelKey: 'settings.themeAuto' },
            ] as const satisfies ReadonlyArray<{
              id: ThemeMode;
              labelKey: 'settings.themeLight' | 'settings.themeDark' | 'settings.themeAuto';
            }>
          ).map((opt) => {
            const selected = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ theme: opt.id })}
                className={`min-h-[48px] rounded-xl border px-2 py-2 text-center text-[15px] font-semibold cursor-pointer ${
                  selected
                    ? 'bg-[#1F3A3D] text-white border-[#1F3A3D]'
                    : 'bg-white text-[#1E293B] border-[#D1E5E6]'
                }`}
              >
                {t(opt.labelKey)}
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Defaults */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-4 shadow-sm">
        <h2 className="text-[18px] font-bold text-[#1F3A3D]">
          {t('settings.defaults')}
        </h2>

        <form onSubmit={handleSaveDefaults} className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D] mb-1">
                {t('people.cycleHours')}
              </label>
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
              <label className="block text-xs font-semibold text-[#1F3A3D] mb-1">
                {t('people.monthDays')}
              </label>
              <input
                type="number"
                min="1"
                value={defaultMonthDays}
                onChange={(e) => setDefaultMonthDays(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D] mb-1">
                {t('people.expectedHours')}
              </label>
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
                {t('settings.dueRuleLabel')}
              </label>
              <select
                value={defaultDueRule}
                onChange={(e) => setDefaultDueRule(e.target.value as DueRule)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2.5 text-sm bg-white mt-1"
              >
                <option value="all">{t('people.dueRuleAllShort')}</option>
                <option value="any">{t('people.dueRuleAnyShort')}</option>
                <option value="familyHours">
                  {t('people.dueRuleFamilyHours')}
                </option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1F3A3D]">
                {t('settings.backupDaysLabel')}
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
            className="w-full min-h-[48px] rounded-xl bg-[#2C5357] text-white px-4 py-2 text-center text-[16px] font-semibold cursor-pointer"
          >
            {defaultsSaved ? t('common.saved') : t('settings.saveDefaults')}
          </button>
        </form>
      </section>

      {/* 5. Backup & Restore */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
        <h2 className="text-[18px] font-bold text-[#1F3A3D]">
          {t('settings.backupAndRestore')}
        </h2>

        {settings.lastBackupAt && (
          <p className="text-xs text-slate-500">
            {t('settings.lastBackup', {
              date: formatEthiopianDate(settings.lastBackupAt.slice(0, 10), lang),
            })}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleBackupClick()}
            className="min-h-[48px] rounded-xl bg-[#1F3A3D] text-white px-4 py-2.5 text-center text-[16px] font-semibold cursor-pointer"
          >
            {t('home.backupNow')}
          </button>

          <button
            type="button"
            onClick={() => setShowRestoreModal(true)}
            className="min-h-[48px] rounded-xl bg-[#2C5357] text-white px-4 py-2.5 text-center text-[16px] font-semibold cursor-pointer"
          >
            {t('settings.restoreFromBackup')}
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
        <h2 className="text-[18px] font-bold text-[#1F3A3D]">
          {t('settings.pinAndSecurity')}
        </h2>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setShowChangePin((v) => !v);
              setPinMsg(null);
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D1E5E6] text-sm font-semibold text-[#1F3A3D] cursor-pointer"
          >
            {t('settings.changePin')}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowChangeQuestion((v) => !v);
              setQMsg(null);
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D1E5E6] text-sm font-semibold text-[#1F3A3D] cursor-pointer"
          >
            {t('settings.securityQuestion')}
          </button>
          <button
            type="button"
            onClick={onLockNow}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#EBF3F3] text-sm font-semibold text-[#1F3A3D] cursor-pointer"
          >
            {t('settings.lockNow')}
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
              placeholder={t('settings.currentPin')}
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
              placeholder={t('settings.newPin')}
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
              placeholder={t('settings.confirmNewPin')}
              className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm"
            />
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#1F3A3D] text-white text-sm font-semibold cursor-pointer"
            >
              {t('settings.savePin')}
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
              placeholder={t('settings.currentPin')}
              className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm"
            />
            <select
              value={qSelectedId}
              onChange={(e) => setQSelectedId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm bg-white"
            >
              {SECURITY_QUESTIONS.map((q) => (
                <option key={q.id} value={q.id}>
                  {lang === 'en' ? q.en : q.am}
                </option>
              ))}
              <option value="custom">{t('settings.writeOwnQuestion')}</option>
            </select>
            {qSelectedId === 'custom' && (
              <input
                type="text"
                value={qCustom}
                onChange={(e) => setQCustom(e.target.value)}
                placeholder={t('settings.customQuestion')}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm"
              />
            )}
            <input
              type="text"
              value={qAnswer}
              onChange={(e) => setQAnswer(e.target.value)}
              placeholder={t('settings.answer')}
              className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm"
            />
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#1F3A3D] text-white text-sm font-semibold cursor-pointer"
            >
              {t('settings.saveSecurityQuestion')}
            </button>
          </form>
        )}
      </section>

      {/* 7. Demo Data & Erase */}
      <section className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
        <h2 className="text-[18px] font-bold text-[#1F3A3D]">
          {t('settings.demoAndErase')}
        </h2>
        <button
          type="button"
          onClick={onLoadDemoData}
          disabled={seeding}
          className="w-full min-h-[52px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center text-[17px] font-semibold active:opacity-90 disabled:opacity-60 cursor-pointer"
        >
          {seeding ? t('common.loading') : t('common.loadDemoData')}
        </button>

        {!confirmErase ? (
          <button
            type="button"
            onClick={() => setConfirmErase(true)}
            className="w-full min-h-[48px] rounded-xl border border-[#FCA5A5] text-[#991B1B] font-semibold text-sm cursor-pointer"
          >
            {t('settings.eraseAllData')}
          </button>
        ) : (
          <div className="rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] p-3 space-y-2">
            <p className="text-sm font-semibold text-[#991B1B]">
              {t('settings.confirmEraseWarning')}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmErase(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-white border border-[#D1E5E6] text-sm font-semibold cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmErase(false);
                  void onEraseAllData();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
              >
                {t('settings.confirmEraseButton')}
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
