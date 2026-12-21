import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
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
import { Input } from '@/components/ui/input';
import { ListRow } from '@/components/ui/list-row';
import { MoreExpander } from '@/components/ui/more-expander';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { useDepthBackHandler } from '@/lib/useBackHandler';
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
import {
  formatEthiopianDate,
  getTodayGregorian,
  gregorianToUnixDays,
} from '../logic/dates';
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
} from '../logic/settingsRules';
import {
  getRecentlyDeletedEntries,
  type RecentlyDeletedEntry,
} from '../logic/softDelete';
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
  const [newGradePrimary, setNewGradePrimary] = useState('');
  const [newGradeOther, setNewGradeOther] = useState('');
  const [newGradePriceBirr, setNewGradePriceBirr] = useState('');

  const [editingGradeId, setEditingGradeId] = useState<string | null>(null);
  const [editPriceBirr, setEditPriceBirr] = useState('');
  const [editGradePrimary, setEditGradePrimary] = useState('');
  const [editGradeOther, setEditGradeOther] = useState('');
  const [confirmDeleteGrade, setConfirmDeleteGrade] = useState(false);

  // Subjects state
  const [showHiddenSubjects, setShowHiddenSubjects] = useState(false);
  const [addSubjectOpen, setAddSubjectOpen] = useState(false);
  const [newSubjectPrimary, setNewSubjectPrimary] = useState('');
  const [newSubjectOther, setNewSubjectOther] = useState('');

  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubjectPrimary, setEditSubjectPrimary] = useState('');
  const [editSubjectOther, setEditSubjectOther] = useState('');

  // Defaults & backup days forms
  const [defaultHoursPerWeek, setDefaultHoursPerWeek] = useState(
    String(settings.defaultHoursPerWeek ?? DEFAULT_HOURS_PER_WEEK),
  );
  const [defaultHoursSaved, setDefaultHoursSaved] = useState(false);
  const [savingDefaultHours, setSavingDefaultHours] = useState(false);
  const savingDefaultHoursRef = useRef(false);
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

  async function handleBackupClick() {
    if (backingUpRef.current) return;
    backingUpRef.current = true;
    setBackingUp(true);
    setBackupStatus(null);
    try {
      const result = await onBackupNow();
      if (result === 'shared') {
        setBackupStatus(t('settings.backupShared'));
      } else if (result === 'downloaded') {
        setBackupStatus(t('settings.backupDownloaded'));
      } else {
        setBackupStatus(t('settings.backupCancelled'));
      }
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
    setSecuritySheet('pin');
  }

  function openSecurityLockSheet() {
    setDraftLockAfter(settings.lockAfterMinutes ?? DEFAULT_LOCK_AFTER_MINUTES);
    setSecuritySheet('lock');
  }

  function openSecurityQuestionSheet() {
    setQCurrentPin('');
    setQSelectedId(SECURITY_QUESTIONS[0].id);
    setQCustom('');
    setQAnswer('');
    setQMsg(null);
    setSecuritySheet('question');
  }

  async function handleChangePinSave() {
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
    setSecuritySheet(null);
    setSecurityStatus(t('settings.pinUpdated'));
  }

  async function handleLockAfterSave() {
    await onUpdateSettings({ lockAfterMinutes: draftLockAfter });
    setSecuritySheet(null);
  }

  async function handleChangeQuestionSave() {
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
    setSecuritySheet(null);
    setSecurityStatus(t('settings.questionUpdated'));
  }

  function openAddGradeSheet() {
    setNewGradePrimary('');
    setNewGradeOther('');
    setNewGradePriceBirr('');
    setAddGradeOpen(true);
  }

  async function handleAddGradeSave() {
    const primary = newGradePrimary.trim();
    const other = newGradeOther.trim();
    if (!primary) return;

    const nameAm = lang === 'en' ? other || primary : primary;
    const nameEn = lang === 'en' ? primary : other || undefined;
    const priceBirr = newGradePriceBirr.trim()
      ? Number(newGradePriceBirr)
      : NaN;
    const initialPriceSantim =
      Number.isFinite(priceBirr) && priceBirr > 0
        ? birrToSantim(priceBirr)
        : undefined;

    await onAddGrade({ nameAm, nameEn, initialPriceSantim });
    setAddGradeOpen(false);
  }

  function openEditGradeSheet(grade: Grade) {
    const currentPrice = getCurrentGradePrice(gradePrices, grade.id, today);
    setEditingGradeId(grade.id);
    setEditPriceBirr(
      currentPrice ? String(santimToBirr(currentPrice.pricePerHour)) : '',
    );
    setEditGradePrimary(
      lang === 'en' ? grade.nameEn?.trim() || grade.nameAm : grade.nameAm,
    );
    setEditGradeOther(lang === 'en' ? grade.nameAm : grade.nameEn ?? '');
    setConfirmDeleteGrade(false);
  }

  async function handleEditGradeSave() {
    if (!editingGradeId) return;
    const grade = grades.find((g) => g.id === editingGradeId);
    if (!grade) return;

    const currentPrice = getCurrentGradePrice(gradePrices, grade.id, today);
    const parsedBirr = editPriceBirr.trim() ? Number(editPriceBirr) : NaN;
    if (Number.isFinite(parsedBirr) && parsedBirr > 0) {
      const nextSantim = birrToSantim(parsedBirr);
      if (!currentPrice || currentPrice.pricePerHour !== nextSantim) {
        await onSetGradePrice(grade.id, nextSantim);
      }
    }

    const primary = editGradePrimary.trim();
    const other = editGradeOther.trim();
    if (primary) {
      const nextAm = lang === 'en' ? other || primary : primary;
      const nextEn = lang === 'en' ? primary : other || undefined;
      if (nextAm !== grade.nameAm || (nextEn ?? '') !== (grade.nameEn ?? '')) {
        await onRenameGrade(grade.id, nextAm, nextEn);
      }
    }

    setEditingGradeId(null);
  }

  function openAddSubjectSheet() {
    setNewSubjectPrimary('');
    setNewSubjectOther('');
    setAddSubjectOpen(true);
  }

  async function handleAddSubjectSave() {
    const primary = newSubjectPrimary.trim();
    const other = newSubjectOther.trim();
    if (!primary) return;

    const nameAm = lang === 'en' ? other || primary : primary;
    const nameEn = lang === 'en' ? primary : other || undefined;
    await onAddSubject(nameAm, nameEn);
    setAddSubjectOpen(false);
  }

  function openEditSubjectSheet(subject: Subject) {
    setEditingSubjectId(subject.id);
    setEditSubjectPrimary(
      lang === 'en'
        ? subject.nameEn?.trim() || subject.nameAm
        : subject.nameAm,
    );
    setEditSubjectOther(lang === 'en' ? subject.nameAm : subject.nameEn ?? '');
  }

  async function handleEditSubjectSave() {
    if (!editingSubjectId) return;
    const primary = editSubjectPrimary.trim();
    const other = editSubjectOther.trim();
    if (!primary) return;

    const nameAm = lang === 'en' ? other || primary : primary;
    const nameEn = lang === 'en' ? primary : other || undefined;
    await onRenameSubject(editingSubjectId, nameAm, nameEn);
    setEditingSubjectId(null);
  }

  async function handleSaveDefaultHours(e: React.FormEvent) {
    e.preventDefault();
    if (savingDefaultHoursRef.current) return;
    savingDefaultHoursRef.current = true;
    setSavingDefaultHours(true);
    try {
      await onUpdateSettings({
        defaultHoursPerWeek: normalizeHoursPerWeek(
          Number(defaultHoursPerWeek),
          DEFAULT_HOURS_PER_WEEK,
        ),
        defaultDueRule: 'all',
      });
      setDefaultHoursSaved(true);
      window.setTimeout(() => setDefaultHoursSaved(false), 2500);
    } finally {
      savingDefaultHoursRef.current = false;
      setSavingDefaultHours(false);
    }
  }

  async function handleSaveBackupDays(e: React.FormEvent) {
    e.preventDefault();
    if (savingBackupDaysRef.current) return;
    savingBackupDaysRef.current = true;
    setSavingBackupDays(true);
    try {
      await onUpdateSettings({
        backupEveryDays: Math.max(0, Number(backupEveryDays) || 0),
      });
      setBackupDaysSaved(true);
      window.setTimeout(() => setBackupDaysSaved(false), 2500);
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
    try {
      await onUpdateSettings({
        teacherName: profileName.trim() || undefined,
        language: profileLanguage,
      });
      setProfileSaved(true);
      window.setTimeout(() => setProfileSaved(false), 2500);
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
    try {
      await onUpdateSettings({
        paymentNote: paymentNote.trim() || undefined,
      });
      setPaymentNoteSaved(true);
      window.setTimeout(() => setPaymentNoteSaved(false), 2500);
    } finally {
      savingPaymentNoteRef.current = false;
      setSavingPaymentNote(false);
    }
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
  const editingGradeIndex = editingGrade
    ? orderedGrades.findIndex((g) => g.id === editingGrade.id)
    : -1;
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

          <MoreExpander title={t('settings.moreOptions')}>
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
          </MoreExpander>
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

          <Card className="overflow-hidden">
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
          </Card>

          {securityStatus && (
            <p className="text-xs font-semibold text-paid-fg bg-paid-bg rounded-[16px] px-3.5 py-2.5">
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
            <Lock className="w-4 h-4" />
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
            <div className="space-y-3">
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={currentPin}
                onChange={(e) =>
                  setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder={t('settings.currentPin')}
                aria-label={t('settings.currentPin')}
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
                aria-label={t('settings.newPin')}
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
                aria-label={t('settings.confirmNewPin')}
              />
              {pinMsg && (
                <p className="text-xs font-semibold text-due-fg bg-due-bg rounded-[14px] px-3.5 py-2">
                  {pinMsg}
                </p>
              )}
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
            <div className="space-y-3">
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={qCurrentPin}
                onChange={(e) =>
                  setQCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder={t('settings.currentPin')}
                aria-label={t('settings.currentPin')}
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
                type="password"
                value={qAnswer}
                onChange={(e) => setQAnswer(e.target.value)}
                placeholder={t('settings.answer')}
                aria-label={t('settings.answer')}
              />
              {qMsg && (
                <p className="text-xs font-semibold text-due-fg bg-due-bg rounded-[14px] px-3.5 py-2">
                  {qMsg}
                </p>
              )}
            </div>
          </BottomSheet>
        </div>
      );
    }

    // 3. Prices and grades — one row per grade + "+ Add grade", sheet on tap
    if (subScreen === 'prices_and_grades') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.pricesAndGrades')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
          />

          {visibleGrades.length === 0 ? (
            <Card className="p-6 text-center">
              <p className="text-sm text-muted-foreground">
                {t('settings.noGrades')}
              </p>
            </Card>
          ) : (
            <Card className="overflow-hidden">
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
            </Card>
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
              <Plus className="w-4 h-4" />
              <span>{t('settings.addGradeAction')}</span>
            </Button>

            {hiddenGradesCount > 0 && (
              <button
                type="button"
                data-testid="hidden-grades-chip"
                aria-pressed={effectiveShowHiddenGrades}
                onClick={() => setShowHiddenGrades((prev) => !prev)}
                className={`inline-flex items-center rounded-full px-3.5 py-2 min-h-[44px] text-[13px] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
                  effectiveShowHiddenGrades
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-secondary/75 text-muted-foreground hover:bg-secondary'
                }`}
              >
                {t('common.hiddenCount', { count: hiddenGradesCount })}
              </button>
            )}
          </div>

          <MoreExpander title={t('settings.moreOptions')}>
            <form onSubmit={handleSaveDefaultHours} className="space-y-3.5 pt-2">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-foreground">
                  {t('people.hoursPerWeek')}
                </label>
                <Input
                  type="number"
                  inputMode="decimal"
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

              <Button
                type="submit"
                variant="accent"
                disabled={savingDefaultHours}
                className="w-full"
              >
                {savingDefaultHours
                  ? t('common.saving')
                  : defaultHoursSaved
                    ? t('common.saved')
                    : t('settings.saveDefaults')}
              </Button>
            </form>
          </MoreExpander>

          {/* Edit grade sheet: one price field, Rename and Hide under More */}
          <BottomSheet
            open={editingGrade != null}
            onOpenChange={(open) => {
              if (!open) setEditingGradeId(null);
            }}
            title={editingGrade ? getLocalizedName(editingGrade, lang) : ''}
            onSave={handleEditGradeSave}
            data-testid="edit-grade-sheet"
          >
            {editingGrade && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-foreground">
                    {t('settings.priceLabel')}
                  </label>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="any"
                    value={editPriceBirr}
                    onChange={(e) => setEditPriceBirr(e.target.value)}
                    placeholder="450"
                  />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {t('settings.priceChangeNote')}
                  </p>
                </div>

                <MoreExpander variant="subtle" data-testid="edit-grade-more">
                  <div className="space-y-3 pt-1">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-foreground">
                        {t('common.rename')}
                      </label>
                      <Input
                        type="text"
                        value={editGradePrimary}
                        onChange={(e) => setEditGradePrimary(e.target.value)}
                        placeholder={
                          lang === 'en'
                            ? t('settings.gradeEnPlaceholder')
                            : t('settings.gradeAmPlaceholder')
                        }
                      />
                      <Input
                        type="text"
                        value={editGradeOther}
                        onChange={(e) => setEditGradeOther(e.target.value)}
                        placeholder={
                          lang === 'en'
                            ? t('settings.amharicNameOptional')
                            : t('settings.englishNameOptional')
                        }
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={editingGradeIndex <= 0}
                        onClick={() =>
                          void onReorderGrade(editingGrade.id, 'up')
                        }
                        aria-label={t('settings.moveGradeUp')}
                      >
                        <ArrowUp className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={
                          editingGradeIndex < 0 ||
                          editingGradeIndex >= orderedGrades.length - 1
                        }
                        onClick={() =>
                          void onReorderGrade(editingGrade.id, 'down')
                        }
                        aria-label={t('settings.moveGradeDown')}
                      >
                        <ArrowDown className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await onToggleGradeActive(
                            editingGrade.id,
                            !editingGrade.active,
                          );
                          setEditingGradeId(null);
                        }}
                      >
                        {editingGrade.active
                          ? t('common.hide')
                          : t('common.show')}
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
                      <div className="rounded-[14px] bg-due-bg p-3 flex items-center justify-between gap-2">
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
                </MoreExpander>
              </div>
            )}
          </BottomSheet>

          {/* Add grade sheet */}
          <BottomSheet
            open={addGradeOpen}
            onOpenChange={setAddGradeOpen}
            title={t('settings.addNewGrade')}
            onSave={handleAddGradeSave}
            saveDisabled={!newGradePrimary.trim()}
            data-testid="add-grade-sheet"
          >
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-foreground">
                  {t('settings.nameLabel')}
                </label>
                <Input
                  type="text"
                  required
                  value={newGradePrimary}
                  onChange={(e) => setNewGradePrimary(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? t('settings.gradeEnPlaceholder')
                      : t('settings.gradeAmPlaceholder')
                  }
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-foreground">
                  {t('settings.pricePerHourOptional')}
                </label>
                <Input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="any"
                  value={newGradePriceBirr}
                  onChange={(e) => setNewGradePriceBirr(e.target.value)}
                  placeholder="450"
                />
              </div>
              <MoreExpander variant="subtle" data-testid="add-grade-more">
                <div className="space-y-1.5 pt-1">
                  <label className="block text-xs font-semibold text-foreground">
                    {lang === 'en'
                      ? t('settings.amharicNameOptional')
                      : t('settings.englishNameOptional')}
                  </label>
                  <Input
                    type="text"
                    value={newGradeOther}
                    onChange={(e) => setNewGradeOther(e.target.value)}
                    placeholder={
                      lang === 'en'
                        ? t('settings.gradeAmPlaceholder')
                        : t('settings.gradeEnPlaceholder')
                    }
                  />
                </div>
              </MoreExpander>
            </div>
          </BottomSheet>
        </div>
      );
    }

    // 4. Subjects — one row per subject + "+ Add subject", sheet on tap
    if (subScreen === 'subjects') {
      return (
        <div className="space-y-5 pb-12">
          <SubScreenHeader
            title={t('settings.subjects')}
            onBack={() => setSubScreen('main')}
            backLabel={t('common.back')}
          />

          <Card className="overflow-hidden">
            {visibleSubjects.map((subject, idx) => (
              <div key={subject.id}>
                {idx > 0 && <Separator />}
                <ListRow
                  data-testid={`subject-row-${subject.id}`}
                  title={getLocalizedName(subject, lang)}
                  value={!subject.active ? t('common.hidden') : undefined}
                  onClick={() => openEditSubjectSheet(subject)}
                  className={!subject.active ? 'opacity-65' : undefined}
                />
              </div>
            ))}
          </Card>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              data-testid="add-subject-button"
              onClick={openAddSubjectSheet}
              className="flex-1"
            >
              <span>{t('settings.addSubjectButton')}</span>
            </Button>

            {hiddenSubjectsCount > 0 && (
              <button
                type="button"
                data-testid="hidden-subjects-chip"
                aria-pressed={effectiveShowHiddenSubjects}
                onClick={() => setShowHiddenSubjects((prev) => !prev)}
                className={`inline-flex items-center rounded-full px-3.5 py-2 min-h-[44px] text-[13px] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
                  effectiveShowHiddenSubjects
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-secondary/75 text-muted-foreground hover:bg-secondary'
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
            saveDisabled={!editSubjectPrimary.trim()}
            data-testid="edit-subject-sheet"
          >
            {editingSubject && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-foreground">
                    {t('settings.nameLabel')}
                  </label>
                  <Input
                    type="text"
                    required
                    value={editSubjectPrimary}
                    onChange={(e) => setEditSubjectPrimary(e.target.value)}
                    placeholder={
                      lang === 'en'
                        ? t('settings.subjectEnPlaceholder')
                        : t('settings.subjectAmPlaceholder')
                    }
                  />
                </div>

                <MoreExpander variant="subtle" data-testid="edit-subject-more">
                  <div className="space-y-3 pt-1">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-foreground">
                        {lang === 'en'
                          ? t('settings.amharicNameOptional')
                          : t('settings.englishNameOptional')}
                      </label>
                      <Input
                        type="text"
                        value={editSubjectOther}
                        onChange={(e) => setEditSubjectOther(e.target.value)}
                        placeholder={
                          lang === 'en'
                            ? t('settings.subjectAmPlaceholder')
                            : t('settings.subjectEnPlaceholder')
                        }
                      />
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await onToggleSubjectActive(
                          editingSubject.id,
                          !editingSubject.active,
                        );
                        setEditingSubjectId(null);
                      }}
                    >
                      {editingSubject.active
                        ? t('common.hide')
                        : t('common.show')}
                    </Button>
                  </div>
                </MoreExpander>
              </div>
            )}
          </BottomSheet>

          {/* Add subject sheet */}
          <BottomSheet
            open={addSubjectOpen}
            onOpenChange={setAddSubjectOpen}
            title={t('settings.addNewSubject')}
            onSave={handleAddSubjectSave}
            saveDisabled={!newSubjectPrimary.trim()}
            data-testid="add-subject-sheet"
          >
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-foreground">
                  {t('settings.nameLabel')}
                </label>
                <Input
                  type="text"
                  required
                  value={newSubjectPrimary}
                  onChange={(e) => setNewSubjectPrimary(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? t('settings.subjectEnPlaceholder')
                      : t('settings.subjectAmPlaceholder')
                  }
                />
              </div>
              <MoreExpander variant="subtle" data-testid="add-subject-more">
                <div className="space-y-1.5 pt-1">
                  <label className="block text-xs font-semibold text-foreground">
                    {lang === 'en'
                      ? t('settings.amharicNameOptional')
                      : t('settings.englishNameOptional')}
                  </label>
                  <Input
                    type="text"
                    value={newSubjectOther}
                    onChange={(e) => setNewSubjectOther(e.target.value)}
                    placeholder={
                      lang === 'en'
                        ? t('settings.subjectAmPlaceholder')
                        : t('settings.subjectEnPlaceholder')
                    }
                  />
                </div>
              </MoreExpander>
            </div>
          </BottomSheet>
        </div>
      );
    }

    // 5. Backup and data — big "Back up now" + "Last backup: N days ago", rows below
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

          <Card className="p-5 space-y-3 text-center">
            <Button
              type="button"
              size="lg"
              disabled={backingUp}
              onClick={() => void handleBackupClick()}
              className="w-full min-h-[56px] text-[17px]"
            >
              <Download className="w-5 h-5" />
              <span>{backingUp ? t('common.loading') : t('home.backupNow')}</span>
            </Button>

            <p
              data-testid="last-backup-subtitle"
              className="text-[13px] font-medium text-muted-foreground"
            >
              {lastBackupSubtitle}
            </p>

            {backupStatus && (
              <p className="text-xs font-semibold text-paid-fg bg-paid-bg rounded-[16px] px-3.5 py-2.5 text-left">
                {backupStatus}
              </p>
            )}
          </Card>

          <Card className="overflow-hidden">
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
          </Card>

          <MoreExpander title={t('settings.moreOptions')}>
            <div className="space-y-4 pt-2">
              <form onSubmit={handleSaveBackupDays} className="space-y-2.5">
                <label className="block text-sm font-semibold text-foreground">
                  {t('settings.backupDaysLabel')}
                </label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={backupEveryDays}
                    onChange={(e) => setBackupEveryDays(e.target.value)}
                    className="flex-1 px-3 text-sm"
                  />
                  <Button
                    type="submit"
                    variant="accent"
                    size="sm"
                    disabled={savingBackupDays}
                  >
                    {savingBackupDays
                      ? t('common.saving')
                      : backupDaysSaved
                        ? t('common.saved')
                        : t('common.save')}
                  </Button>
                </div>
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
            </div>
          </MoreExpander>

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
            <Card className="p-7 text-center">
              <p className="text-[15px] font-semibold text-muted-foreground">
                {t('settings.recentlyDeletedEmpty')}
              </p>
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
                    <h3 className="text-[13px] font-bold text-muted-foreground px-1">
                      {dayHeader}
                    </h3>
                    <Card className="overflow-hidden">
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
                              <div className="px-4 py-3 flex items-center justify-between gap-3">
                                <span className="text-[15px] font-semibold text-foreground truncate min-w-0">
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
                                  <RotateCcw className="w-4 h-4" />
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
                            <div className="px-4 py-3 flex items-center justify-between gap-3">
                              <span className="text-[15px] font-semibold text-foreground truncate min-w-0">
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
                                <RotateCcw className="w-4 h-4" />
                                <span>{t('settings.restoreItem')}</span>
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </Card>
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
