import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Compass,
  Download,
  HardDrive,
  HelpCircle,
  Lock,
  Palette,
  RotateCcw,
  Shield,
  Tag,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Expander } from '@/components/ui/expander';
import { Input } from '@/components/ui/input';
import { ListRow } from '@/components/ui/list-row';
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
import {
  DEFAULT_HOURS_PER_WEEK,
  getExpectedHoursForMonth,
  normalizeHoursPerWeek,
} from '../logic/teachingMonth';

export type SettingsSubScreen =
  | 'main'
  | 'profile'
  | 'security'
  | 'prices_and_grades'
  | 'subjects'
  | 'backup_and_data'
  | 'recently_deleted'
  | 'appearance'
  | 'help';

export interface SettingsScreenProps {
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
  onRenameGrade: (
    gradeId: string,
    nameAm: string,
    nameEn?: string,
  ) => Promise<void>;
  onReorderGrade: (gradeId: string, direction: 'up' | 'down') => Promise<void>;
  onToggleGradeActive: (gradeId: string, active: boolean) => Promise<void>;
  onDeleteGrade: (gradeId: string) => Promise<void>;
  onSetGradePrice: (gradeId: string, pricePerHourSantim: number) => Promise<void>;
  onAddSubject: (nameAm: string, nameEn?: string) => Promise<void>;
  onRenameSubject: (
    subjectId: string,
    nameAm: string,
    nameEn?: string,
  ) => Promise<void>;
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

function SubScreenHeader({
  title,
  onBack,
  backLabel,
  extra,
}: {
  title: string;
  onBack: () => void;
  backLabel: string;
  extra?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <h2 className="text-[20px] font-bold text-foreground leading-tight truncate">
          {title}
        </h2>
        {extra}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onBack}
        className="shrink-0"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{backLabel}</span>
      </Button>
    </div>
  );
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
  const [editingPriceGradeId, setEditingPriceGradeId] = useState<string | null>(
    null,
  );
  const [editPriceBirr, setEditPriceBirr] = useState('');
  const [confirmDeleteGradeId, setConfirmDeleteGradeId] = useState<
    string | null
  >(null);

  // Subjects sub-screen state
  const [newSubjectNameAm, setNewSubjectNameAm] = useState('');
  const [newSubjectNameEn, setNewSubjectNameEn] = useState('');
  const [showHiddenSubjects, setShowHiddenSubjects] = useState(false);
  const [renamingSubjectId, setRenamingSubjectId] = useState<string | null>(
    null,
  );
  const [renameSubjectAm, setRenameSubjectAm] = useState('');
  const [renameSubjectEn, setRenameSubjectEn] = useState('');

  // Defaults & backup days forms
  const [defaultHoursPerWeek, setDefaultHoursPerWeek] = useState(
    String(settings.defaultHoursPerWeek ?? DEFAULT_HOURS_PER_WEEK),
  );
  const [defaultHoursSaved, setDefaultHoursSaved] = useState(false);
  const [backupEveryDays, setBackupEveryDays] = useState(
    String(settings.backupEveryDays),
  );
  const [backupDaysSaved, setBackupDaysSaved] = useState(false);

  // Profile & parent message note state
  const [profileName, setProfileName] = useState(settings.teacherName ?? '');
  const [profileLanguage, setProfileLanguage] = useState<Language>(
    settings.language ?? 'am',
  );
  const [profileSaved, setProfileSaved] = useState(false);
  const [paymentNote, setPaymentNote] = useState(settings.paymentNote ?? '');
  const [paymentNoteSaved, setPaymentNoteSaved] = useState(false);

  // Keep form inputs in sync when settings update via liveQuery (e.g. after restore)
  useEffect(() => {
    setDefaultHoursPerWeek(
      String(settings.defaultHoursPerWeek ?? DEFAULT_HOURS_PER_WEEK),
    );
    setBackupEveryDays(String(settings.backupEveryDays));
    setPaymentNote(settings.paymentNote ?? '');
    setProfileName(settings.teacherName ?? '');
    setProfileLanguage(settings.language ?? 'am');
  }, [
    settings.defaultHoursPerWeek,
    settings.backupEveryDays,
    settings.paymentNote,
    settings.teacherName,
    settings.language,
  ]);

  // Backup & restore state
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showEraseModal, setShowEraseModal] = useState(false);

  // Change PIN state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);

  // Change security question state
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
    setQMsg(t('settings.questionUpdated'));
  }

  async function handleAddGradeSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nameAm = newGradeNameAm.trim();
    if (!nameAm) return;
    const nameEn = newGradeNameEn.trim() || undefined;
    const priceBirr = newGradePriceBirr.trim()
      ? Number(newGradePriceBirr)
      : NaN;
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
    await onRenameSubject(
      subjectId,
      nameAm,
      renameSubjectEn.trim() || undefined,
    );
    setRenamingSubjectId(null);
    setRenameSubjectAm('');
    setRenameSubjectEn('');
  }

  async function handleSaveDefaultHours(e: React.FormEvent) {
    e.preventDefault();
    await onUpdateSettings({
      defaultHoursPerWeek: normalizeHoursPerWeek(
        Number(defaultHoursPerWeek),
        DEFAULT_HOURS_PER_WEEK,
      ),
      defaultDueRule: 'all',
    });
    setDefaultHoursSaved(true);
    window.setTimeout(() => setDefaultHoursSaved(false), 2500);
  }

  async function handleSaveBackupDays(e: React.FormEvent) {
    e.preventDefault();
    await onUpdateSettings({
      backupEveryDays: Math.max(0, Number(backupEveryDays) || 0),
    });
    setBackupDaysSaved(true);
    window.setTimeout(() => setBackupDaysSaved(false), 2500);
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

  async function handleSavePaymentNote(e: React.FormEvent) {
    e.preventDefault();
    await onUpdateSettings({
      paymentNote: paymentNote.trim() || undefined,
    });
    setPaymentNoteSaved(true);
    window.setTimeout(() => setPaymentNoteSaved(false), 2500);
  }

  const orderedGrades = sortGrades(grades);
  const hiddenGradesCount = orderedGrades.filter((g) => !g.active).length;
  const hiddenSubjectsCount = subjects.filter((s) => !s.active).length;
  const effectiveShowHiddenGrades = showHiddenGrades && hiddenGradesCount > 0;
  const effectiveShowHiddenSubjects =
    showHiddenSubjects && hiddenSubjectsCount > 0;
  const visibleGrades = orderedGrades.filter(
    (g) => effectiveShowHiddenGrades || g.active,
  );
  const visibleSubjects = subjects.filter(
    (s) => effectiveShowHiddenSubjects || s.active,
  );
  const recentlyDeleted = getRecentlyDeletedEntries(sessions, payments);

  const activeGradesCount = grades.filter((g) => g.active).length;
  const activeSubjectsCount = subjects.filter((s) => s.active).length;
  const currentLanguageLabel =
    (settings.language ?? 'am') === 'en' ? 'English' : 'አማርኛ';
  const currentLockAfter =
    settings.lockAfterMinutes ?? DEFAULT_LOCK_AFTER_MINUTES;
  const currentLockShortLabel =
    currentLockAfter === 1
      ? t('settings.lockShort1Min')
      : currentLockAfter === 5
        ? t('settings.lockShort5Min')
        : currentLockAfter === 15
          ? t('settings.lockShort15Min')
          : t('settings.lockShortNever');
  const currentThemeLabel =
    settings.theme === 'light'
      ? t('settings.themeLight')
      : settings.theme === 'dark'
        ? t('settings.themeDark')
        : t('settings.themeAuto');
  const backupRowValue = settings.lastBackupAt
    ? formatEthiopianDate(settings.lastBackupAt.slice(0, 10), lang)
    : t('settings.backupNotYet');

  function renderScreen() {
    // 1. Profile
    if (subScreen === 'profile') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.profile')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
          />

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
                    ] as const satisfies ReadonlyArray<{
                      id: Language;
                      label: string;
                    }>
                  ).map((opt) => {
                    const selected = profileLanguage === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setProfileLanguage(opt.id)}
                        className={`min-h-[48px] rounded-[18px] px-3 py-2 text-center text-[15px] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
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

          <Expander title={t('settings.moreOptions')}>
            <form onSubmit={handleSavePaymentNote} className="space-y-3.5 pt-2">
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
              <Button type="submit" variant="accent" className="w-full">
                {paymentNoteSaved
                  ? t('common.saved')
                  : t('settings.saveMessageSettings')}
              </Button>
            </form>
          </Expander>
        </div>
      );
    }

    // 2. Security
    if (subScreen === 'security') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.security')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
          />

          <Card className="p-5 space-y-5">
            <div className="space-y-2.5">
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
                  const selected = currentLockAfter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        void onUpdateSettings({ lockAfterMinutes: opt.value })
                      }
                      className={`min-h-[48px] rounded-[18px] px-3 py-2 text-center text-[14px] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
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

            <Separator />

            <form onSubmit={handleChangePinSubmit} className="space-y-3">
              <h3 className="text-[15px] font-bold text-foreground">
                {t('settings.changePin')}
              </h3>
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
                  setConfirmNewPin(
                    e.target.value.replace(/\D/g, '').slice(0, 4),
                  )
                }
                placeholder={t('settings.confirmNewPin')}
              />
              {pinMsg && (
                <p className="text-xs font-semibold text-foreground bg-secondary/80 rounded-[16px] px-3.5 py-2.5">
                  {pinMsg}
                </p>
              )}
              <Button type="submit" className="w-full">
                {t('settings.savePin')}
              </Button>
            </form>

            <Separator />

            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={onLockNow}
              className="w-full"
            >
              <Lock className="w-4 h-4" />
              <span>{t('settings.lockNow')}</span>
            </Button>
          </Card>

          <Expander title={t('settings.moreOptions')}>
            <form
              onSubmit={handleChangeQuestionSubmit}
              className="space-y-3 pt-2"
            >
              <h3 className="text-[15px] font-bold text-foreground">
                {t('settings.securityQuestion')}
              </h3>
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
              {qMsg && (
                <p className="text-xs font-semibold text-foreground bg-secondary/80 rounded-[16px] px-3.5 py-2.5">
                  {qMsg}
                </p>
              )}
              <Button type="submit" className="w-full">
                {t('settings.saveSecurityQuestion')}
              </Button>
            </form>
          </Expander>
        </div>
      );
    }

    // 3. Prices and grades
    if (subScreen === 'prices_and_grades') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.pricesAndGrades')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
          />

          <Card className="p-5 space-y-4">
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
                          <Badge
                            variant="money"
                            className="px-3 py-1 text-[13px] shrink-0"
                          >
                            {formatBirr(currentPrice.pricePerHour)}{' '}
                            {t('common.birrPerHour')}
                          </Badge>
                        ) : (
                          <Badge
                            variant="muted"
                            className="px-3 py-1 text-xs shrink-0"
                          >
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
                              onClick={() =>
                                void handleSaveGradeRename(grade.id)
                              }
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
                              onClick={() =>
                                void handleSaveGradePrice(grade.id)
                              }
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
                                ? String(
                                    santimToBirr(currentPrice.pricePerHour),
                                  )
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

            {hiddenGradesCount > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  aria-pressed={effectiveShowHiddenGrades}
                  onClick={() => setShowHiddenGrades((prev) => !prev)}
                  className={`inline-flex items-center rounded-full px-3.5 py-1.5 min-h-[36px] text-[13px] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
                    effectiveShowHiddenGrades
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-secondary/75 text-muted-foreground hover:bg-secondary'
                  }`}
                >
                  {t('common.hiddenCount', { count: hiddenGradesCount })}
                </button>
              </div>
            )}
          </Card>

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

          <Expander title={t('settings.moreOptions')}>
            <form onSubmit={handleSaveDefaultHours} className="space-y-3.5 pt-2">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-foreground">
                  {t('people.hoursPerWeek')}
                </label>
                <Input
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={defaultHoursPerWeek}
                  onChange={(e) => setDefaultHoursPerWeek(e.target.value)}
                  className="px-3 text-sm"
                />
                {(() => {
                  const parsed = Number(defaultHoursPerWeek);
                  const effectivePerWeek =
                    Number.isFinite(parsed) && parsed > 0
                      ? parsed
                      : DEFAULT_HOURS_PER_WEEK;
                  const monthlyHours =
                    Math.round(
                      getExpectedHoursForMonth(effectivePerWeek) * 10,
                    ) / 10;
                  return (
                    <p className="text-xs text-muted-foreground">
                      {t('people.hoursPerWeekLive', { hours: monthlyHours })}
                    </p>
                  );
                })()}
              </div>

              <Button type="submit" variant="accent" className="w-full">
                {defaultHoursSaved
                  ? t('common.saved')
                  : t('settings.saveDefaults')}
              </Button>
            </form>
          </Expander>
        </div>
      );
    }

    // 4. Subjects
    if (subScreen === 'subjects') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.subjects')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
          />

          <Card className="p-5 space-y-4">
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
                            onClick={() =>
                              void handleSaveSubjectRename(subject.id)
                            }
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
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="text-[16px] font-semibold text-foreground truncate">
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
                            {subject.active
                              ? t('common.hide')
                              : t('common.show')}
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {hiddenSubjectsCount > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  aria-pressed={effectiveShowHiddenSubjects}
                  onClick={() => setShowHiddenSubjects((prev) => !prev)}
                  className={`inline-flex items-center rounded-full px-3.5 py-1.5 min-h-[36px] text-[13px] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
                    effectiveShowHiddenSubjects
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-secondary/75 text-muted-foreground hover:bg-secondary'
                  }`}
                >
                  {t('common.hiddenCount', { count: hiddenSubjectsCount })}
                </button>
              </div>
            )}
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
              <Button
                type="submit"
                variant="accent"
                size="lg"
                className="w-full"
              >
                {t('settings.addSubjectButton')}
              </Button>
            </form>
          </Card>
        </div>
      );
    }

    // 5. Backup and data
    if (subScreen === 'backup_and_data') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.backupAndData')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
            extra={
              <HelpButton
                titleKey="help.backupTitle"
                bodyKeys={['help.backupP1', 'help.backupP2']}
              />
            }
          />

          <Card className="p-5 space-y-4">
            {settings.lastBackupAt && (
              <p className="text-xs text-muted-foreground">
                {t('settings.lastBackup', {
                  date: formatEthiopianDate(
                    settings.lastBackupAt.slice(0, 10),
                    lang,
                  ),
                })}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button
                type="button"
                size="lg"
                onClick={() => void handleBackupClick()}
                className="w-full"
              >
                <Download className="w-4 h-4" />
                <span>{t('home.backupNow')}</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="lg"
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
          </Card>

          <Expander title={t('settings.moreOptions')}>
            <div className="space-y-4 pt-2">
              {/* Backup reminder days */}
              <form onSubmit={handleSaveBackupDays} className="space-y-2.5">
                <label className="block text-sm font-semibold text-foreground">
                  {t('settings.backupDaysLabel')}
                </label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min="0"
                    value={backupEveryDays}
                    onChange={(e) => setBackupEveryDays(e.target.value)}
                    className="flex-1 px-3 text-sm"
                  />
                  <Button type="submit" variant="accent" size="sm">
                    {backupDaysSaved ? t('common.saved') : t('common.save')}
                  </Button>
                </div>
              </form>

              <Separator />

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
              <div className="rounded-[18px] overflow-hidden bg-secondary/55">
                <ListRow
                  title={t('settings.recentlyDeleted')}
                  value={
                    recentlyDeleted.length > 0
                      ? t('settings.recentlyDeletedCount', {
                          count: recentlyDeleted.length,
                        })
                      : t('settings.recentlyDeletedEmpty')
                  }
                  onClick={() => setSubScreen('recently_deleted')}
                />
              </div>

              {import.meta.env.DEV && onLoadDemoData && (
                <>
                  <Separator />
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
                </>
              )}
            </div>
          </Expander>
        </div>
      );
    }

    // 5b. Recently deleted
    if (subScreen === 'recently_deleted') {
      const familyById = new Map(families.map((f) => [f.id, f]));
      const studentById = new Map(students.map((s) => [s.id, s]));
      const subjectById = new Map(subjects.map((s) => [s.id, s]));

      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.recentlyDeleted')}
            onBack={() => setSubScreen('backup_and_data')}
            backLabel={t('common.back')}
          />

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
                const formattedDeletedDate = /^\d{4}-\d{2}-\d{2}$/.test(
                  deletedDateStr,
                )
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
                            {t('settings.deletedOn', {
                              date: formattedDeletedDate,
                            })}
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
                          {t('settings.deletedOn', {
                            date: formattedDeletedDate,
                          })}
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

    // 6. Appearance
    if (subScreen === 'appearance') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.appearance')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
          />

          <Card className="p-5 space-y-3">
            <div className="text-sm font-semibold text-foreground">
              {t('settings.theme')}
            </div>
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
                    onClick={() => void onUpdateSettings({ theme: opt.id })}
                    className={`min-h-[48px] rounded-[18px] px-2 py-2 text-center text-[14px] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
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
          </Card>
        </div>
      );
    }

    // 7. Help
    if (subScreen === 'help') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.help')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
          />

          <Card className="p-5 space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t('settings.helpTourDescription')}
            </p>
            <Button
              type="button"
              size="lg"
              onClick={onShowTour}
              className="w-full"
            >
              <Compass className="w-4 h-4" />
              <span>{t('settings.showTourAgain')}</span>
            </Button>
          </Card>
        </div>
      );
    }

    // Main Settings screen: short list of 7 rows + Danger zone at the bottom
    const mainRows = [
      {
        id: 'profile',
        icon: <User className="w-4 h-4" />,
        title: t('settings.profile'),
        value: currentLanguageLabel,
      },
      {
        id: 'security',
        icon: <Shield className="w-4 h-4" />,
        title: t('settings.security'),
        value: currentLockShortLabel,
      },
      {
        id: 'prices_and_grades',
        icon: <Tag className="w-4 h-4" />,
        title: t('settings.pricesAndGrades'),
        value: t('settings.gradesCount', { count: activeGradesCount }),
      },
      {
        id: 'subjects',
        icon: <BookOpen className="w-4 h-4" />,
        title: t('settings.subjects'),
        value: t('settings.subjectsCount', { count: activeSubjectsCount }),
      },
      {
        id: 'backup_and_data',
        icon: <HardDrive className="w-4 h-4" />,
        title: t('settings.backupAndData'),
        value: backupRowValue,
      },
      {
        id: 'appearance',
        icon: <Palette className="w-4 h-4" />,
        title: t('settings.appearance'),
        value: currentThemeLabel,
      },
      {
        id: 'help',
        icon: <HelpCircle className="w-4 h-4" />,
        title: t('settings.help'),
        value: t('settings.helpTourValue'),
      },
    ] as const satisfies ReadonlyArray<{
      id: SettingsSubScreen;
      icon: React.ReactNode;
      title: string;
      value: string;
    }>;

    return (
      <div className="space-y-5 pb-12">
        <h2 className="text-[20px] font-bold text-foreground leading-tight">
          {t('settings.title')}
        </h2>

        <Card className="overflow-hidden">
          {mainRows.map((row, idx) => (
            <div key={row.id}>
              {idx > 0 && <Separator />}
              <ListRow
                data-testid={`settings-row-${row.id}`}
                icon={row.icon}
                title={row.title}
                value={row.value}
                onClick={() => setSubScreen(row.id)}
              />
            </div>
          ))}
        </Card>

        {/* Danger zone */}
        <div className="space-y-2 pt-2">
          <div className="text-[12px] font-bold uppercase tracking-wide text-due-fg px-1">
            {t('settings.dangerZone')}
          </div>
          <Card className="overflow-hidden border-due-fg/25">
            <ListRow
              data-testid="settings-row-danger-erase"
              tone="danger"
              icon={<Trash2 className="w-4 h-4" />}
              title={t('settings.eraseAllData')}
              onClick={() => setShowEraseModal(true)}
            />
          </Card>
        </div>
      </div>
    );
  }

  return (
    <>
      {renderScreen()}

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
    </>
  );
}
