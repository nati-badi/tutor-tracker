import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Compass,
  Download,
  HardDrive,
  HelpCircle,
  KeyRound,
  Lock,
  Palette,
  Plus,
  RotateCcw,
  Shield,
  ShieldCheck,
  ShieldQuestion,
  Tag,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { BottomSheet } from '@/components/ui/bottom-sheet';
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
import { ListRow } from '@/components/ui/list-row';
import { Separator } from '@/components/ui/separator';
import { SubViewTopBar } from '@/components/ui/top-bar';
import {
  getDateSectionHeader,
  getWordSectionHeader,
} from '../logic/scrollIndex';
import { Textarea } from '@/components/ui/textarea';
import { hapticSelection } from '@/lib/haptics';
import { useDepthBackHandler } from '@/lib/useBackHandler';
import { EraseAllDataModal } from '../components/EraseAllDataModal';
import { HelpButton } from '../components/HelpButton';
import { RestoreBackupModal } from '../components/RestoreBackupModal';
import type {
  AmharicFont,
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
import {
  formatEthiopianDate,
  getTodayGregorian,
  gregorianToUnixDays,
} from '../logic/dates';
import {
  validateBackupDaysInput,
  validatePositiveBirr,
} from '../logic/formValidation';
import { birrToSantim, formatBirr, santimToBirr } from '../logic/money';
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
  sortSubjects,
  validateItemName,
} from '../logic/settingsRules';
import {
  getRecentlyDeletedEntries,
  type RecentlyDeletedEntry,
} from '../logic/softDelete';
import type { StorageProtectionStatus } from '../logic/storage';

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
    name: string;
    initialPriceSantim?: number;
  }) => Promise<void>;
  onRenameGrade: (gradeId: string, name: string) => Promise<void>;
  onToggleGradeActive: (gradeId: string, active: boolean) => Promise<void>;
  onDeleteGrade: (gradeId: string) => Promise<void>;
  onSetGradePrice: (gradeId: string, pricePerHourSantim: number) => Promise<void>;
  onAddSubject: (name: string) => Promise<void>;
  onRenameSubject: (subjectId: string, name: string) => Promise<void>;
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
  onSubViewChange?: (inSubView: boolean) => void;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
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
    <SubViewTopBar
      title={title}
      onBack={onBack}
      backLabel={backLabel}
      rightAction={extra}
    />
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
  onSubViewChange,
  canInstallApp,
  onInstallApp,
}: SettingsScreenProps) {
  const { lang, t } = useI18n();
  const today = getTodayGregorian();
  const [subScreen, setSubScreen] = useState<SettingsSubScreen>('main');

  useEffect(() => {
    onSubViewChange?.(subScreen !== 'main');
    return () => onSubViewChange?.(false);
  }, [subScreen, onSubViewChange]);

  const subScreenDepth =
    subScreen === 'main' ? 0 : subScreen === 'recently_deleted' ? 2 : 1;
  useDepthBackHandler(subScreenDepth, () => {
    if (subScreen === 'recently_deleted') {
      setSubScreen('backup_and_data');
    } else {
      setSubScreen('main');
    }
  });

  // Prices & grades state
  const [showHiddenGrades, setShowHiddenGrades] = useState(false);
  const [addGradeOpen, setAddGradeOpen] = useState(false);
  const [newGradeName, setNewGradeName] = useState('');
  const [newGradeNameTouched, setNewGradeNameTouched] = useState(false);
  const [newGradePriceBirr, setNewGradePriceBirr] = useState('');
  const [newGradePriceTouched, setNewGradePriceTouched] = useState(false);

  const [editingGradeId, setEditingGradeId] = useState<string | null>(null);
  const [editPriceBirr, setEditPriceBirr] = useState('');
  const [editPriceTouched, setEditPriceTouched] = useState(false);
  const [editGradeName, setEditGradeName] = useState('');
  const [editGradeNameTouched, setEditGradeNameTouched] = useState(false);
  const [confirmDeleteGrade, setConfirmDeleteGrade] = useState(false);

  // Subjects state
  const [showHiddenSubjects, setShowHiddenSubjects] = useState(false);
  const [addSubjectOpen, setAddSubjectOpen] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectNameTouched, setNewSubjectNameTouched] = useState(false);

  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubjectName, setEditSubjectName] = useState('');
  const [editSubjectNameTouched, setEditSubjectNameTouched] = useState(false);

  // Backup days form
  const [backupEveryDays, setBackupEveryDays] = useState(
    String(settings.backupEveryDays),
  );
  const [backupDaysSaved, setBackupDaysSaved] = useState(false);
  const [savingBackupDays, setSavingBackupDays] = useState(false);
  const savingBackupDaysRef = useRef(false);

  // Profile & parent message note state
  const [profileName, setProfileName] = useState(settings.teacherName ?? '');
  const [profileLanguage, setProfileLanguage] = useState<Language>(
    settings.language ?? 'am',
  );
  const [profileSaved, setProfileSaved] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const savingProfileRef = useRef(false);
  const [paymentNote, setPaymentNote] = useState(settings.paymentNote ?? '');
  const [paymentNoteSaved, setPaymentNoteSaved] = useState(false);
  const [savingPaymentNote, setSavingPaymentNote] = useState(false);
  const savingPaymentNoteRef = useRef(false);

  // Keep form inputs in sync when settings update via liveQuery (e.g. after restore)
  useEffect(() => {
    setBackupEveryDays(String(settings.backupEveryDays));
    setPaymentNote(settings.paymentNote ?? '');
    setProfileName(settings.teacherName ?? '');
    setProfileLanguage(settings.language ?? 'am');
  }, [
    settings.backupEveryDays,
    settings.paymentNote,
    settings.teacherName,
    settings.language,
  ]);

  // Backup & restore state
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const backingUpRef = useRef(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showProtectionSheet, setShowProtectionSheet] = useState(false);
  const [showEraseModal, setShowEraseModal] = useState(false);

  // Security sheets state
  const [securitySheet, setSecuritySheet] = useState<
    null | 'pin' | 'lock' | 'question'
  >(null);
  const [securityStatus, setSecurityStatus] = useState<string | null>(null);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);

  const [draftLockAfter, setDraftLockAfter] = useState<LockAfterMinutes>(
    settings.lockAfterMinutes ?? DEFAULT_LOCK_AFTER_MINUTES,
  );

  const [qCurrentPin, setQCurrentPin] = useState('');
  const [qSelectedId, setQSelectedId] = useState(SECURITY_QUESTIONS[0].id);
  const [qCustom, setQCustom] = useState('');
  const [qAnswer, setQAnswer] = useState('');
  const [qMsg, setQMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [gradesStatus, setGradesStatus] = useState<string | null>(null);
  const [subjectsStatus, setSubjectsStatus] = useState<string | null>(null);

  async function handleBackupClick() {
    if (backingUpRef.current) return;
    backingUpRef.current = true;
    setBackingUp(true);
    setBackupStatus(null);
    setFormError(null);
    try {
      const result = await onBackupNow();
      if (result === 'shared') {
        setBackupStatus(t('settings.backupShared'));
      } else if (result === 'downloaded') {
        setBackupStatus(t('settings.backupDownloaded'));
      } else {
        setBackupStatus(t('settings.backupCancelled'));
      }
    } catch (err) {
      setFormError(getSaveErrorMessage(err, t));
    } finally {
      backingUpRef.current = false;
      setBackingUp(false);
    }
  }

  function openSecurityPinSheet() {
    setCurrentPin('');
    setNewPin('');
    setConfirmNewPin('');
    setPinMsg(null);
    setSheetError(null);
    setSecuritySheet('pin');
  }

  function openSecurityLockSheet() {
    setDraftLockAfter(settings.lockAfterMinutes ?? DEFAULT_LOCK_AFTER_MINUTES);
    setSheetError(null);
    setSecuritySheet('lock');
  }

  function openSecurityQuestionSheet() {
    setQCurrentPin('');
    setQSelectedId(SECURITY_QUESTIONS[0].id);
    setQCustom('');
    setQAnswer('');
    setQMsg(null);
    setSheetError(null);
    setSecuritySheet('question');
  }

  async function handleChangePinSave() {
    setPinMsg(null);
    setSheetError(null);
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
    try {
      const salt = generateSalt();
      const hash = await hashSecret(newPin, salt);
      await onUpdateSettings({ pinHash: hash, pinSalt: salt });
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      setSecuritySheet(null);
      setSecurityStatus(t('settings.pinUpdated'));
    } catch (err) {
      setSheetError(getSaveErrorMessage(err, t));
    }
  }

  async function handleLockAfterSave() {
    setSheetError(null);
    try {
      await onUpdateSettings({ lockAfterMinutes: draftLockAfter });
      setSecuritySheet(null);
      setSecurityStatus(t('toast.settingsSaved'));
    } catch (err) {
      setSheetError(getSaveErrorMessage(err, t));
    }
  }

  async function handleChangeQuestionSave() {
    setQMsg(null);
    setSheetError(null);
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
    try {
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
      setSecuritySheet(null);
      setSecurityStatus(t('settings.questionUpdated'));
    } catch (err) {
      setSheetError(getSaveErrorMessage(err, t));
    }
  }

  function formatNameValidationError(
    code: 'empty' | 'duplicate' | null,
    showEmpty: boolean,
  ): string | null {
    if (code === 'duplicate') {
      return t('validation.duplicateName');
    }
    if (code === 'empty' && showEmpty) {
      return t('validation.enterName');
    }
    return null;
  }

  function openAddGradeSheet() {
    setNewGradeName('');
    setNewGradeNameTouched(false);
    setNewGradePriceBirr('');
    setNewGradePriceTouched(false);
    setSheetError(null);
    setAddGradeOpen(true);
  }

  async function handleAddGradeSave() {
    setSheetError(null);
    setNewGradeNameTouched(true);
    setNewGradePriceTouched(true);
    const nameError = validateItemName({
      value: newGradeName,
      existingItems: grades,
      lang,
    });
    if (nameError !== null) return;
    if (validatePositiveBirr(newGradePriceBirr, true) !== null) {
      return;
    }

    const initialPriceSantim = birrToSantim(Number(newGradePriceBirr.trim()));

    try {
      await onAddGrade({ name: newGradeName.trim(), initialPriceSantim });
      setAddGradeOpen(false);
      setGradesStatus(t('toast.gradeSaved'));
    } catch (err) {
      setSheetError(getSaveErrorMessage(err, t));
    }
  }

  function openEditGradeSheet(grade: Grade) {
    const currentPrice = getCurrentGradePrice(gradePrices, grade.id, today);
    setEditingGradeId(grade.id);
    setEditPriceBirr(
      currentPrice ? String(santimToBirr(currentPrice.pricePerHour)) : '',
    );
    setEditPriceTouched(false);
    setEditGradeName(getLocalizedName(grade, lang));
    setEditGradeNameTouched(false);
    setConfirmDeleteGrade(false);
    setSheetError(null);
  }

  async function handleEditGradeSave() {
    setSheetError(null);
    setEditGradeNameTouched(true);
    setEditPriceTouched(true);
    if (!editingGradeId) return;
    const grade = grades.find((g) => g.id === editingGradeId);
    if (!grade) return;

    const nameError = validateItemName({
      value: editGradeName,
      existingItems: grades,
      lang,
      excludeId: grade.id,
    });
    if (nameError !== null) return;

    if (validatePositiveBirr(editPriceBirr, true) !== null) {
      return;
    }

    try {
      const currentPrice = getCurrentGradePrice(gradePrices, grade.id, today);
      const nextSantim = birrToSantim(Number(editPriceBirr.trim()));
      if (!currentPrice || currentPrice.pricePerHour !== nextSantim) {
        await onSetGradePrice(grade.id, nextSantim);
      }

      const trimmedName = editGradeName.trim();
      const shownName = getLocalizedName(grade, lang);
      if (trimmedName !== shownName) {
        await onRenameGrade(grade.id, trimmedName);
      }

      setEditingGradeId(null);
      setGradesStatus(t('toast.gradeSaved'));
    } catch (err) {
      setSheetError(getSaveErrorMessage(err, t));
    }
  }

  function openAddSubjectSheet() {
    setNewSubjectName('');
    setNewSubjectNameTouched(false);
    setSheetError(null);
    setAddSubjectOpen(true);
  }

  async function handleAddSubjectSave() {
    setSheetError(null);
    setNewSubjectNameTouched(true);
    const nameError = validateItemName({
      value: newSubjectName,
      existingItems: subjects,
      lang,
    });
    if (nameError !== null) return;

    try {
      await onAddSubject(newSubjectName.trim());
      setAddSubjectOpen(false);
      setSubjectsStatus(t('toast.subjectSaved'));
    } catch (err) {
      setSheetError(getSaveErrorMessage(err, t));
    }
  }

  function openEditSubjectSheet(subject: Subject) {
    setEditingSubjectId(subject.id);
    setEditSubjectName(getLocalizedName(subject, lang));
    setEditSubjectNameTouched(false);
    setSheetError(null);
  }

  async function handleEditSubjectSave() {
    setSheetError(null);
    setEditSubjectNameTouched(true);
    if (!editingSubjectId) return;
    const subject = subjects.find((s) => s.id === editingSubjectId);
    if (!subject) return;

    const nameError = validateItemName({
      value: editSubjectName,
      existingItems: subjects,
      lang,
      excludeId: editingSubjectId,
    });
    if (nameError !== null) return;

    try {
      const trimmedName = editSubjectName.trim();
      const shownName = getLocalizedName(subject, lang);
      if (trimmedName !== shownName) {
        await onRenameSubject(editingSubjectId, trimmedName);
      }
      setEditingSubjectId(null);
      setSubjectsStatus(t('toast.subjectSaved'));
    } catch (err) {
      setSheetError(getSaveErrorMessage(err, t));
    }
  }

  async function handleSaveBackupDays(e: React.FormEvent) {
    e.preventDefault();
    if (savingBackupDaysRef.current) return;
    if (validateBackupDaysInput(backupEveryDays) !== null) return;
    savingBackupDaysRef.current = true;
    setSavingBackupDays(true);
    setFormError(null);
    try {
      await onUpdateSettings({
        backupEveryDays: Math.max(0, Number(backupEveryDays) || 0),
      });
      setBackupDaysSaved(true);
      window.setTimeout(() => setBackupDaysSaved(false), 2500);
    } catch (err) {
      setFormError(getSaveErrorMessage(err, t));
    } finally {
      savingBackupDaysRef.current = false;
      setSavingBackupDays(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (savingProfileRef.current) return;
    savingProfileRef.current = true;
    setSavingProfile(true);
    setFormError(null);
    try {
      await onUpdateSettings({
        teacherName: profileName.trim() || undefined,
        language: profileLanguage,
      });
      setProfileSaved(true);
      window.setTimeout(() => setProfileSaved(false), 2500);
    } catch (err) {
      setFormError(getSaveErrorMessage(err, t));
    } finally {
      savingProfileRef.current = false;
      setSavingProfile(false);
    }
  }

  async function handleSavePaymentNote(e: React.FormEvent) {
    e.preventDefault();
    if (savingPaymentNoteRef.current) return;
    savingPaymentNoteRef.current = true;
    setSavingPaymentNote(true);
    setFormError(null);
    try {
      await onUpdateSettings({
        paymentNote: paymentNote.trim() || undefined,
      });
      setPaymentNoteSaved(true);
      window.setTimeout(() => setPaymentNoteSaved(false), 2500);
    } catch (err) {
      setFormError(getSaveErrorMessage(err, t));
    } finally {
      savingPaymentNoteRef.current = false;
      setSavingPaymentNote(false);
    }
  }

  const orderedGrades = sortGrades(grades, lang);
  const orderedSubjects = sortSubjects(subjects, lang);
  const hiddenGradesCount = orderedGrades.filter((g) => !g.active).length;
  const hiddenSubjectsCount = orderedSubjects.filter((s) => !s.active).length;
  const effectiveShowHiddenGrades = showHiddenGrades && hiddenGradesCount > 0;
  const effectiveShowHiddenSubjects =
    showHiddenSubjects && hiddenSubjectsCount > 0;
  const visibleGrades = orderedGrades.filter(
    (g) => effectiveShowHiddenGrades || g.active,
  );
  const visibleSubjects = orderedSubjects.filter(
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
        : settings.theme === 'sage'
          ? t('settings.themeSage')
          : settings.theme === 'indigo'
            ? t('settings.themeIndigo')
            : t('settings.themeAuto');
  const backupRowValue = settings.lastBackupAt
    ? formatEthiopianDate(settings.lastBackupAt.slice(0, 10), lang)
    : t('settings.backupNotYet');

  const lastBackupSubtitle = (() => {
    if (!settings.lastBackupAt) {
      return t('settings.lastBackupNever');
    }
    const lastDate = settings.lastBackupAt.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lastDate)) {
      return t('settings.lastBackupNever');
    }
    const days = Math.max(
      0,
      gregorianToUnixDays(today) - gregorianToUnixDays(lastDate),
    );
    if (days === 0) {
      return t('settings.lastBackupToday');
    }
    return t('settings.lastBackupDaysAgo', { days });
  })();

  const protectionStatusLabel =
    storageStatus === 'protected'
      ? t('settings.dataProtectionProtected')
      : storageStatus === 'not_protected'
        ? t('settings.dataProtectionNotProtected')
        : t('settings.dataProtectionUnsupported');

  const editingGrade = editingGradeId
    ? grades.find((g) => g.id === editingGradeId) ?? null
    : null;
  const editingGradeDeletable = editingGrade
    ? canDeleteGrade(editingGrade.id, studentGrades, sessions, gradePrices)
    : false;

  const editingSubject = editingSubjectId
    ? subjects.find((s) => s.id === editingSubjectId) ?? null
    : null;

  function renderScreen() {
    // 1. Profile
    if (subScreen === 'profile') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.profile')}
            onBack={() => {
              setFormError(null);
              setSubScreen('main');
            }}
            backLabel={t('common.back')}
          />

          <Card className="p-5">
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-profile-name" optional className="text-sm">
                  {t('settings.yourName')}
                </FieldLabel>
                <Input
                  id="settings-profile-name"
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder={t('settings.teacherNamePlaceholder')}
                />
                <FieldHint>{t('settings.yourNameHint')}</FieldHint>
              </div>

              <div className="space-y-2.5">
                <FieldLabel required className="text-sm">
                  {t('settings.language')}
                </FieldLabel>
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
                        className={`min-h-[48px] rounded-[18px] px-3 py-2 text-center text-[0.9375rem] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
                          selected
                            ? 'pill-frosted-active font-bold'
                            : 'bg-surface-subtle text-foreground hover-surface-subtle'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <SaveErrorBanner message={formError} />

              <Button
                type="submit"
                size="lg"
                disabled={savingProfile}
                className="w-full"
              >
                {savingProfile
                  ? t('common.saving')
                  : profileSaved
                    ? t('common.saved')
                    : t('settings.saveProfile')}
              </Button>
            </form>
          </Card>

          <Card className="p-5">
            <form onSubmit={handleSavePaymentNote} className="space-y-3.5">
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-payment-note" optional className="text-sm">
                  {t('settings.paymentNote')}
                </FieldLabel>
                <Textarea
                  id="settings-payment-note"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  rows={3}
                  placeholder={t('settings.paymentNotePlaceholder')}
                  className="text-sm"
                />
              </div>
              <Button
                type="submit"
                variant="accent"
                disabled={savingPaymentNote}
                className="w-full"
              >
                {savingPaymentNote
                  ? t('common.saving')
                  : paymentNoteSaved
                    ? t('common.saved')
                    : t('settings.saveMessageSettings')}
              </Button>
            </form>
          </Card>
        </div>
      );
    }

    // 2. Security — three rows with current value, each opens a short sheet
    if (subScreen === 'security') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.security')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
          />

          <div className="bg-transparent">
            <ListRow
              data-testid="security-row-pin"
              icon={<KeyRound className="w-4 h-4" />}
              title={t('settings.pinLabel')}
              value={t('settings.changeAction')}
              onClick={openSecurityPinSheet}
            />
            <Separator />
            <ListRow
              data-testid="security-row-lock-after"
              icon={<Clock className="w-4 h-4" />}
              title={t('settings.lockAfterLabel')}
              value={currentLockShortLabel}
              onClick={openSecurityLockSheet}
            />
            <Separator />
            <ListRow
              data-testid="security-row-question"
              icon={<ShieldQuestion className="w-4 h-4" />}
              title={t('settings.securityQuestion')}
              value={t('settings.changeAction')}
              onClick={openSecurityQuestionSheet}
            />
          </div>

          {securityStatus && (
            <p
              role="status"
              className="text-xs font-semibold text-paid-fg bg-paid-bg rounded-[16px] px-3.5 py-2.5"
            >
              {securityStatus}
            </p>
          )}

          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={onLockNow}
            className="w-full"
          >
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('settings.lockNow')}</span>
          </Button>

          {/* Change PIN sheet */}
          <BottomSheet
            open={securitySheet === 'pin'}
            onOpenChange={(open) => {
              if (!open) setSecuritySheet(null);
            }}
            title={t('settings.changePin')}
            onSave={handleChangePinSave}
            data-testid="security-pin-sheet"
          >
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-current-pin" required className="text-sm">
                  {t('settings.currentPin')}
                </FieldLabel>
                <Input
                  id="settings-current-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={currentPin}
                  onChange={(e) =>
                    setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="••••"
                  aria-label={t('settings.currentPin')}
                />
              </div>
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-new-pin" required className="text-sm">
                  {t('settings.newPin')}
                </FieldLabel>
                <Input
                  id="settings-new-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={newPin}
                  onChange={(e) =>
                    setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="••••"
                  aria-label={t('settings.newPin')}
                />
                <FieldHint>{t('hint.pinExample')}</FieldHint>
              </div>
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-confirm-new-pin" required className="text-sm">
                  {t('settings.confirmNewPin')}
                </FieldLabel>
                <Input
                  id="settings-confirm-new-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmNewPin}
                  onChange={(e) =>
                    setConfirmNewPin(
                      e.target.value.replace(/\D/g, '').slice(0, 4),
                    )
                  }
                  placeholder="••••"
                  aria-label={t('settings.confirmNewPin')}
                />
              </div>
              <FieldError message={pinMsg} />
              <SaveErrorBanner message={sheetError} />
            </div>
          </BottomSheet>

          {/* Lock timing sheet */}
          <BottomSheet
            open={securitySheet === 'lock'}
            onOpenChange={(open) => {
              if (!open) setSecuritySheet(null);
            }}
            title={t('settings.lockAfterLabel')}
            onSave={handleLockAfterSave}
            data-testid="security-lock-sheet"
          >
            <div className="space-y-3">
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
                  const selected = draftLockAfter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDraftLockAfter(opt.value)}
                      className={`min-h-[48px] rounded-[18px] px-3 py-2 text-center text-sm font-semibold leading-snug break-words transition-colors motion-reduce:transition-none cursor-pointer ${
                        selected
                          ? 'pill-frosted-active font-bold'
                          : 'bg-surface-subtle text-foreground hover-surface-subtle'
                      }`}
                    >
                      {t(opt.labelKey)}
                    </button>
                  );
                })}
              </div>
              <SaveErrorBanner message={sheetError} />
            </div>
          </BottomSheet>

          {/* Security question sheet */}
          <BottomSheet
            open={securitySheet === 'question'}
            onOpenChange={(open) => {
              if (!open) setSecuritySheet(null);
            }}
            title={t('settings.securityQuestion')}
            onSave={handleChangeQuestionSave}
            data-testid="security-question-sheet"
          >
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-q-pin" required className="text-sm">
                  {t('settings.currentPin')}
                </FieldLabel>
                <Input
                  id="settings-q-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={qCurrentPin}
                  onChange={(e) =>
                    setQCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="••••"
                  aria-label={t('settings.currentPin')}
                />
              </div>
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-q-select" required className="text-sm">
                  {t('firstStart.pickQuestion')}
                </FieldLabel>
                <select
                  id="settings-q-select"
                  value={qSelectedId}
                  onChange={(e) => setQSelectedId(e.target.value)}
                  className="w-full min-h-[48px] rounded-[18px] border border-input bg-input-bg px-3.5 text-sm text-foreground"
                >
                  {SECURITY_QUESTIONS.map((q) => (
                    <option key={q.id} value={q.id}>
                      {lang === 'en' ? q.en : q.am}
                    </option>
                  ))}
                  <option value="custom">{t('settings.writeOwnQuestion')}</option>
                </select>
              </div>
              {qSelectedId === 'custom' && (
                <div className="space-y-1.5">
                  <FieldLabel htmlFor="settings-q-custom" required className="text-sm">
                    {t('settings.customQuestion')}
                  </FieldLabel>
                  <Input
                    id="settings-q-custom"
                    type="text"
                    value={qCustom}
                    onChange={(e) => setQCustom(e.target.value)}
                    placeholder={t('settings.customQuestion')}
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-q-answer" required className="text-sm">
                  {t('settings.answer')}
                </FieldLabel>
                <Input
                  id="settings-q-answer"
                  type="password"
                  value={qAnswer}
                  onChange={(e) => setQAnswer(e.target.value)}
                  placeholder={t('settings.answer')}
                  aria-label={t('settings.answer')}
                />
              </div>
              <FieldError message={qMsg} />
              <SaveErrorBanner message={sheetError} />
            </div>
          </BottomSheet>
        </div>
      );
    }

    // 3. Prices and grades — one row per grade + Add grade, sheet on tap
    if (subScreen === 'prices_and_grades') {
      const editPriceCode = validatePositiveBirr(editPriceBirr, true);
      const editPriceErr =
        editPriceCode === 'must_be_positive' ||
        (editPriceCode === 'required' && editPriceTouched)
          ? t('validation.invalidPrice')
          : null;
      const newGradePriceCode = validatePositiveBirr(newGradePriceBirr, true);
      const newGradePriceErr =
        newGradePriceCode === 'must_be_positive' ||
        (newGradePriceCode === 'required' && newGradePriceTouched)
          ? t('validation.invalidPrice')
          : null;
      const newGradeNameCode = validateItemName({
        value: newGradeName,
        existingItems: grades,
        lang,
      });
      const newGradeNameErr = formatNameValidationError(
        newGradeNameCode,
        newGradeNameTouched,
      );
      const editGradeNameCode = editingGrade
        ? validateItemName({
            value: editGradeName,
            existingItems: grades,
            lang,
            excludeId: editingGrade.id,
          })
        : null;
      const editGradeNameErr = formatNameValidationError(
        editGradeNameCode,
        editGradeNameTouched,
      );

      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.pricesAndGrades')}
            onBack={() => {
              setFormError(null);
              setGradesStatus(null);
              setSubScreen('main');
            }}
            backLabel={t('common.back')}
          />

          {gradesStatus && (
            <p
              role="status"
              className="text-xs font-semibold text-paid-fg bg-paid-bg rounded-[16px] px-3.5 py-2.5"
            >
              {gradesStatus}
            </p>
          )}

          {visibleGrades.length === 0 ? (
            <Card className="p-6 text-center">
              <p className="text-sm text-muted-foreground">
                {t('settings.noGrades')}
              </p>
            </Card>
          ) : (
            <div className="bg-transparent">
              {visibleGrades.map((grade, idx) => {
                const currentPrice = getCurrentGradePrice(
                  gradePrices,
                  grade.id,
                  today,
                );
                const valueLabel = currentPrice
                  ? `${formatBirr(currentPrice.pricePerHour)} ${t('common.birr')}`
                  : t('settings.noPrice');

                return (
                  <div key={grade.id}>
                    {idx > 0 && <Separator />}
                    <ListRow
                      data-testid={`grade-row-${grade.id}`}
                      title={getLocalizedName(grade, lang)}
                      value={
                        !grade.active
                          ? `${valueLabel} · ${t('common.hidden')}`
                          : valueLabel
                      }
                      onClick={() => openEditGradeSheet(grade)}
                      className={!grade.active ? 'opacity-65' : undefined}
                    />
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              data-testid="add-grade-button"
              onClick={openAddGradeSheet}
              className="flex-1"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('settings.addGradeAction')}</span>
            </Button>

            {hiddenGradesCount > 0 && (
              <button
                type="button"
                data-testid="hidden-grades-chip"
                aria-pressed={effectiveShowHiddenGrades}
                onClick={() => setShowHiddenGrades((prev) => !prev)}
                className={`inline-flex items-center rounded-full px-3.5 py-2 min-h-[44px] text-[0.8125rem] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
                  effectiveShowHiddenGrades
                    ? 'pill-frosted-active font-bold'
                    : 'bg-surface-subtle text-muted-foreground hover-surface-subtle'
                }`}
              >
                {t('common.hiddenCount', { count: hiddenGradesCount })}
              </button>
            )}
          </div>

          {gradePrices.length > 0 && (() => {
            const sortedPriceHistory = [...gradePrices].sort((a, b) =>
              b.fromDate.localeCompare(a.fromDate),
            );
            const gradeById = new Map(grades.map((g) => [g.id, g]));
            return (
              <div className="space-y-2 pt-2">
                <div className="text-xs font-bold uppercase tracking-[0.07em] text-muted-foreground">
                  {t('nav.history')}
                </div>
                <div className="bg-transparent">
                  {sortedPriceHistory.map((gp, idx) => {
                    const matchedGrade = gradeById.get(gp.gradeId);
                    const section = getDateSectionHeader(gp.fromDate, lang);
                    const prevSectionKey =
                      idx > 0
                        ? getDateSectionHeader(
                            sortedPriceHistory[idx - 1].fromDate,
                            lang,
                          ).key
                        : null;
                    const showSectionHeader = section.key !== prevSectionKey;
                    return (
                      <div key={gp.id}>
                        {showSectionHeader ? (
                          <div
                            className={`pb-1.5 text-[0.9375rem] font-bold text-accent-text ${
                              idx === 0 ? 'pt-1' : 'pt-5'
                            }`}
                          >
                            {section.label}
                          </div>
                        ) : (
                          <Separator />
                        )}
                        <ListRow
                          title={
                            matchedGrade
                              ? getLocalizedName(matchedGrade, lang)
                              : gp.gradeId
                          }
                          value={`${formatBirr(gp.pricePerHour)} ${t('common.birr')} · ${formatEthiopianDate(gp.fromDate, lang)}`}
                          showChevron={false}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Edit grade sheet: Name, Price, and a small Hide text button */}
          <BottomSheet
            open={editingGrade != null}
            onOpenChange={(open) => {
              if (!open) setEditingGradeId(null);
            }}
            title={editingGrade ? getLocalizedName(editingGrade, lang) : ''}
            onSave={handleEditGradeSave}
            saveDisabled={editPriceCode !== null || editGradeNameCode !== null}
            data-testid="edit-grade-sheet"
          >
            {editingGrade && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <FieldLabel htmlFor="settings-edit-grade-name" required className="text-sm">
                    {t('settings.nameLabel')}
                  </FieldLabel>
                  <Input
                    id="settings-edit-grade-name"
                    type="text"
                    required
                    value={editGradeName}
                    onChange={(e) => setEditGradeName(e.target.value)}
                    onBlur={() => setEditGradeNameTouched(true)}
                    aria-invalid={Boolean(editGradeNameErr)}
                    placeholder={
                      lang === 'en'
                        ? t('settings.gradeEnPlaceholder')
                        : t('settings.gradeAmPlaceholder')
                    }
                  />
                  <FieldError message={editGradeNameErr} />
                </div>

                <div className="space-y-1.5">
                  <FieldLabel htmlFor="settings-edit-grade-price" required className="text-sm">
                    {t('settings.priceLabel')}
                  </FieldLabel>
                  <Input
                    id="settings-edit-grade-price"
                    type="text"
                    inputMode="decimal"
                    required
                    value={editPriceBirr}
                    onChange={(e) => {
                      setEditPriceBirr(e.target.value);
                      setEditPriceTouched(true);
                    }}
                    onBlur={() => setEditPriceTouched(true)}
                    aria-invalid={Boolean(editPriceErr)}
                  />
                  <FieldHint>{t('hint.priceExample')}</FieldHint>
                  <FieldError message={editPriceErr} />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {t('settings.priceChangeNote')}
                  </p>
                </div>

                <SaveErrorBanner message={sheetError} />

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-testid="edit-grade-hide-button"
                    className="px-2 text-muted-foreground"
                    onClick={async () => {
                      await onToggleGradeActive(
                        editingGrade.id,
                        !editingGrade.active,
                      );
                      setEditingGradeId(null);
                    }}
                  >
                    {editingGrade.active ? t('common.hide') : t('common.show')}
                  </Button>
                  {editingGradeDeletable && !confirmDeleteGrade && (
                    <Button
                      type="button"
                      variant="destructiveSoft"
                      size="sm"
                      onClick={() => setConfirmDeleteGrade(true)}
                    >
                      {t('common.delete')}
                    </Button>
                  )}
                </div>

                {confirmDeleteGrade && (
                  <div className="rounded-[14px] bg-due-bg p-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-due-fg">
                      {t('settings.confirmDeleteGrade')}
                    </span>
                    <div className="flex gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmDeleteGrade(false)}
                      >
                        {t('common.cancel')}
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={async () => {
                          await onDeleteGrade(editingGrade.id);
                          setConfirmDeleteGrade(false);
                          setEditingGradeId(null);
                        }}
                      >
                        {t('common.delete')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </BottomSheet>

          {/* Add grade sheet */}
          <BottomSheet
            open={addGradeOpen}
            onOpenChange={setAddGradeOpen}
            title={t('settings.addNewGrade')}
            onSave={handleAddGradeSave}
            saveDisabled={newGradeNameCode !== null || newGradePriceCode !== null}
            data-testid="add-grade-sheet"
          >
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-add-grade-name" required className="text-sm">
                  {t('settings.nameLabel')}
                </FieldLabel>
                <Input
                  id="settings-add-grade-name"
                  type="text"
                  required
                  value={newGradeName}
                  onChange={(e) => setNewGradeName(e.target.value)}
                  onBlur={() => setNewGradeNameTouched(true)}
                  aria-invalid={Boolean(newGradeNameErr)}
                  placeholder={
                    lang === 'en'
                      ? t('settings.gradeEnPlaceholder')
                      : t('settings.gradeAmPlaceholder')
                  }
                />
                <FieldError message={newGradeNameErr} />
              </div>
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-add-grade-price" required className="text-sm">
                  {t('settings.priceLabel')}
                </FieldLabel>
                <Input
                  id="settings-add-grade-price"
                  type="text"
                  inputMode="decimal"
                  required
                  value={newGradePriceBirr}
                  onChange={(e) => {
                    setNewGradePriceBirr(e.target.value);
                    setNewGradePriceTouched(true);
                  }}
                  onBlur={() => setNewGradePriceTouched(true)}
                  aria-invalid={Boolean(newGradePriceErr)}
                />
                <FieldHint>{t('hint.priceExample')}</FieldHint>
                <FieldError message={newGradePriceErr} />
              </div>
              <SaveErrorBanner message={sheetError} />
            </div>
          </BottomSheet>
        </div>
      );
    }

    // 4. Subjects — one row per subject + Add subject, sheet on tap
    if (subScreen === 'subjects') {
      const newSubjectNameCode = validateItemName({
        value: newSubjectName,
        existingItems: subjects,
        lang,
      });
      const newSubjectNameErr = formatNameValidationError(
        newSubjectNameCode,
        newSubjectNameTouched,
      );
      const editSubjectNameCode = editingSubject
        ? validateItemName({
            value: editSubjectName,
            existingItems: subjects,
            lang,
            excludeId: editingSubject.id,
          })
        : null;
      const editSubjectNameErr = formatNameValidationError(
        editSubjectNameCode,
        editSubjectNameTouched,
      );

      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.subjects')}
            onBack={() => {
              setSubjectsStatus(null);
              setSubScreen('main');
            }}
            backLabel={t('common.back')}
          />

          {subjectsStatus && (
            <p
              role="status"
              className="text-xs font-semibold text-paid-fg bg-paid-bg rounded-[16px] px-3.5 py-2.5"
            >
              {subjectsStatus}
            </p>
          )}

          <div className="bg-transparent">
            {visibleSubjects.map((subject, idx) => {
              const name = getLocalizedName(subject, lang);
              const section = getWordSectionHeader(name);
              const prevSectionKey =
                idx > 0
                  ? getWordSectionHeader(
                      getLocalizedName(visibleSubjects[idx - 1], lang),
                    ).key
                  : null;
              const showSectionHeader = section.key !== prevSectionKey;
              return (
                <div key={subject.id}>
                  {showSectionHeader ? (
                    <div
                      className={`pb-1.5 text-[0.9375rem] font-bold text-accent-text ${
                        idx === 0 ? 'pt-1' : 'pt-5'
                      }`}
                    >
                      {section.label}
                    </div>
                  ) : (
                    <Separator />
                  )}
                  <ListRow
                    data-testid={`subject-row-${subject.id}`}
                    title={name}
                    value={!subject.active ? t('common.hidden') : undefined}
                    onClick={() => openEditSubjectSheet(subject)}
                    className={!subject.active ? 'opacity-65' : undefined}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              data-testid="add-subject-button"
              onClick={openAddSubjectSheet}
              className="flex-1"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('settings.addSubjectButton')}</span>
            </Button>

            {hiddenSubjectsCount > 0 && (
              <button
                type="button"
                data-testid="hidden-subjects-chip"
                aria-pressed={effectiveShowHiddenSubjects}
                onClick={() => setShowHiddenSubjects((prev) => !prev)}
                className={`inline-flex items-center rounded-full px-3.5 py-2 min-h-[44px] text-[0.8125rem] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
                  effectiveShowHiddenSubjects
                    ? 'pill-frosted-active font-bold'
                    : 'bg-surface-subtle text-muted-foreground hover-surface-subtle'
                }`}
              >
                {t('common.hiddenCount', { count: hiddenSubjectsCount })}
              </button>
            )}
          </div>

          {/* Edit subject sheet */}
          <BottomSheet
            open={editingSubject != null}
            onOpenChange={(open) => {
              if (!open) setEditingSubjectId(null);
            }}
            title={editingSubject ? getLocalizedName(editingSubject, lang) : ''}
            onSave={handleEditSubjectSave}
            saveDisabled={editSubjectNameCode !== null}
            data-testid="edit-subject-sheet"
          >
            {editingSubject && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <FieldLabel htmlFor="settings-edit-subject-name" required className="text-sm">
                    {t('settings.nameLabel')}
                  </FieldLabel>
                  <Input
                    id="settings-edit-subject-name"
                    type="text"
                    required
                    value={editSubjectName}
                    onChange={(e) => setEditSubjectName(e.target.value)}
                    onBlur={() => setEditSubjectNameTouched(true)}
                    aria-invalid={Boolean(editSubjectNameErr)}
                    placeholder={
                      lang === 'en'
                        ? t('settings.subjectEnPlaceholder')
                        : t('settings.subjectAmPlaceholder')
                    }
                  />
                  <FieldError message={editSubjectNameErr} />
                </div>

                <SaveErrorBanner message={sheetError} />

                <div className="pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-testid="edit-subject-hide-button"
                    className="px-2 text-muted-foreground"
                    onClick={async () => {
                      await onToggleSubjectActive(
                        editingSubject.id,
                        !editingSubject.active,
                      );
                      setEditingSubjectId(null);
                    }}
                  >
                    {editingSubject.active ? t('common.hide') : t('common.show')}
                  </Button>
                </div>
              </div>
            )}
          </BottomSheet>

          {/* Add subject sheet */}
          <BottomSheet
            open={addSubjectOpen}
            onOpenChange={setAddSubjectOpen}
            title={t('settings.addNewSubject')}
            onSave={handleAddSubjectSave}
            saveDisabled={newSubjectNameCode !== null}
            data-testid="add-subject-sheet"
          >
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <FieldLabel htmlFor="settings-add-subject-name" required className="text-sm">
                  {t('settings.nameLabel')}
                </FieldLabel>
                <Input
                  id="settings-add-subject-name"
                  type="text"
                  required
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  onBlur={() => setNewSubjectNameTouched(true)}
                  aria-invalid={Boolean(newSubjectNameErr)}
                  placeholder={
                    lang === 'en'
                      ? t('settings.subjectEnPlaceholder')
                      : t('settings.subjectAmPlaceholder')
                  }
                />
                <FieldError message={newSubjectNameErr} />
              </div>
              <SaveErrorBanner message={sheetError} />
            </div>
          </BottomSheet>
        </div>
      );
    }

    // 5. Backup and data — big "Back up now" + "Last backup: N days ago", rows below
    if (subScreen === 'backup_and_data') {
      const backupDaysErr =
        validateBackupDaysInput(backupEveryDays) !== null
          ? t('validation.invalidBackupDays')
          : null;

      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.backupAndData')}
            onBack={() => {
              setFormError(null);
              setSubScreen('main');
            }}
            backLabel={t('common.back')}
            extra={
              <HelpButton
                titleKey="help.backupTitle"
                bodyKeys={['help.backupP1', 'help.backupP2']}
              />
            }
          />

          <Card className="p-5 space-y-3 text-center">
            <Button
              type="button"
              size="lg"
              disabled={backingUp}
              onClick={() => void handleBackupClick()}
              className="w-full min-h-[56px] text-[1.0625rem]"
            >
              <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{backingUp ? t('common.loading') : t('home.backupNow')}</span>
            </Button>

            <p
              data-testid="last-backup-subtitle"
              className="text-[0.8125rem] font-medium text-muted-foreground"
            >
              {lastBackupSubtitle}
            </p>

            {backupStatus && (
              <p
                role="status"
                className="text-xs font-semibold text-paid-fg bg-paid-bg rounded-[16px] px-3.5 py-2.5 text-left"
              >
                {backupStatus}
              </p>
            )}
            <SaveErrorBanner message={formError} className="text-left" />
          </Card>

          <div className="bg-transparent">
            <ListRow
              data-testid="backup-row-restore"
              icon={<Upload className="w-4 h-4" />}
              title={t('settings.restoreFromBackup')}
              onClick={() => setShowRestoreModal(true)}
            />
            <Separator />
            <ListRow
              data-testid="backup-row-protection"
              icon={<ShieldCheck className="w-4 h-4" />}
              title={t('settings.dataProtection')}
              value={protectionStatusLabel}
              onClick={() => setShowProtectionSheet(true)}
            />
            <Separator />
            <ListRow
              data-testid="backup-row-deleted"
              icon={<Trash2 className="w-4 h-4" />}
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

          <Card className="p-5 space-y-4">
            <form onSubmit={handleSaveBackupDays} className="space-y-2" noValidate>
              <FieldLabel htmlFor="settings-backup-days" required className="text-sm">
                {t('settings.backupDaysLabel')}
              </FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="settings-backup-days"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={backupEveryDays}
                  onChange={(e) => setBackupEveryDays(e.target.value)}
                  aria-invalid={Boolean(backupDaysErr)}
                  className="flex-1 px-3 text-sm"
                />
                <Button
                  type="submit"
                  variant="accent"
                  size="sm"
                  disabled={savingBackupDays || Boolean(backupDaysErr)}
                >
                  {savingBackupDays
                    ? t('common.saving')
                    : backupDaysSaved
                      ? t('common.saved')
                      : t('common.save')}
                </Button>
              </div>
              <FieldHint>{t('hint.backupDaysExample')}</FieldHint>
              <FieldError message={backupDaysErr} />
            </form>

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
          </Card>

          <BottomSheet
            open={showProtectionSheet}
            onOpenChange={setShowProtectionSheet}
            title={t('settings.dataProtection')}
          >
            <div className="space-y-2.5 text-sm text-foreground">
              <p className="font-semibold">{protectionStatusLabel}</p>
              {storageStatus === 'not_protected' && (
                <p className="text-muted-foreground leading-relaxed">
                  {t('settings.dataProtectionWarning')}
                </p>
              )}
            </div>
          </BottomSheet>
        </div>
      );
    }

    // 5b. Recently deleted — grouped by day, each row shows what it was + Restore only
    if (subScreen === 'recently_deleted') {
      const familyById = new Map(families.map((f) => [f.id, f]));
      const studentById = new Map(students.map((s) => [s.id, s]));
      const subjectById = new Map(subjects.map((s) => [s.id, s]));

      const groupedByDay: Array<{
        day: string;
        entries: RecentlyDeletedEntry[];
      }> = [];
      for (const entry of recentlyDeleted) {
        const day = entry.deletedAt.slice(0, 10);
        const lastGroup = groupedByDay[groupedByDay.length - 1];
        if (lastGroup && lastGroup.day === day) {
          lastGroup.entries.push(entry);
        } else {
          groupedByDay.push({ day, entries: [entry] });
        }
      }

      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.recentlyDeleted')}
            onBack={() => setSubScreen('backup_and_data')}
            backLabel={t('common.back')}
          />

          {recentlyDeleted.length === 0 ? (
            <Card data-testid="recently-deleted-empty-state" className="p-6 text-center space-y-3">
              <div className="mx-auto w-12 h-12 rounded-[16px] bg-secondary flex items-center justify-center text-muted-foreground">
                <Trash2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <p className="text-base font-bold text-foreground break-words">
                  {t('settings.recentlyDeletedEmpty')}
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed break-words">
                  {t('settings.recentlyDeletedEmptyNext')}
                </p>
              </div>
            </Card>
          ) : (
            <div className="space-y-4">
              {groupedByDay.map((group) => {
                const dayHeader = /^\d{4}-\d{2}-\d{2}$/.test(group.day)
                  ? formatEthiopianDate(group.day, lang)
                  : group.day;

                return (
                  <section
                    key={group.day}
                    data-testid={`deleted-group-${group.day}`}
                    className="space-y-2"
                  >
                    <h3 className="text-[0.9375rem] font-bold text-accent-text pt-2">
                      {dayHeader}
                    </h3>
                    <div className="bg-transparent">
                      {group.entries.map((entry, idx) => {
                        if (entry.kind === 'session') {
                          const { session } = entry;
                          const student = studentById.get(session.studentId);
                          const subject = subjectById.get(session.subjectId);
                          const label = `${student?.name ?? t('history.studentFallback')} · ${
                            subject
                              ? getLocalizedName(subject, lang)
                              : t('history.subjectFallback')
                          }`;

                          return (
                            <div key={`session:${entry.id}`}>
                              {idx > 0 && <Separator />}
                              <div className="py-3 flex flex-wrap items-center justify-between gap-3">
                                <span className="text-[0.9375rem] font-semibold text-foreground break-words min-w-0 flex-1">
                                  {label}
                                </span>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    void onRestoreSession(session.id)
                                  }
                                  className="shrink-0"
                                >
                                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                                  <span>{t('settings.restoreItem')}</span>
                                </Button>
                              </div>
                            </div>
                          );
                        }

                        const { payment } = entry;
                        const family = familyById.get(payment.familyId);
                        const label = `${t('history.paymentLabel')} · ${
                          family?.name ?? t('history.familyFallback')
                        }`;

                        return (
                          <div key={`payment:${entry.id}`}>
                            {idx > 0 && <Separator />}
                            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                              <span className="text-[0.9375rem] font-semibold text-foreground break-words min-w-0 flex-1">
                                {label}
                              </span>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  void onRestorePayment(payment.id)
                                }
                                className="shrink-0"
                              >
                                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>{t('settings.restoreItem')}</span>
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    // 6. Appearance
    if (subScreen === 'appearance') {
      const themeOptions = [
        {
          id: 'auto',
          labelKey: 'settings.themeAuto',
          bg: 'linear-gradient(135deg, #F2F5F4 50%, #0E1416 50%)',
          surface: 'linear-gradient(135deg, #FFFFFF 50%, #161E21 50%)',
          accent: '#3B96A1',
        },
        {
          id: 'light',
          labelKey: 'settings.themeLight',
          bg: '#F2F5F4',
          surface: '#FFFFFF',
          accent: '#1A6068',
        },
        {
          id: 'dark',
          labelKey: 'settings.themeDark',
          bg: '#0E1416',
          surface: '#202B2F',
          accent: '#6EC6D0',
        },
        {
          id: 'sage',
          labelKey: 'settings.themeSage',
          bg: '#F3F6F1',
          surface: '#FFFFFF',
          accent: '#2E6D4D',
        },
        {
          id: 'indigo',
          labelKey: 'settings.themeIndigo',
          bg: '#10111A',
          surface: '#232638',
          accent: '#A09EF6',
        },
      ] as const satisfies ReadonlyArray<{
        id: ThemeMode;
        labelKey:
          | 'settings.themeAuto'
          | 'settings.themeLight'
          | 'settings.themeDark'
          | 'settings.themeSage'
          | 'settings.themeIndigo';
        bg: string;
        surface: string;
        accent: string;
      }>;

      const currentAmFont: AmharicFont = settings.amharicFont ?? 'default';
      const fontOptions: ReadonlyArray<{ id: AmharicFont; label: string }> = [
        { id: 'default', label: t('settings.fontDefault') },
        { id: 'balderasu', label: 'Balderasu' },
        { id: 'nokia', label: 'Nokia' },
        { id: 'chiret', label: 'Chiret' },
      ];
      const currentFontLabel =
        fontOptions.find((f) => f.id === currentAmFont)?.label ??
        t('settings.fontDefault');

      return (
        <div className="space-y-4 pb-12">
          <SubScreenHeader
            title={t('settings.appearance')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
          />

          {/* Language segmented control */}
          <Card className="p-4 flex items-center justify-between gap-3">
            <span className="text-[0.9375rem] font-semibold text-foreground">
              {t('settings.language')}
            </span>
            <div
              className="segmented-control"
              role="group"
              aria-label={t('settings.language')}
            >
              <button
                type="button"
                className="seg-btn"
                data-active={settings.language === 'en' ? 'true' : 'false'}
                aria-pressed={settings.language === 'en'}
                onClick={() => {
                  hapticSelection();
                  void onUpdateSettings({ language: 'en' });
                }}
              >
                English
              </button>
              <button
                type="button"
                className="seg-btn"
                data-active={settings.language === 'am' ? 'true' : 'false'}
                aria-pressed={settings.language === 'am'}
                onClick={() => {
                  hapticSelection();
                  void onUpdateSettings({ language: 'am' });
                }}
              >
                አማርኛ
              </button>
            </div>
          </Card>

          {/* 5-column Visual Theme Preview Cards */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.9375rem] font-semibold text-foreground">
                {t('settings.theme')}
              </span>
              <span className="text-xs font-semibold text-accent-text">
                {currentThemeLabel}
              </span>
            </div>
            <div
              className="theme-card-grid"
              role="radiogroup"
              aria-label={t('settings.theme')}
            >
              {themeOptions.map((opt) => {
                const selected = settings.theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    data-active={selected ? 'true' : 'false'}
                    className="theme-card-btn"
                    onClick={() => {
                      hapticSelection();
                      void onUpdateSettings({ theme: opt.id });
                    }}
                  >
                    <span
                      className="theme-card-preview"
                      style={{ background: opt.bg }}
                      aria-hidden="true"
                    >
                      <span
                        className="theme-card-bar"
                        style={{ background: opt.surface }}
                      >
                        <span
                          className="theme-card-accent"
                          style={{ background: opt.accent }}
                        />
                      </span>
                    </span>
                    <span className="theme-card-label">{t(opt.labelKey)}</span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Amharic Font Picker */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.9375rem] font-semibold text-foreground">
                {t('settings.amharicFont')}
              </span>
              <span className="text-xs font-semibold text-accent-text">
                {currentFontLabel}
              </span>
            </div>
            <div
              className="appearance-font-pills"
              role="group"
              aria-label={t('settings.amharicFont')}
            >
              {fontOptions.map((f) => {
                const selected = currentAmFont === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    className="appearance-font-pill"
                    data-active={selected ? 'true' : 'false'}
                    aria-pressed={selected}
                    onClick={() => {
                      hapticSelection();
                      void onUpdateSettings({ amharicFont: f.id });
                    }}
                  >
                    {f.label}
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
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('settings.showTourAgain')}</span>
            </Button>
          </Card>

          <Card data-testid="settings-privacy-card" className="p-5 space-y-2">
            <div className="flex items-center gap-2 text-primary dark:text-foreground">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <h3 className="text-[0.9375rem] font-bold text-foreground">
                {t('settings.privacyTitle')}
              </h3>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed break-words">
              {t('settings.privacyLine')}
            </p>
          </Card>

          <Card className="p-5 space-y-2">
            <h3 className="text-[0.9375rem] font-bold text-foreground">
              {t('settings.aboutTitle')}
            </h3>
            <p className="text-sm text-foreground/90 leading-relaxed break-words">
              {t('settings.aboutDescription')}
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed break-words">
              {t('settings.aboutPrivacy')}
            </p>
            <p className="text-xs font-semibold text-accent-text pt-1">
              {t('settings.aboutCredit')}
            </p>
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
        <h2 className="text-xl font-bold text-foreground leading-tight">
          {t('settings.title')}
        </h2>

        {canInstallApp && onInstallApp && (
          <Card className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[0.9375rem] font-bold text-foreground">
                {t('settings.installTitle')}
              </div>
              <p className="text-xs text-muted-foreground leading-snug">
                {t('settings.installSubtitle')}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={onInstallApp}
              className="shrink-0"
            >
              {t('settings.installButton')}
            </Button>
          </Card>
        )}

        <div className="bg-transparent">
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
        </div>

        {/* Danger zone */}
        <div className="space-y-2 pt-2">
          <div className="text-xs font-bold uppercase tracking-wide text-due-fg">
            {t('settings.dangerZone')}
          </div>
          <div className="bg-transparent">
            <ListRow
              data-testid="settings-row-danger-erase"
              tone="danger"
              icon={<Trash2 className="w-4 h-4" />}
              title={t('settings.eraseAllData')}
              onClick={() => setShowEraseModal(true)}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {renderScreen()}

      {showRestoreModal && (
        <RestoreBackupModal
          settings={settings}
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
