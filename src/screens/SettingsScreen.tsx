import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  Compass,
  Download,
  Lock,
  RotateCcw,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { EraseAllDataModal } from '../components/EraseAllDataModal';
import { HelpButton } from '../components/HelpButton';
import { RestoreBackupModal } from '../components/RestoreBackupModal';
import type {
  Family,
  Grade,
  GradePrice,
  Language,
  Payment,
  Session,
  Settings,
  Student,
  StudentGrade,
  Subject,
  ThemeMode,
} from '../db/types';
import { getLocalizedName, useI18n } from '../i18n';
import type { BackupPayload } from '../logic/backup';
import { formatEthiopianDate, getTodayGregorian } from '../logic/dates';
import {
  birrToSantim,
  computeSessionEarned,
  formatBirr,
  santimToBirr,
  type DueRule,
} from '../logic/money';
import {
  DEFAULT_LOCK_AFTER_MINUTES,
  SECURITY_QUESTIONS,
  generateSalt,
  hashSecret,
  isValidPin,
  normalizeSecurityAnswer,
  verifySecret,
  type LockAfterMinutes,
} from '../logic/security';
import {
  canDeleteGrade,
  getCurrentGradePrice,
  sortGrades,
} from '../logic/settingsRules';
import { getRecentlyDeletedEntries } from '../logic/softDelete';
import type { StorageProtectionStatus } from '../logic/storage';

type SettingsSubScreen =
  | 'main'
  | 'profile'
  | 'grades'
  | 'subjects'
  | 'recently_deleted';

interface SettingsScreenProps {
  families: Family[];
  students: Student[];
  grades: Grade[];
  gradePrices: GradePrice[];
  studentGrades: StudentGrade[];
  sessions: Session[];
  payments: Payment[];
  subjects: Subject[];
  settings: Settings;
  storageStatus: StorageProtectionStatus;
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
  onLoadDemoData?: () => Promise<void>;
  onBackupNow: () => Promise<'shared' | 'downloaded' | 'cancelled'>;
  onRestoreBackup: (payload: BackupPayload) => Promise<void>;
  onRestoreSession: (sessionId: string) => Promise<void>;
  onRestorePayment: (paymentId: string) => Promise<void>;
  onEraseAllData: () => Promise<void>;
  onLockNow: () => void;
  onShowTour: () => void;
}

export function SettingsScreen({
  families,
  students,
  grades,
  gradePrices,
  studentGrades,
  sessions,
  payments,
  subjects,
  settings,
  storageStatus,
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
  onRestoreSession,
  onRestorePayment,
  onEraseAllData,
  onLockNow,
  onShowTour,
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

  // Parent message optional fields
  const [paymentNote, setPaymentNote] = useState(settings.paymentNote ?? '');
  const [teacherName, setTeacherName] = useState(settings.teacherName ?? '');
  const [messageSettingsSaved, setMessageSettingsSaved] = useState(false);

  // Keep form inputs in sync when settings update via liveQuery (e.g. after restore)
  useEffect(() => {
    setDefaultCycleHours(String(settings.defaultCycleHours));
    setDefaultMonthDays(String(settings.defaultMonthDays));
    setDefaultExpectedHours(String(settings.defaultExpectedHours));
    setDefaultDueRule(settings.defaultDueRule);
    setBackupEveryDays(String(settings.backupEveryDays));
    setPaymentNote(settings.paymentNote ?? '');
    setTeacherName(settings.teacherName ?? '');
  }, [
    settings.defaultCycleHours,
    settings.defaultMonthDays,
    settings.defaultExpectedHours,
    settings.defaultDueRule,
    settings.backupEveryDays,
    settings.paymentNote,
    settings.teacherName,
  ]);

  // Backup & restore state
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showEraseModal, setShowEraseModal] = useState(false);

  // Profile sub-screen state
  const [profileName, setProfileName] = useState(settings.teacherName ?? '');
  const [profileLanguage, setProfileLanguage] = useState<Language>(
    settings.language ?? 'am',
  );
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    setProfileName(settings.teacherName ?? '');
    setProfileLanguage(settings.language ?? 'am');
  }, [settings.teacherName, settings.language]);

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

  async function handleSaveMessageSettings(e: React.FormEvent) {
    e.preventDefault();
    await onUpdateSettings({
      paymentNote: paymentNote.trim() || undefined,
      teacherName: teacherName.trim() || undefined,
    });
    setMessageSettingsSaved(true);
    window.setTimeout(() => setMessageSettingsSaved(false), 2500);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    await onUpdateSettings({
      teacherName: profileName.trim() || undefined,
      language: profileLanguage,
    });
    setProfileSaved(true);
    window.setTimeout(() => setProfileSaved(false), 2500);
  }

  const orderedGrades = sortGrades(grades);
  const visibleGrades = orderedGrades.filter((g) => showHiddenGrades || g.active);
  const visibleSubjects = subjects.filter((s) => showHiddenSubjects || s.active);

  // Profile sub-screen
  if (subScreen === 'profile') {
    return (
      <div className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground leading-tight">
            {t('settings.editProfile')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSubScreen('main')}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

        <Card className="p-5">
          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-foreground">
                {t('settings.yourName')}
              </label>
              <Input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder={t('settings.teacherNamePlaceholder')}
              />
              <p className="text-xs text-muted-foreground">
                {t('settings.yourNameHint')}
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="text-sm font-semibold text-foreground">
                {t('settings.language')}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { id: 'am', label: 'አማርኛ' },
                    { id: 'en', label: 'English' },
                  ] as const satisfies ReadonlyArray<{ id: Language; label: string }>
                ).map((opt) => {
                  const selected = profileLanguage === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setProfileLanguage(opt.id)}
                      className={`min-h-[48px] rounded-[18px] px-3 py-2 text-center text-[15px] font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'bg-secondary/75 text-foreground hover:bg-secondary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full">
              {profileSaved ? t('common.saved') : t('settings.saveProfile')}
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  // Grades sub-screen
  if (subScreen === 'grades') {
    return (
      <div className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground leading-tight">
            {t('settings.gradesAndPrices')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSubScreen('main')}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

        <Card className="p-5 space-y-4">
          <label className="inline-flex items-center gap-2.5 min-h-[48px] text-sm text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={showHiddenGrades}
              onChange={(e) => setShowHiddenGrades(e.target.checked)}
              className="w-5 h-5 accent-primary rounded"
            />
            <span>{t('common.showHidden')}</span>
          </label>

          {visibleGrades.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">
              {t('settings.noGrades')}
            </p>
          ) : (
            <ul className="space-y-3">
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
                    className={`rounded-[20px] p-4 bg-secondary/55 space-y-3 ${
                      !grade.active ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[16px] font-bold text-foreground leading-tight">
                          {getLocalizedName(grade, lang)}
                        </span>
                        {!grade.active && (
                          <Badge variant="muted">{t('common.hidden')}</Badge>
                        )}
                      </div>

                      {currentPrice ? (
                        <Badge variant="money" className="px-3 py-1 text-[13px] shrink-0">
                          {formatBirr(currentPrice.pricePerHour)}{' '}
                          {t('common.birrPerHour')}
                        </Badge>
                      ) : (
                        <Badge variant="muted" className="px-3 py-1 text-xs shrink-0">
                          {t('settings.noPrice')}
                        </Badge>
                      )}
                    </div>

                    {isRenaming && (
                      <div className="space-y-2.5 pt-2 border-t border-border">
                        <Input
                          type="text"
                          value={renameGradeAm}
                          onChange={(e) => setRenameGradeAm(e.target.value)}
                          placeholder={t('settings.amharicName')}
                        />
                        <Input
                          type="text"
                          value={renameGradeEn}
                          onChange={(e) => setRenameGradeEn(e.target.value)}
                          placeholder={t('settings.englishNameOptional')}
                        />
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleSaveGradeRename(grade.id)}
                          >
                            {t('common.save')}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setRenamingGradeId(null)}
                          >
                            {t('common.cancel')}
                          </Button>
                        </div>
                      </div>
                    )}

                    {isEditingPrice && (
                      <div className="space-y-2.5 pt-2 border-t border-border">
                        <label className="block text-xs font-semibold text-foreground">
                          {t('settings.newPriceLabel')}
                        </label>
                        <div className="flex gap-2">
                          <Input
                            type="number"
                            min="1"
                            step="any"
                            value={editPriceBirr}
                            onChange={(e) => setEditPriceBirr(e.target.value)}
                            placeholder="500"
                            className="flex-1"
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleSaveGradePrice(grade.id)}
                          >
                            {t('common.save')}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingPriceGradeId(null)}
                          >
                            {t('common.cancel')}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {t('settings.priceChangeNote')}
                        </p>
                      </div>
                    )}

                    {isConfirmingDelete && (
                      <div className="rounded-[16px] bg-due-bg p-3 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-due-fg">
                          {t('settings.confirmDeleteGrade')}
                        </span>
                        <div className="flex gap-2 shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirmDeleteGradeId(null)}
                          >
                            {t('common.cancel')}
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={async () => {
                              await onDeleteGrade(grade.id);
                              setConfirmDeleteGradeId(null);
                            }}
                          >
                            {t('common.delete')}
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={!canMoveUp}
                        onClick={() => void onReorderGrade(grade.id, 'up')}
                        aria-label={t('settings.moveGradeUp')}
                      >
                        <ArrowUp className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={!canMoveDown}
                        onClick={() => void onReorderGrade(grade.id, 'down')}
                        aria-label={t('settings.moveGradeDown')}
                      >
                        <ArrowDown className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="accent"
                        size="sm"
                        onClick={() => {
                          setEditingPriceGradeId(grade.id);
                          setEditPriceBirr(
                            currentPrice
                              ? String(santimToBirr(currentPrice.pricePerHour))
                              : '',
                          );
                          setRenamingGradeId(null);
                        }}
                      >
                        {t('settings.price')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setRenamingGradeId(grade.id);
                          setRenameGradeAm(grade.nameAm);
                          setRenameGradeEn(grade.nameEn ?? '');
                          setEditingPriceGradeId(null);
                        }}
                      >
                        {t('common.rename')}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          void onToggleGradeActive(grade.id, !grade.active)
                        }
                        className="text-muted-foreground"
                      >
                        {grade.active ? t('common.hide') : t('common.show')}
                      </Button>
                      {deletable && (
                        <Button
                          type="button"
                          variant="destructiveSoft"
                          size="sm"
                          onClick={() => setConfirmDeleteGradeId(grade.id)}
                        >
                          {t('common.delete')}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Add grade form */}
        <Card className="p-5 space-y-4">
          <h3 className="text-[17px] font-bold text-foreground">
            {t('settings.addNewGrade')}
          </h3>
          <form onSubmit={handleAddGradeSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-foreground">
                {t('settings.amharicName')}
              </label>
              <Input
                type="text"
                required
                value={newGradeNameAm}
                onChange={(e) => setNewGradeNameAm(e.target.value)}
                placeholder={t('settings.gradeAmPlaceholder')}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-foreground">
                {t('settings.englishNameOptional')}
              </label>
              <Input
                type="text"
                value={newGradeNameEn}
                onChange={(e) => setNewGradeNameEn(e.target.value)}
                placeholder={t('settings.gradeEnPlaceholder')}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-foreground">
                {t('settings.pricePerHourOptional')}
              </label>
              <Input
                type="number"
                min="1"
                step="any"
                value={newGradePriceBirr}
                onChange={(e) => setNewGradePriceBirr(e.target.value)}
                placeholder="400"
              />
            </div>
            <Button type="submit" size="lg" className="w-full">
              {t('settings.addGradeButton')}
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  // Subjects sub-screen
  if (subScreen === 'subjects') {
    return (
      <div className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground leading-tight">
            {t('settings.subjects')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSubScreen('main')}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

        <Card className="p-5 space-y-4">
          <label className="inline-flex items-center gap-2.5 min-h-[48px] text-sm text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={showHiddenSubjects}
              onChange={(e) => setShowHiddenSubjects(e.target.checked)}
              className="w-5 h-5 accent-primary rounded"
            />
            <span>{t('common.showHidden')}</span>
          </label>

          <ul className="space-y-2.5">
            {visibleSubjects.map((subject) => {
              const isRenaming = renamingSubjectId === subject.id;
              return (
                <li
                  key={subject.id}
                  className={`rounded-[20px] px-4 py-3.5 bg-secondary/55 ${
                    !subject.active ? 'opacity-65' : ''
                  }`}
                >
                  {isRenaming ? (
                    <div className="space-y-2.5">
                      <Input
                        type="text"
                        value={renameSubjectAm}
                        onChange={(e) => setRenameSubjectAm(e.target.value)}
                        placeholder={t('settings.amharicName')}
                      />
                      <Input
                        type="text"
                        value={renameSubjectEn}
                        onChange={(e) => setRenameSubjectEn(e.target.value)}
                        placeholder={t('settings.englishNameOptional')}
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleSaveSubjectRename(subject.id)}
                        >
                          {t('common.save')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setRenamingSubjectId(null)}
                        >
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[16px] font-semibold text-foreground">
                          {getLocalizedName(subject, lang)}
                        </span>
                        {!subject.active && (
                          <Badge variant="muted">{t('common.hidden')}</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setRenamingSubjectId(subject.id);
                            setRenameSubjectAm(subject.nameAm);
                            setRenameSubjectEn(subject.nameEn ?? '');
                          }}
                          className="px-3"
                        >
                          {t('common.rename')}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void onToggleSubjectActive(
                              subject.id,
                              !subject.active,
                            )
                          }
                          className="px-3 text-muted-foreground"
                        >
                          {subject.active ? t('common.hide') : t('common.show')}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="p-5 space-y-4">
          <h3 className="text-[17px] font-bold text-foreground">
            {t('settings.addNewSubject')}
          </h3>
          <form onSubmit={handleSubmitSubject} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-foreground">
                {t('settings.amharicName')}
              </label>
              <Input
                type="text"
                required
                value={newSubjectNameAm}
                onChange={(e) => setNewSubjectNameAm(e.target.value)}
                placeholder={t('settings.subjectAmPlaceholder')}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-foreground">
                {t('settings.englishNameOptional')}
              </label>
              <Input
                type="text"
                value={newSubjectNameEn}
                onChange={(e) => setNewSubjectNameEn(e.target.value)}
                placeholder={t('settings.subjectEnPlaceholder')}
              />
            </div>
            <Button type="submit" variant="accent" size="lg" className="w-full">
              {t('settings.addSubjectButton')}
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  // Recently deleted sub-screen
  const recentlyDeleted = getRecentlyDeletedEntries(sessions, payments);

  if (subScreen === 'recently_deleted') {
    const familyById = new Map(families.map((f) => [f.id, f]));
    const studentById = new Map(students.map((s) => [s.id, s]));
    const subjectById = new Map(subjects.map((s) => [s.id, s]));

    return (
      <div className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground leading-tight">
            {t('settings.recentlyDeleted')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSubScreen('main')}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

        <p className="text-xs text-muted-foreground px-1">
          {t('settings.recentlyDeletedHint')}
        </p>

        {recentlyDeleted.length === 0 ? (
          <Card className="p-7 text-center">
            <p className="text-[15px] font-semibold text-muted-foreground">
              {t('settings.recentlyDeletedEmpty')}
            </p>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            {recentlyDeleted.map((entry, idx) => {
              const deletedDateStr = entry.deletedAt.slice(0, 10);
              const formattedDeletedDate = /^\d{4}-\d{2}-\d{2}$/.test(deletedDateStr)
                ? formatEthiopianDate(deletedDateStr, lang)
                : deletedDateStr;

              if (entry.kind === 'session') {
                const { session } = entry;
                const student = studentById.get(session.studentId);
                const subject = subjectById.get(session.subjectId);
                const earned = computeSessionEarned(
                  session.hours,
                  session.pricePerHour,
                );

                return (
                  <div key={`session:${entry.id}`}>
                    {idx > 0 && <Separator />}
                    <div className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[15px] font-bold text-foreground leading-snug truncate">
                          {student?.name ?? t('history.studentFallback')} ·{' '}
                          {subject
                            ? getLocalizedName(subject, lang)
                            : t('history.subjectFallback')}
                        </div>
                        <div className="text-[12px] text-muted-foreground">
                          {formatEthiopianDate(session.date, lang)} ·{' '}
                          {session.hours} {t('common.hoursShort')} ·{' '}
                          <span className="font-semibold text-money-fg tabular-nums">
                            {formatBirr(earned)} {t('common.birr')}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {t('settings.deletedOn', { date: formattedDeletedDate })}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void onRestoreSession(session.id)}
                        className="shrink-0"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>{t('settings.restoreItem')}</span>
                      </Button>
                    </div>
                  </div>
                );
              }

              const { payment } = entry;
              const family = familyById.get(payment.familyId);

              return (
                <div key={`payment:${entry.id}`}>
                  {idx > 0 && <Separator />}
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[15px] font-bold text-paid-fg leading-snug truncate">
                        {t('history.paymentLabel')} ·{' '}
                        {family?.name ?? t('history.familyFallback')}
                      </div>
                      <div className="text-[12px] text-muted-foreground">
                        {formatEthiopianDate(payment.date, lang)} ·{' '}
                        <span className="font-semibold text-paid-fg tabular-nums">
                          +{formatBirr(payment.amount)} {t('common.birr')}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {t('settings.deletedOn', { date: formattedDeletedDate })}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void onRestorePayment(payment.id)}
                      className="shrink-0"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{t('settings.restoreItem')}</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </Card>
        )}
      </div>
    );
  }

  // Main Settings screen
  const activeGradesCount = grades.filter((g) => g.active).length;
  const activeSubjectsCount = subjects.filter((s) => s.active).length;
  const currentLanguageLabel =
    (settings.language ?? 'am') === 'en' ? 'English' : 'አማርኛ';

  return (
    <div className="space-y-5 pb-12">
      {/* 0. Profile line */}
      <Card className="p-4">
        <button
          type="button"
          onClick={() => setSubScreen('profile')}
          className="w-full min-h-[58px] rounded-[20px] bg-secondary/65 hover:bg-secondary px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[14px] bg-primary/12 text-primary dark:text-foreground flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[16px] font-bold text-foreground leading-tight">
                {t('settings.profile')}
              </div>
              <div className="text-[12px] text-muted-foreground mt-0.5 truncate">
                {settings.teacherName?.trim() || t('settings.profileNotSet')} ·{' '}
                {currentLanguageLabel}
              </div>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
        </button>
      </Card>

      {/* 1. Grades & Subjects + Appearance */}
      <Card className="p-5 space-y-5">
        <div className="space-y-3">
          <h2 className="text-[17px] font-bold text-foreground">
            {t('settings.gradesAndSubjects')}
          </h2>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setSubScreen('grades')}
              className="w-full min-h-[58px] rounded-[20px] bg-secondary/65 hover:bg-secondary px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
            >
              <div>
                <div className="text-[16px] font-bold text-foreground leading-tight">
                  {t('settings.gradesAndPrices')}
                </div>
                <div className="text-[12px] text-muted-foreground mt-0.5">
                  {t('settings.gradesCount', { count: activeGradesCount })}
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setSubScreen('subjects')}
              className="w-full min-h-[58px] rounded-[20px] bg-secondary/65 hover:bg-secondary px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
            >
              <div>
                <div className="text-[16px] font-bold text-foreground leading-tight">
                  {t('settings.subjects')}
                </div>
                <div className="text-[12px] text-muted-foreground mt-0.5">
                  {t('settings.subjectsCount', { count: activeSubjectsCount })}
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
            </button>
          </div>
        </div>

        <Separator />

        {/* Language */}
        <div className="space-y-2.5">
          <h2 className="text-[16px] font-bold text-foreground">
            {t('settings.language')}
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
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
                  className={`min-h-[48px] rounded-[18px] px-3 py-2 text-center text-[15px] font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-secondary/75 text-foreground hover:bg-secondary'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Theme */}
        <div className="space-y-2.5">
          <h2 className="text-[16px] font-bold text-foreground">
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
                labelKey:
                  | 'settings.themeLight'
                  | 'settings.themeDark'
                  | 'settings.themeAuto';
              }>
            ).map((opt) => {
              const selected = settings.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: opt.id })}
                  className={`min-h-[48px] rounded-[18px] px-2 py-2 text-center text-[14px] font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-secondary/75 text-foreground hover:bg-secondary'
                  }`}
                >
                  {t(opt.labelKey)}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* 2. Defaults */}
      <Card className="p-5 space-y-4">
        <h2 className="text-[17px] font-bold text-foreground">
          {t('settings.defaults')}
        </h2>

        <form onSubmit={handleSaveDefaults} className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">
                {t('people.cycleHours')}
              </label>
              <Input
                type="number"
                min="1"
                step="0.5"
                value={defaultCycleHours}
                onChange={(e) => setDefaultCycleHours(e.target.value)}
                className="px-3 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">
                {t('people.monthDays')}
              </label>
              <Input
                type="number"
                min="1"
                value={defaultMonthDays}
                onChange={(e) => setDefaultMonthDays(e.target.value)}
                className="px-3 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">
                {t('people.expectedHours')}
              </label>
              <Input
                type="number"
                min="1"
                step="0.5"
                value={defaultExpectedHours}
                onChange={(e) => setDefaultExpectedHours(e.target.value)}
                className="px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">
                {t('settings.dueRuleLabel')}
              </label>
              <select
                value={defaultDueRule}
                onChange={(e) => setDefaultDueRule(e.target.value as DueRule)}
                className="w-full min-h-[48px] rounded-[18px] border border-input bg-white/80 dark:bg-card px-3 text-sm text-foreground"
              >
                <option value="all">{t('people.dueRuleAllShort')}</option>
                <option value="any">{t('people.dueRuleAnyShort')}</option>
                <option value="familyHours">
                  {t('people.dueRuleFamilyHours')}
                </option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">
                {t('settings.backupDaysLabel')}
              </label>
              <Input
                type="number"
                min="0"
                value={backupEveryDays}
                onChange={(e) => setBackupEveryDays(e.target.value)}
                className="px-3 text-sm"
              />
            </div>
          </div>

          <Button type="submit" variant="accent" className="w-full">
            {defaultsSaved ? t('common.saved') : t('settings.saveDefaults')}
          </Button>
        </form>
      </Card>

      {/* 2b. Parent message settings */}
      <Card className="p-5 space-y-4">
        <h2 className="text-[17px] font-bold text-foreground">
          {t('settings.parentMessageSection')}
        </h2>

        <form onSubmit={handleSaveMessageSettings} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-foreground">
              {t('settings.paymentNote')}
            </label>
            <Textarea
              value={paymentNote}
              onChange={(e) => setPaymentNote(e.target.value)}
              rows={3}
              placeholder={t('settings.paymentNotePlaceholder')}
              className="text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-foreground">
              {t('settings.teacherName')}
            </label>
            <Input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder={t('settings.teacherNamePlaceholder')}
              className="text-sm"
            />
          </div>

          <Button type="submit" variant="accent" className="w-full">
            {messageSettingsSaved
              ? t('common.saved')
              : t('settings.saveMessageSettings')}
          </Button>
        </form>
      </Card>

      {/* 3. Backup, Security & Data */}
      <Card className="p-5 space-y-5">
        {/* Backup & Restore */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="text-[17px] font-bold text-foreground">
              {t('settings.backupAndRestore')}
            </h2>
            <HelpButton
              titleKey="help.backupTitle"
              bodyKeys={['help.backupP1', 'help.backupP2']}
            />
          </div>

          {settings.lastBackupAt && (
            <p className="text-xs text-muted-foreground">
              {t('settings.lastBackup', {
                date: formatEthiopianDate(settings.lastBackupAt.slice(0, 10), lang),
              })}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Button
              type="button"
              onClick={() => void handleBackupClick()}
              className="w-full"
            >
              <Download className="w-4 h-4" />
              <span>{t('home.backupNow')}</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowRestoreModal(true)}
              className="w-full"
            >
              <Upload className="w-4 h-4" />
              <span>{t('settings.restoreFromBackup')}</span>
            </Button>
          </div>

          {backupStatus && (
            <p className="text-xs font-semibold text-paid-fg bg-paid-bg rounded-[16px] px-3.5 py-2.5">
              {backupStatus}
            </p>
          )}

          {/* Data protection status */}
          <div className="rounded-[18px] bg-secondary/55 px-4 py-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground">
                {t('settings.dataProtection')}
              </span>
              {storageStatus === 'protected' ? (
                <Badge variant="paid">
                  {t('settings.dataProtectionProtected')}
                </Badge>
              ) : storageStatus === 'not_protected' ? (
                <Badge variant="money">
                  {t('settings.dataProtectionNotProtected')}
                </Badge>
              ) : (
                <Badge variant="muted">
                  {t('settings.dataProtectionUnsupported')}
                </Badge>
              )}
            </div>
            {storageStatus === 'not_protected' && (
              <p className="text-xs text-muted-foreground leading-relaxed">
                {t('settings.dataProtectionWarning')}
              </p>
            )}
          </div>

          {/* Recently deleted */}
          <button
            type="button"
            onClick={() => setSubScreen('recently_deleted')}
            className="w-full min-h-[54px] rounded-[20px] bg-secondary/65 hover:bg-secondary px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
          >
            <div>
              <div className="text-[15px] font-bold text-foreground leading-tight">
                {t('settings.recentlyDeleted')}
              </div>
              <div className="text-[12px] text-muted-foreground mt-0.5">
                {recentlyDeleted.length > 0
                  ? t('settings.recentlyDeletedCount', {
                      count: recentlyDeleted.length,
                    })
                  : t('settings.recentlyDeletedEmpty')}
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
          </button>
        </div>

        <Separator />

        {/* PIN & Security */}
        <div className="space-y-3">
          <h2 className="text-[17px] font-bold text-foreground">
            {t('settings.pinAndSecurity')}
          </h2>

          <div className="space-y-2">
            <div className="text-sm font-semibold text-foreground">
              {t('settings.lockAfterLabel')}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 1, labelKey: 'settings.lockAfter1Min' },
                  { value: 5, labelKey: 'settings.lockAfter5Min' },
                  { value: 15, labelKey: 'settings.lockAfter15Min' },
                  { value: 0, labelKey: 'settings.lockAfterNever' },
                ] as const satisfies ReadonlyArray<{
                  value: LockAfterMinutes;
                  labelKey:
                    | 'settings.lockAfter1Min'
                    | 'settings.lockAfter5Min'
                    | 'settings.lockAfter15Min'
                    | 'settings.lockAfterNever';
                }>
              ).map((opt) => {
                const currentLockAfter =
                  settings.lockAfterMinutes ?? DEFAULT_LOCK_AFTER_MINUTES;
                const selected = currentLockAfter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      void onUpdateSettings({ lockAfterMinutes: opt.value })
                    }
                    className={`min-h-[48px] rounded-[18px] px-3 py-2 text-center text-[14px] font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'bg-secondary/75 text-foreground hover:bg-secondary'
                    }`}
                  >
                    {t(opt.labelKey)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setShowChangePin((v) => !v);
                setPinMsg(null);
              }}
            >
              {t('settings.changePin')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setShowChangeQuestion((v) => !v);
                setQMsg(null);
              }}
            >
              {t('settings.securityQuestion')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onLockNow}
            >
              <Lock className="w-4 h-4" />
              <span>{t('settings.lockNow')}</span>
            </Button>
          </div>

          {pinMsg && (
            <p className="text-xs font-semibold text-foreground bg-secondary/80 rounded-[16px] px-3.5 py-2.5">
              {pinMsg}
            </p>
          )}

          {showChangePin && (
            <form onSubmit={handleChangePinSubmit} className="space-y-2.5 pt-1">
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={currentPin}
                onChange={(e) =>
                  setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder={t('settings.currentPin')}
              />
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) =>
                  setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder={t('settings.newPin')}
              />
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmNewPin}
                onChange={(e) =>
                  setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder={t('settings.confirmNewPin')}
              />
              <Button type="submit" className="w-full">
                {t('settings.savePin')}
              </Button>
            </form>
          )}

          {qMsg && (
            <p className="text-xs font-semibold text-foreground bg-secondary/80 rounded-[16px] px-3.5 py-2.5">
              {qMsg}
            </p>
          )}

          {showChangeQuestion && (
            <form onSubmit={handleChangeQuestionSubmit} className="space-y-2.5 pt-1">
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={qCurrentPin}
                onChange={(e) =>
                  setQCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder={t('settings.currentPin')}
              />
              <select
                value={qSelectedId}
                onChange={(e) => setQSelectedId(e.target.value)}
                className="w-full min-h-[48px] rounded-[18px] border border-input bg-white/80 dark:bg-card px-3.5 text-sm text-foreground"
              >
                {SECURITY_QUESTIONS.map((q) => (
                  <option key={q.id} value={q.id}>
                    {lang === 'en' ? q.en : q.am}
                  </option>
                ))}
                <option value="custom">{t('settings.writeOwnQuestion')}</option>
              </select>
              {qSelectedId === 'custom' && (
                <Input
                  type="text"
                  value={qCustom}
                  onChange={(e) => setQCustom(e.target.value)}
                  placeholder={t('settings.customQuestion')}
                />
              )}
              <Input
                type="text"
                value={qAnswer}
                onChange={(e) => setQAnswer(e.target.value)}
                placeholder={t('settings.answer')}
              />
              <Button type="submit" className="w-full">
                {t('settings.saveSecurityQuestion')}
              </Button>
            </form>
          )}
        </div>

        <Separator />

        {/* Tour, Demo Data (dev only) & Erase */}
        <div className="space-y-3">
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onShowTour}
            className="w-full"
          >
            <Compass className="w-4 h-4" />
            <span>{t('settings.showTourAgain')}</span>
          </Button>

          {import.meta.env.DEV && onLoadDemoData && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={onLoadDemoData}
              disabled={seeding}
              className="w-full"
            >
              {seeding ? t('common.loading') : t('common.loadDemoData')}
            </Button>
          )}

          <Button
            type="button"
            variant="destructiveSoft"
            onClick={() => setShowEraseModal(true)}
            className="w-full"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t('settings.eraseAllData')}</span>
          </Button>
        </div>
      </Card>

      {showRestoreModal && (
        <RestoreBackupModal
          onConfirmRestore={onRestoreBackup}
          onClose={() => setShowRestoreModal(false)}
        />
      )}

      {showEraseModal && (
        <EraseAllDataModal
          settings={settings}
          onBackupNow={onBackupNow}
          onConfirmErase={onEraseAllData}
          onClose={() => setShowEraseModal(false)}
        />
      )}
    </div>
  );
}
