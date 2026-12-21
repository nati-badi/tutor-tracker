import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  DEFAULT_SETTINGS,
  db,
  ensureDefaultSettings,
  purgeExpiredDeletedRecords,
} from './db/database';
import {
  eraseAllData,
  exportBackupFile,
  restoreBackupInTransaction,
} from './db/backupDb';
import {
  ensureSeedGradesAndSubjects,
  loadDemoData,
  removeDemoData,
} from './db/seed';
import type {
  Family,
  Language,
  MonthResult,
  Payment,
  Session,
  Settings,
  Student,
} from './db/types';
import {
  createBackupPayload,
  getBackupReminderState,
  getNextDayGregorian,
  type BackupPayload,
} from './logic/backup';
import { getTodayGregorian } from './logic/dates';
import { hasDemoData } from './logic/demoData';
import {
  calculateFamilyLedger,
  getLastSessionForStudent,
  resolveSessionPrice,
} from './logic/money';
import {
  DEFAULT_LOCK_AFTER_MINUTES,
  LAST_ACTIVE_STORAGE_KEY,
  parseLastActiveAt,
  shouldLockByInactivity,
} from './logic/security';
import { filterActiveRecords, restoreDeletedRecord } from './logic/softDelete';
import {
  ensurePersistentStorage,
  type StorageProtectionStatus,
} from './logic/storage';
import {
  INITIAL_PRICE_FROM_DATE,
  buildGradePriceSave,
  buildStudentGradeChange,
  canDeleteGrade,
  reorderGrades,
} from './logic/settingsRules';
import {
  getMissingMonthResults,
  sumHoursInPeriod,
} from './logic/teachingMonth';
import { shouldTriggerWelcomeTour } from './logic/tour';
import { getLocalizedName, I18nProvider, translate, type TranslationKey } from './i18n';
import { CheckCircle2, Clock, Home, Plus, Settings as SettingsIcon, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBackHandler } from '@/lib/useBackHandler';
import { FirstStartScreen } from './components/FirstStartScreen';
import { ParentMessageModal } from './components/ParentMessageModal';
import { PinLockScreen } from './components/PinLockScreen';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { WelcomeTourModal } from './components/WelcomeTourModal';
import { AddPaymentScreen } from './screens/AddPaymentScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LogSessionScreen } from './screens/LogSessionScreen';
import { PeopleScreen } from './screens/PeopleScreen';
import { SettingsScreen } from './screens/SettingsScreen';

type Tab = 'home' | 'history' | 'people' | 'settings';
type ModalScreen =
  | { type: 'none' }
  | { type: 'log_session'; session?: Session }
  | { type: 'add_payment'; familyId?: string; payment?: Payment };

interface UndoBanner {
  sessionId: string;
  studentName: string;
  subjectName: string;
  hours: number;
}

const ACTIVITY_WRITE_THROTTLE_MS = 5_000;

function readLastActiveAt(): number | null {
  try {
    return parseLastActiveAt(window.localStorage.getItem(LAST_ACTIVE_STORAGE_KEY));
  } catch {
    return null;
  }
}

function writeLastActiveAt(nowMs: number = Date.now()): void {
  try {
    window.localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(nowMs));
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

function clearLastActiveAt(): void {
  try {
    window.localStorage.removeItem(LAST_ACTIVE_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

async function syncMonthResults(): Promise<void> {
  const today = getTodayGregorian();
  const [students, rawSessions, existingResults] = await Promise.all([
    db.students.toArray(),
    db.sessions.toArray(),
    db.monthResults.toArray(),
  ]);
  const sessions = filterActiveRecords(rawSessions);

  const toAdd: MonthResult[] = [];
  const toUpdate: Array<{ id: string; doneHours: number }> = [];

  for (const student of students) {
    const studentResults = existingResults.filter((r) => r.studentId === student.id);
    const existingStarts = new Set(studentResults.map((r) => r.monthStart));

    for (const result of studentResults) {
      const recalculated = sumHoursInPeriod(
        sessions,
        student.id,
        result.monthStart,
        result.monthEnd,
      );
      if (recalculated !== result.doneHours) {
        toUpdate.push({ id: result.id, doneHours: recalculated });
      }
    }

    const missing = getMissingMonthResults({
      student,
      sessions,
      existingMonthStarts: existingStarts,
      savedMonthResults: studentResults,
      today,
    });
    for (const item of missing) {
      toAdd.push({
        id: `${item.studentId}:${item.monthStart}`,
        ...item,
        ...(student.isDemo ? { isDemo: true } : {}),
      });
    }
  }

  if (toAdd.length > 0) {
    await db.monthResults.bulkPut(toAdd);
  }
  if (toUpdate.length > 0) {
    await Promise.all(
      toUpdate.map((u) => db.monthResults.update(u.id, { doneHours: u.doneHours })),
    );
  }
}

export default function App() {
  // Live queries from IndexedDB — every screen updates immediately on any write
  const liveFamilies = useLiveQuery(() => db.families.toArray(), []);
  const liveStudents = useLiveQuery(() => db.students.toArray(), []);
  const liveGrades = useLiveQuery(() => db.grades.toArray(), []);
  const liveStudentGrades = useLiveQuery(() => db.studentGrades.toArray(), []);
  const liveGradePrices = useLiveQuery(() => db.gradePrices.toArray(), []);
  const liveSubjects = useLiveQuery(() => db.subjects.toArray(), []);
  const liveSessions = useLiveQuery(() => db.sessions.toArray(), []);
  const livePayments = useLiveQuery(() => db.payments.toArray(), []);
  const liveMonthResults = useLiveQuery(() => db.monthResults.toArray(), []);
  const liveSettings = useLiveQuery(() => db.settings.get('default'), []);

  const families = liveFamilies ?? [];
  const students = liveStudents ?? [];
  const grades = liveGrades ?? [];
  const studentGrades = liveStudentGrades ?? [];
  const gradePrices = liveGradePrices ?? [];
  const subjects = liveSubjects ?? [];
  const sessions = liveSessions ?? [];
  const payments = livePayments ?? [];
  const monthResults = liveMonthResults ?? [];
  const settings: Settings = liveSettings
    ? {
        ...DEFAULT_SETTINGS,
        ...liveSettings,
        lockAfterMinutes:
          liveSettings.lockAfterMinutes ?? DEFAULT_LOCK_AFTER_MINUTES,
      }
    : DEFAULT_SETTINGS;

  const [initDone, setInitDone] = useState(false);
  const [storageStatus, setStorageStatus] =
    useState<StorageProtectionStatus>('unsupported');
  const [unlocked, setUnlocked] = useState(false);
  const [inFirstStart, setInFirstStart] = useState(false);
  const lastActivityWriteRef = useRef<number>(0);
  const [seeding, setSeeding] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [modal, setModal] = useState<ModalScreen>({ type: 'none' });
  const [messageFamily, setMessageFamily] = useState<Family | null>(null);

  useBackHandler(modal.type !== 'none', () => {
    setModal({ type: 'none' });
  });
  const [repeatingStudentIds, setRepeatingStudentIds] = useState<Set<string>>(
    () => new Set(),
  );
  const repeatingRef = useRef<Set<string>>(new Set());
  const [undoBanner, setUndoBanner] = useState<UndoBanner | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [successToastKey, setSuccessToastKey] = useState<TranslationKey | null>(
    null,
  );
  const successToastTimerRef = useRef<number | null>(null);

  function showSuccessToast(key: TranslationKey) {
    if (successToastTimerRef.current != null) {
      window.clearTimeout(successToastTimerRef.current);
    }
    setSuccessToastKey(key);
    successToastTimerRef.current = window.setTimeout(() => {
      setSuccessToastKey(null);
      successToastTimerRef.current = null;
    }, 3500);
  }

  const loading =
    !initDone ||
    liveFamilies === undefined ||
    liveStudents === undefined ||
    liveGrades === undefined ||
    liveStudentGrades === undefined ||
    liveGradePrices === undefined ||
    liveSubjects === undefined ||
    liveSessions === undefined ||
    livePayments === undefined ||
    liveMonthResults === undefined ||
    liveSettings === undefined;

  useEffect(() => {
    let active = true;
    async function init() {
      const protectionStatus = await ensurePersistentStorage();
      await purgeExpiredDeletedRecords();
      const s = await ensureDefaultSettings();
      await ensureSeedGradesAndSubjects();
      await syncMonthResults();
      if (active) {
        setStorageStatus(protectionStatus);
        if (!s.pinHash) {
          setInFirstStart(true);
        } else {
          const lockAfterMinutes =
            s.lockAfterMinutes ?? DEFAULT_LOCK_AFTER_MINUTES;
          const shouldLock = shouldLockByInactivity({
            hasPin: true,
            lockAfterMinutes,
            lastActiveAtMs: readLastActiveAt(),
            nowMs: Date.now(),
          });
          if (!shouldLock) {
            const now = Date.now();
            writeLastActiveAt(now);
            lastActivityWriteRef.current = now;
            setUnlocked(true);
          } else {
            setUnlocked(false);
          }
        }
        setInitDone(true);
      }
    }
    void init();
    return () => {
      active = false;
      if (undoTimerRef.current != null) {
        window.clearTimeout(undoTimerRef.current);
      }
      if (successToastTimerRef.current != null) {
        window.clearTimeout(successToastTimerRef.current);
      }
    };
  }, []);

  // Track user activity and lock only when away longer than the chosen limit
  useEffect(() => {
    if (!initDone || inFirstStart || !settings.pinHash) {
      return;
    }

    const lockAfterMinutes =
      settings.lockAfterMinutes ?? DEFAULT_LOCK_AFTER_MINUTES;

    function recordActivity(force = false) {
      if (!unlocked) return;
      const now = Date.now();
      if (force || now - lastActivityWriteRef.current >= ACTIVITY_WRITE_THROTTLE_MS) {
        writeLastActiveAt(now);
        lastActivityWriteRef.current = now;
      }
    }

    function checkResumeLock() {
      if (!unlocked) return;
      const now = Date.now();
      const shouldLock = shouldLockByInactivity({
        hasPin: true,
        lockAfterMinutes,
        lastActiveAtMs: readLastActiveAt(),
        nowMs: now,
      });
      if (shouldLock) {
        setUnlocked(false);
      } else {
        writeLastActiveAt(now);
        lastActivityWriteRef.current = now;
      }
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        recordActivity(true);
      } else {
        checkResumeLock();
      }
    }

    function handlePageHide() {
      // Save fresh timestamp before reload/close while unlocked so refresh never locks
      recordActivity(true);
    }

    function handleUserActivity() {
      recordActivity(false);
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', checkResumeLock);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    window.addEventListener('pointerdown', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });
    window.addEventListener('touchstart', handleUserActivity, { passive: true });

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', checkResumeLock);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      window.removeEventListener('pointerdown', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('touchstart', handleUserActivity);
    };
  }, [initDone, inFirstStart, unlocked, settings.pinHash, settings.lockAfterMinutes]);

  const handleLoadDemoData = import.meta.env.DEV
    ? async () => {
        setSeeding(true);
        try {
          await loadDemoData();
          await syncMonthResults();
          setTab('home');
        } finally {
          setSeeding(false);
        }
      }
    : undefined;

  async function handleRemoveDemoData() {
    await removeDemoData();
    await syncMonthResults();
  }

  const activeSessions = filterActiveRecords(sessions);
  const activePayments = filterActiveRecords(payments);

  async function handleSaveSession(session: Session) {
    const isEdit = modal.type === 'log_session' && modal.session != null;
    const isFirstSessionForStudent =
      !isEdit && !activeSessions.some((s) => s.studentId === session.studentId);
    await db.sessions.put(session);
    if (isFirstSessionForStudent) {
      await db.students.update(session.studentId, { monthStart: session.date });
    }
    await syncMonthResults();
    setModal({ type: 'none' });
    if (!isEdit) {
      setTab('home');
    }
    showSuccessToast(isEdit ? 'toast.sessionUpdated' : 'toast.sessionSaved');
  }

  async function handleSavePayment(payment: Payment) {
    const isEdit = modal.type === 'add_payment' && modal.payment != null;
    await db.payments.put(payment);
    setModal({ type: 'none' });
    if (!isEdit) {
      setTab('home');
    }
    showSuccessToast(isEdit ? 'toast.paymentUpdated' : 'toast.paymentSaved');
  }

  async function handleDeleteSession(sessionId: string) {
    await db.sessions.update(sessionId, { deletedAt: new Date().toISOString() });
    await syncMonthResults();
    showSuccessToast('toast.sessionDeleted');
  }

  async function handleDeletePayment(paymentId: string) {
    await db.payments.update(paymentId, { deletedAt: new Date().toISOString() });
    showSuccessToast('toast.paymentDeleted');
  }

  async function handleRestoreSession(sessionId: string) {
    const existing = await db.sessions.get(sessionId);
    if (existing) {
      await db.sessions.put(restoreDeletedRecord(existing));
      await syncMonthResults();
      showSuccessToast('toast.restored');
    }
  }

  async function handleRestorePayment(paymentId: string) {
    const existing = await db.payments.get(paymentId);
    if (existing) {
      await db.payments.put(restoreDeletedRecord(existing));
      showSuccessToast('toast.restored');
    }
  }

  async function handleRepeatLastSession(student: Student) {
    if (repeatingRef.current.has(student.id)) {
      return;
    }
    const lastSession = getLastSessionForStudent(activeSessions, student.id);
    if (!lastSession) {
      return;
    }

    const today = getTodayGregorian();
    const resolvedPrice = resolveSessionPrice({
      student,
      studentGrades,
      gradePrices,
      date: today,
    });
    if (resolvedPrice == null) {
      return;
    }

    repeatingRef.current.add(student.id);
    setRepeatingStudentIds(new Set(repeatingRef.current));

    try {
      const newSession: Session = {
        id: crypto.randomUUID(),
        studentId: student.id,
        date: today,
        subjectId: lastSession.subjectId,
        hours: lastSession.hours,
        pricePerHour: resolvedPrice,
        createdAt: new Date().toISOString(),
      };
      await db.sessions.add(newSession);
      await syncMonthResults();

      const matchedSubject = subjects.find(
        (s) => s.id === lastSession.subjectId,
      );
      const subjectName = matchedSubject
        ? getLocalizedName(matchedSubject, settings.language ?? 'am')
        : '';

      if (undoTimerRef.current != null) {
        window.clearTimeout(undoTimerRef.current);
      }
      setUndoBanner({
        sessionId: newSession.id,
        studentName: student.name,
        subjectName,
        hours: newSession.hours,
      });
      undoTimerRef.current = window.setTimeout(() => {
        setUndoBanner(null);
        undoTimerRef.current = null;
      }, 5000);
    } finally {
      repeatingRef.current.delete(student.id);
      setRepeatingStudentIds(new Set(repeatingRef.current));
    }
  }

  async function handleUndoRepeat() {
    if (!undoBanner) return;
    if (undoTimerRef.current != null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const sessionId = undoBanner.sessionId;
    setUndoBanner(null);
    await db.sessions.delete(sessionId);
    await syncMonthResults();
  }

  useEffect(() => {
    const theme = settings.theme;
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');

    function applyTheme() {
      const isDark = theme === 'dark' || (theme === 'auto' && mq.matches);
      root.classList.toggle('dark', isDark);
    }

    applyTheme();
    if (theme === 'auto') {
      mq.addEventListener('change', applyTheme);
      return () => mq.removeEventListener('change', applyTheme);
    }
  }, [settings.theme]);

  async function handleSaveFamily(family: Family) {
    await db.families.put(family);
    showSuccessToast('toast.familySaved');
  }

  async function handleToggleFamilyActive(familyId: string, active: boolean) {
    await db.families.update(familyId, { active });
  }

  async function handleSaveStudent(
    student: Student,
    gradeSelection?:
      | { mode: 'new'; gradeId: string }
      | { mode: 'change'; gradeId: string },
  ) {
    const previousStudentCount = students.length;
    const isNewStudent = !students.some((s) => s.id === student.id);
    await db.students.put(student);
    if (gradeSelection?.mode === 'new') {
      await db.studentGrades.put({
        id: crypto.randomUUID(),
        studentId: student.id,
        gradeId: gradeSelection.gradeId,
        fromDate: INITIAL_PRICE_FROM_DATE,
      });
    } else if (gradeSelection?.mode === 'change') {
      const today = getTodayGregorian();
      const row = buildStudentGradeChange({
        studentId: student.id,
        gradeId: gradeSelection.gradeId,
        existingStudentGrades: studentGrades,
        todayGregorian: today,
        createId: () => crypto.randomUUID(),
      });
      await db.studentGrades.put(row);
    }
    await syncMonthResults();
    showSuccessToast('toast.studentSaved');
    if (
      isNewStudent &&
      shouldTriggerWelcomeTour({
        previousStudentCount,
        nextStudentCount: previousStudentCount + 1,
        tourCompleted: settings.tourCompleted,
      })
    ) {
      setShowTour(true);
    }
  }

  async function handleToggleStudentActive(studentId: string, active: boolean) {
    await db.students.update(studentId, { active });
  }

  async function handleAddGrade(input: {
    nameAm: string;
    nameEn?: string;
    initialPriceSantim?: number;
  }) {
    const maxOrder = grades.reduce((m, g) => Math.max(m, g.sortOrder), 0);
    const gradeId = crypto.randomUUID();
    await db.grades.put({
      id: gradeId,
      nameAm: input.nameAm,
      nameEn: input.nameEn,
      sortOrder: maxOrder + 1,
      active: true,
    });
    if (input.initialPriceSantim != null && input.initialPriceSantim > 0) {
      await db.gradePrices.put({
        id: crypto.randomUUID(),
        gradeId,
        fromDate: INITIAL_PRICE_FROM_DATE,
        pricePerHour: input.initialPriceSantim,
      });
    }
  }

  async function handleRenameGrade(
    gradeId: string,
    nameAm: string,
    nameEn?: string,
  ) {
    await db.grades.update(gradeId, { nameAm, nameEn });
  }

  async function handleReorderGrade(gradeId: string, direction: 'up' | 'down') {
    const updated = reorderGrades(grades, gradeId, direction);
    await db.grades.bulkPut(updated);
  }

  async function handleToggleGradeActive(gradeId: string, active: boolean) {
    await db.grades.update(gradeId, { active });
  }

  async function handleDeleteGrade(gradeId: string) {
    if (!canDeleteGrade(gradeId, studentGrades, sessions, gradePrices)) {
      return;
    }
    await db.grades.delete(gradeId);
  }

  async function handleSetGradePrice(gradeId: string, pricePerHourSantim: number) {
    const today = getTodayGregorian();
    const row = buildGradePriceSave({
      gradeId,
      pricePerHourSantim,
      existingGradePrices: gradePrices,
      todayGregorian: today,
      createId: () => crypto.randomUUID(),
    });
    await db.gradePrices.put(row);
  }

  async function handleAddSubject(nameAm: string, nameEn?: string) {
    await db.subjects.put({
      id: crypto.randomUUID(),
      nameAm,
      nameEn,
      active: true,
    });
  }

  async function handleRenameSubject(
    subjectId: string,
    nameAm: string,
    nameEn?: string,
  ) {
    await db.subjects.update(subjectId, { nameAm, nameEn });
  }

  async function handleToggleSubjectActive(subjectId: string, active: boolean) {
    await db.subjects.update(subjectId, { active });
  }

  async function handleUpdateSettings(patch: Partial<Settings>) {
    await db.settings.update('default', patch);
    if (patch.lockAfterMinutes !== undefined && unlocked) {
      const now = Date.now();
      writeLastActiveAt(now);
      lastActivityWriteRef.current = now;
    }
  }

  function markUnlocked() {
    const now = Date.now();
    writeLastActiveAt(now);
    lastActivityWriteRef.current = now;
    setUnlocked(true);
  }

  async function handleSaveSecuritySetup(setup: {
    language: Language;
    teacherName?: string;
    pinHash: string;
    pinSalt: string;
    securityQuestion: string;
    securityAnswerHash: string;
    securityAnswerSalt: string;
  }) {
    await db.settings.update('default', {
      ...setup,
      failedPinAttempts: 0,
      pinLockedUntil: undefined,
    });
    markUnlocked();
  }

  async function handleUnlock() {
    await db.settings.update('default', {
      failedPinAttempts: 0,
      pinLockedUntil: undefined,
    });
    markUnlocked();
  }

  async function handleRecordFailedAttempt(
    failedPinAttempts: number,
    pinLockedUntil?: string,
  ) {
    await db.settings.update('default', {
      failedPinAttempts,
      pinLockedUntil,
    });
  }

  async function handleResetPin(pinHash: string, pinSalt: string) {
    await db.settings.update('default', {
      pinHash,
      pinSalt,
      failedPinAttempts: 0,
      pinLockedUntil: undefined,
    });
    markUnlocked();
  }

  function handleLockNow() {
    clearLastActiveAt();
    setUnlocked(false);
  }

  async function handleBackupNow(): Promise<'shared' | 'downloaded' | 'cancelled'> {
    const today = getTodayGregorian();
    const payload = createBackupPayload({
      families,
      students,
      grades,
      studentGrades,
      gradePrices,
      subjects,
      sessions,
      payments,
      monthResults,
      settings,
    });
    const result = await exportBackupFile(payload, today);
    if (result === 'shared' || result === 'downloaded') {
      await db.settings.update('default', {
        lastBackupAt: new Date().toISOString(),
        backupReminderDismissedUntil: undefined,
      });
    }
    return result;
  }

  async function handleDismissBackupReminder() {
    const tomorrow = getNextDayGregorian(getTodayGregorian());
    await db.settings.update('default', {
      backupReminderDismissedUntil: tomorrow,
    });
  }

  async function handleRestoreBackup(payload: BackupPayload) {
    await restoreBackupInTransaction(payload);
    await syncMonthResults();
    showSuccessToast('toast.backupRestored');
  }

  async function handleEraseAllData() {
    await eraseAllData();
    await ensureSeedGradesAndSubjects();
    clearLastActiveAt();
    setShowTour(false);
    setModal({ type: 'none' });
    setTab('home');
    setUnlocked(false);
    setInFirstStart(true);
  }

  async function handleCloseTour() {
    setShowTour(false);
    if (!settings.tourCompleted) {
      await db.settings.update('default', { tourCompleted: true });
    }
  }

  const showDemoBanner = hasDemoData({
    families,
    students,
    studentGrades,
    sessions,
    payments,
    monthResults,
  });

  const backupReminder = getBackupReminderState({
    lastBackupAt: settings.lastBackupAt,
    backupEveryDays: settings.backupEveryDays,
    backupReminderDismissedUntil: settings.backupReminderDismissedUntil,
    hasData: activeSessions.length > 0 || activePayments.length > 0,
    todayGregorian: getTodayGregorian(),
  });

  const lang = settings.language ?? 'am';
  const t = (
    key: Parameters<typeof translate>[1],
    params?: Parameters<typeof translate>[2],
  ) => translate(lang, key, params);

  const dueCount = families
    .filter((f) => f.active)
    .filter(
      (family) =>
        calculateFamilyLedger({
          family,
          students,
          sessions: activeSessions,
          payments: activePayments,
        }).isDue,
    ).length;

  return (
    <I18nProvider lang={lang}>
      <PwaUpdateBanner />

      {!loading && inFirstStart ? (
        <FirstStartScreen
          settings={settings}
          hasExistingFamilies={families.length > 0}
          initialLanguage={settings.language ?? 'am'}
          initialTeacherName={settings.teacherName}
          onSelectLanguage={async (language) => {
            await handleUpdateSettings({ language });
          }}
          onSaveSecuritySetup={handleSaveSecuritySetup}
          onRestoreBackup={handleRestoreBackup}
          onFinishToAddFamily={() => {
            setInFirstStart(false);
            markUnlocked();
            setTab('people');
          }}
          onFinishToHome={() => {
            setInFirstStart(false);
            markUnlocked();
            setTab('home');
          }}
        />
      ) : !loading && settings.pinHash && !unlocked ? (
        <PinLockScreen
          settings={settings}
          onUnlock={handleUnlock}
          onRecordFailedAttempt={handleRecordFailedAttempt}
          onResetPin={handleResetPin}
          onEraseAllData={handleEraseAllData}
        />
      ) : (
        <div className="app-shell app-canvas min-h-dvh text-foreground">
          {/* Minimal Top Header */}
          <header className="px-4 safe-top pb-2">
            <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
              <img
                src="/icon.svg"
                alt={t('app.name')}
                className="w-10 h-10 rounded-[14px] shadow-xs shrink-0"
              />
              {modal.type === 'none' && tab === 'home' && families.length > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setModal({ type: 'add_payment' })}
                  className="shrink-0 px-4"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t('home.paymentShort')}</span>
                </Button>
              )}
            </div>
          </header>

          {/* Main content */}
          <main
            className={`max-w-lg mx-auto px-4 pt-2 ${
              modal.type === 'none' ? 'pb-32' : 'pb-4'
            }`}
          >
            {loading ? (
              <p className="text-center text-sm text-muted-foreground py-12">
                {t('common.loading')}
              </p>
            ) : modal.type === 'log_session' ? (
              <LogSessionScreen
                students={students}
                subjects={subjects}
                studentGrades={studentGrades}
                gradePrices={gradePrices}
                sessions={activeSessions}
                initialSession={modal.session}
                onSave={handleSaveSession}
                onCancel={() => setModal({ type: 'none' })}
              />
            ) : modal.type === 'add_payment' ? (
              <AddPaymentScreen
                families={families}
                students={students}
                sessions={activeSessions}
                payments={activePayments}
                initialFamilyId={modal.familyId}
                initialPayment={modal.payment}
                onSave={handleSavePayment}
                onCancel={() => setModal({ type: 'none' })}
              />
            ) : tab === 'home' ? (
              <HomeScreen
                families={families}
                students={students}
                subjects={subjects}
                sessions={activeSessions}
                payments={activePayments}
                monthResults={monthResults}
                repeatingStudentIds={repeatingStudentIds}
                seeding={seeding}
                showDemoBanner={showDemoBanner}
                backupReminder={backupReminder}
                onBackupNow={async () => {
                  await handleBackupNow();
                }}
                onDismissBackupReminder={handleDismissBackupReminder}
                onLoadDemoData={
                  import.meta.env.DEV ? handleLoadDemoData : undefined
                }
                onRemoveDemoData={handleRemoveDemoData}
                onOpenLogSession={() => setModal({ type: 'log_session' })}
                onGoToPeople={() => setTab('people')}
                onOpenAddPayment={(familyId) =>
                  setModal({ type: 'add_payment', familyId })
                }
                onOpenParentMessage={(family) => setMessageFamily(family)}
                onRepeatLastSession={handleRepeatLastSession}
              />
            ) : tab === 'history' ? (
              <HistoryScreen
                families={families}
                students={students}
                subjects={subjects}
                sessions={activeSessions}
                payments={activePayments}
                monthResults={monthResults}
                onOpenLogSession={() => setModal({ type: 'log_session' })}
                onEditSession={(session) =>
                  setModal({ type: 'log_session', session })
                }
                onDeleteSession={handleDeleteSession}
                onEditPayment={(payment) =>
                  setModal({ type: 'add_payment', payment })
                }
                onDeletePayment={handleDeletePayment}
              />
            ) : tab === 'settings' ? (
              <SettingsScreen
                families={families}
                students={students}
                grades={grades}
                gradePrices={gradePrices}
                studentGrades={studentGrades}
                sessions={sessions}
                payments={payments}
                subjects={subjects}
                settings={settings}
                storageStatus={storageStatus}
                seeding={seeding}
                onAddGrade={handleAddGrade}
                onRenameGrade={handleRenameGrade}
                onReorderGrade={handleReorderGrade}
                onToggleGradeActive={handleToggleGradeActive}
                onDeleteGrade={handleDeleteGrade}
                onSetGradePrice={handleSetGradePrice}
                onAddSubject={handleAddSubject}
                onRenameSubject={handleRenameSubject}
                onToggleSubjectActive={handleToggleSubjectActive}
                onUpdateSettings={handleUpdateSettings}
                onLoadDemoData={
                  import.meta.env.DEV ? handleLoadDemoData : undefined
                }
                onBackupNow={handleBackupNow}
                onRestoreBackup={handleRestoreBackup}
                onRestoreSession={handleRestoreSession}
                onRestorePayment={handleRestorePayment}
                onEraseAllData={handleEraseAllData}
                onLockNow={handleLockNow}
                onShowTour={() => setShowTour(true)}
              />
            ) : (
              <PeopleScreen
                families={families}
                students={students}
                grades={grades}
                studentGrades={studentGrades}
                sessions={activeSessions}
                settings={settings}
                onSaveFamily={handleSaveFamily}
                onToggleFamilyActive={handleToggleFamilyActive}
                onSaveStudent={handleSaveStudent}
                onToggleStudentActive={handleToggleStudentActive}
              />
            )}
          </main>

          {messageFamily && (
            <ParentMessageModal
              family={messageFamily}
              students={students}
              subjects={subjects}
              sessions={activeSessions}
              payments={activePayments}
              paymentNote={settings.paymentNote}
              teacherName={settings.teacherName}
              onClose={() => setMessageFamily(null)}
            />
          )}

          {showTour && (
            <WelcomeTourModal onClose={() => void handleCloseTour()} />
          )}

          {/* Short success toast (e.g. "Lesson saved.") */}
          {successToastKey && !undoBanner && (
            <div
              role="status"
              aria-live="polite"
              data-testid="success-toast"
              className="fixed safe-bottom-fab left-4 right-20 max-w-lg mx-auto z-30 pointer-events-none"
            >
              <div className="inline-flex items-center gap-2 rounded-[20px] bg-paid-bg text-paid-fg border border-paid-fg/20 px-4 py-3 shadow-lg text-sm font-semibold leading-snug">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t(successToastKey)}</span>
              </div>
            </div>
          )}

          {/* 5-second Undo toast for Repeat last session */}
          {undoBanner && (
            <div className="fixed safe-bottom-fab left-4 right-4 max-w-lg mx-auto z-30">
              <div className="rounded-[22px] bg-primary text-primary-foreground px-4 py-3 shadow-lg flex items-center justify-between gap-3">
                <div className="text-sm font-semibold leading-snug">
                  {t('home.undoLogged', {
                    student: undoBanner.studentName,
                    subject: undoBanner.subjectName,
                    hours: undoBanner.hours,
                  })}
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleUndoRepeat}
                  className="bg-money-bg text-money-fg hover:opacity-90 shrink-0 rounded-[16px]"
                >
                  {t('common.undo')}
                </Button>
              </div>
            </div>
          )}

          {/* Liquid Glass Floating Bottom Tab Bar */}
          {modal.type === 'none' && (
            <nav className="fixed safe-bottom-nav left-3 right-3 z-20 pointer-events-none">
              <div className="glass-dock pointer-events-auto max-w-lg mx-auto rounded-[24px] p-1.5 grid grid-cols-4 gap-0.5">
                {(
                  [
                    { id: 'home', labelKey: 'nav.home', badge: dueCount, Icon: Home },
                    { id: 'history', labelKey: 'nav.history', badge: 0, Icon: Clock },
                    { id: 'people', labelKey: 'nav.people', badge: 0, Icon: Users },
                    {
                      id: 'settings',
                      labelKey: 'nav.settings',
                      badge: 0,
                      Icon: SettingsIcon,
                    },
                  ] as const
                ).map(({ id, labelKey, badge, Icon }) => {
                  const active = tab === id;
                  const tabLabel = t(labelKey);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      aria-label={
                        badge > 0
                          ? `${tabLabel} (${badge} ${t('status.due')})`
                          : tabLabel
                      }
                      className={`min-h-[56px] min-w-0 rounded-[18px] py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 relative cursor-pointer transition-colors motion-reduce:transition-none ${
                        active
                          ? 'bg-primary text-primary-foreground font-bold shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Icon
                        className="w-5 h-5 shrink-0"
                        strokeWidth={active ? 2.25 : 1.85}
                      />
                      <span className="text-[0.6875rem] leading-tight whitespace-normal text-center break-words max-w-full">
                        {tabLabel}
                      </span>
                      {badge > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1 right-1.5 min-w-[1.125rem] h-[1.125rem] rounded-full bg-destructive text-destructive-foreground text-[0.625rem] font-bold flex items-center justify-center px-1 shadow-xs"
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>
          )}
        </div>
      )}
    </I18nProvider>
  );
}
