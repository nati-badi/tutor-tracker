import { useCallback, useEffect, useRef, useState } from 'react';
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
import { ensureSeedGradesAndSubjects, loadDemoData } from './db/seed';
import type {
  Family,
  Grade,
  GradePrice,
  MonthResult,
  Payment,
  Session,
  Settings,
  Student,
  StudentGrade,
  Subject,
} from './db/types';
import {
  createBackupPayload,
  getBackupReminderState,
  getNextDayGregorian,
  type BackupPayload,
} from './logic/backup';
import { getTodayGregorian } from './logic/dates';
import {
  calculateFamilyLedger,
  getLastSessionForStudent,
  resolveSessionPrice,
} from './logic/money';
import { shouldLockAfterBackground } from './logic/security';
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
import { getLocalizedName, I18nProvider, translate } from './i18n';
import { Clock, Home, Plus, Settings as SettingsIcon, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FirstStartScreen } from './components/FirstStartScreen';
import { ParentMessageModal } from './components/ParentMessageModal';
import { PinLockScreen } from './components/PinLockScreen';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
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

interface LoadedData {
  families: Family[];
  students: Student[];
  grades: Grade[];
  studentGrades: StudentGrade[];
  gradePrices: GradePrice[];
  subjects: Subject[];
  sessions: Session[];
  payments: Payment[];
  monthResults: MonthResult[];
  settings: Settings;
}

interface UndoBanner {
  sessionId: string;
  studentName: string;
  subjectName: string;
  hours: number;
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
      today,
    });
    for (const item of missing) {
      toAdd.push({
        id: `${item.studentId}:${item.monthStart}`,
        ...item,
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
  const [data, setData] = useState<LoadedData>({
    families: [],
    students: [],
    grades: [],
    studentGrades: [],
    gradePrices: [],
    subjects: [],
    sessions: [],
    payments: [],
    monthResults: [],
    settings: { ...DEFAULT_SETTINGS },
  });
  const [loading, setLoading] = useState(true);
  const [storageStatus, setStorageStatus] =
    useState<StorageProtectionStatus>('unsupported');
  const [unlocked, setUnlocked] = useState(false);
  const [inFirstStart, setInFirstStart] = useState(false);
  const hiddenAtRef = useRef<number | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [modal, setModal] = useState<ModalScreen>({ type: 'none' });
  const [messageFamily, setMessageFamily] = useState<Family | null>(null);
  const [repeatingStudentIds, setRepeatingStudentIds] = useState<Set<string>>(
    () => new Set(),
  );
  const repeatingRef = useRef<Set<string>>(new Set());
  const [undoBanner, setUndoBanner] = useState<UndoBanner | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const refreshData = useCallback(async () => {
    await syncMonthResults();
    const [
      families,
      students,
      grades,
      studentGrades,
      gradePrices,
      subjects,
      sessions,
      payments,
      monthResults,
      settingsRow,
    ] = await Promise.all([
      db.families.toArray(),
      db.students.toArray(),
      db.grades.toArray(),
      db.studentGrades.toArray(),
      db.gradePrices.toArray(),
      db.subjects.toArray(),
      db.sessions.toArray(),
      db.payments.toArray(),
      db.monthResults.toArray(),
      ensureDefaultSettings(),
    ]);
    setData({
      families,
      students,
      grades,
      studentGrades,
      gradePrices,
      subjects,
      sessions,
      payments,
      monthResults,
      settings: settingsRow,
    });
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const protectionStatus = await ensurePersistentStorage();
      await purgeExpiredDeletedRecords();
      const s = await ensureDefaultSettings();
      await ensureSeedGradesAndSubjects();
      await refreshData();
      if (active) {
        setStorageStatus(protectionStatus);
        if (!s.pinHash) {
          setInFirstStart(true);
        }
        setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
      if (undoTimerRef.current != null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, [refreshData]);

  async function handleLoadDemoData() {
    setSeeding(true);
    try {
      await loadDemoData();
      await refreshData();
      setTab('home');
    } finally {
      setSeeding(false);
    }
  }

  const activeSessions = filterActiveRecords(data.sessions);
  const activePayments = filterActiveRecords(data.payments);

  async function handleSaveSession(session: Session) {
    const isEdit = modal.type === 'log_session' && modal.session != null;
    const isFirstSessionForStudent =
      !isEdit && !activeSessions.some((s) => s.studentId === session.studentId);
    await db.sessions.put(session);
    if (isFirstSessionForStudent) {
      await db.students.update(session.studentId, { monthStart: session.date });
    }
    await refreshData();
    setModal({ type: 'none' });
    if (!isEdit) {
      setTab('home');
    }
  }

  async function handleSavePayment(payment: Payment) {
    const isEdit = modal.type === 'add_payment' && modal.payment != null;
    await db.payments.put(payment);
    await refreshData();
    setModal({ type: 'none' });
    if (!isEdit) {
      setTab('home');
    }
  }

  async function handleDeleteSession(sessionId: string) {
    await db.sessions.update(sessionId, { deletedAt: new Date().toISOString() });
    await refreshData();
  }

  async function handleDeletePayment(paymentId: string) {
    await db.payments.update(paymentId, { deletedAt: new Date().toISOString() });
    await refreshData();
  }

  async function handleRestoreSession(sessionId: string) {
    const existing = await db.sessions.get(sessionId);
    if (existing) {
      await db.sessions.put(restoreDeletedRecord(existing));
      await refreshData();
    }
  }

  async function handleRestorePayment(paymentId: string) {
    const existing = await db.payments.get(paymentId);
    if (existing) {
      await db.payments.put(restoreDeletedRecord(existing));
      await refreshData();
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
      studentGrades: data.studentGrades,
      gradePrices: data.gradePrices,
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
      await refreshData();

      const matchedSubject = data.subjects.find(
        (s) => s.id === lastSession.subjectId,
      );
      const subjectName = matchedSubject
        ? getLocalizedName(matchedSubject, data.settings.language ?? 'am')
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
    await refreshData();
  }

  useEffect(() => {
    const theme = data.settings.theme;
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
  }, [data.settings.theme]);

  async function handleSaveFamily(family: Family) {
    await db.families.put(family);
    await refreshData();
  }

  async function handleToggleFamilyActive(familyId: string, active: boolean) {
    await db.families.update(familyId, { active });
    await refreshData();
  }

  async function handleSaveStudent(
    student: Student,
    gradeSelection?:
      | { mode: 'new'; gradeId: string }
      | { mode: 'change'; gradeId: string },
  ) {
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
        existingStudentGrades: data.studentGrades,
        todayGregorian: today,
        createId: () => crypto.randomUUID(),
      });
      await db.studentGrades.put(row);
    }
    await refreshData();
  }

  async function handleToggleStudentActive(studentId: string, active: boolean) {
    await db.students.update(studentId, { active });
    await refreshData();
  }

  async function handleAddGrade(input: {
    nameAm: string;
    nameEn?: string;
    initialPriceSantim?: number;
  }) {
    const maxOrder = data.grades.reduce((m, g) => Math.max(m, g.sortOrder), 0);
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
    await refreshData();
  }

  async function handleRenameGrade(
    gradeId: string,
    nameAm: string,
    nameEn?: string,
  ) {
    await db.grades.update(gradeId, { nameAm, nameEn });
    await refreshData();
  }

  async function handleReorderGrade(gradeId: string, direction: 'up' | 'down') {
    const updated = reorderGrades(data.grades, gradeId, direction);
    await db.grades.bulkPut(updated);
    await refreshData();
  }

  async function handleToggleGradeActive(gradeId: string, active: boolean) {
    await db.grades.update(gradeId, { active });
    await refreshData();
  }

  async function handleDeleteGrade(gradeId: string) {
    if (
      !canDeleteGrade(gradeId, data.studentGrades, data.sessions, data.gradePrices)
    ) {
      return;
    }
    await db.grades.delete(gradeId);
    await refreshData();
  }

  async function handleSetGradePrice(gradeId: string, pricePerHourSantim: number) {
    const today = getTodayGregorian();
    const row = buildGradePriceSave({
      gradeId,
      pricePerHourSantim,
      existingGradePrices: data.gradePrices,
      todayGregorian: today,
      createId: () => crypto.randomUUID(),
    });
    await db.gradePrices.put(row);
    await refreshData();
  }

  async function handleAddSubject(nameAm: string, nameEn?: string) {
    await db.subjects.put({
      id: crypto.randomUUID(),
      nameAm,
      nameEn,
      active: true,
    });
    await refreshData();
  }

  async function handleRenameSubject(
    subjectId: string,
    nameAm: string,
    nameEn?: string,
  ) {
    await db.subjects.update(subjectId, { nameAm, nameEn });
    await refreshData();
  }

  async function handleToggleSubjectActive(subjectId: string, active: boolean) {
    await db.subjects.update(subjectId, { active });
    await refreshData();
  }

  async function handleUpdateSettings(patch: Partial<Settings>) {
    await db.settings.update('default', patch);
    await refreshData();
  }

  async function handleDismissMonthResult(monthResultId: string) {
    await db.monthResults.update(monthResultId, { dismissed: true });
    await refreshData();
  }

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
      } else {
        if (
          data.settings.pinHash &&
          shouldLockAfterBackground(hiddenAtRef.current, Date.now())
        ) {
          setUnlocked(false);
        }
        hiddenAtRef.current = null;
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [data.settings.pinHash]);

  async function handleSaveSecuritySetup(setup: {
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
    await refreshData();
    setUnlocked(true);
  }

  async function handleUnlock() {
    await db.settings.update('default', {
      failedPinAttempts: 0,
      pinLockedUntil: undefined,
    });
    await refreshData();
    setUnlocked(true);
  }

  async function handleRecordFailedAttempt(
    failedPinAttempts: number,
    pinLockedUntil?: string,
  ) {
    await db.settings.update('default', {
      failedPinAttempts,
      pinLockedUntil,
    });
    await refreshData();
  }

  async function handleResetPin(pinHash: string, pinSalt: string) {
    await db.settings.update('default', {
      pinHash,
      pinSalt,
      failedPinAttempts: 0,
      pinLockedUntil: undefined,
    });
    await refreshData();
    setUnlocked(true);
  }

  async function handleBackupNow(): Promise<'shared' | 'downloaded' | 'cancelled'> {
    const today = getTodayGregorian();
    const payload = createBackupPayload(data);
    const result = await exportBackupFile(payload, today);
    if (result === 'shared' || result === 'downloaded') {
      await db.settings.update('default', {
        lastBackupAt: new Date().toISOString(),
        backupReminderDismissedUntil: undefined,
      });
      await refreshData();
    }
    return result;
  }

  async function handleDismissBackupReminder() {
    const tomorrow = getNextDayGregorian(getTodayGregorian());
    await db.settings.update('default', {
      backupReminderDismissedUntil: tomorrow,
    });
    await refreshData();
  }

  async function handleRestoreBackup(payload: BackupPayload) {
    await restoreBackupInTransaction(payload);
    await refreshData();
  }

  async function handleEraseAllData() {
    await eraseAllData();
    await ensureSeedGradesAndSubjects();
    await refreshData();
    setModal({ type: 'none' });
    setTab('home');
    setUnlocked(false);
    setInFirstStart(true);
  }

  const backupReminder = getBackupReminderState({
    lastBackupAt: data.settings.lastBackupAt,
    backupEveryDays: data.settings.backupEveryDays,
    backupReminderDismissedUntil: data.settings.backupReminderDismissedUntil,
    hasData: activeSessions.length > 0 || activePayments.length > 0,
    todayGregorian: getTodayGregorian(),
  });

  const lang = data.settings.language ?? 'am';
  const t = (
    key: Parameters<typeof translate>[1],
    params?: Parameters<typeof translate>[2],
  ) => translate(lang, key, params);

  if (!loading && inFirstStart) {
    return (
      <I18nProvider lang={lang}>
        <FirstStartScreen
          hasExistingFamilies={data.families.length > 0}
          onSaveSecuritySetup={handleSaveSecuritySetup}
          onRestoreBackup={handleRestoreBackup}
          onFinishToAddFamily={() => {
            setInFirstStart(false);
            setUnlocked(true);
            setTab('people');
          }}
          onFinishToHome={() => {
            setInFirstStart(false);
            setUnlocked(true);
            setTab('home');
          }}
        />
      </I18nProvider>
    );
  }

  if (!loading && data.settings.pinHash && !unlocked) {
    return (
      <I18nProvider lang={lang}>
        <PinLockScreen
          settings={data.settings}
          onUnlock={handleUnlock}
          onRecordFailedAttempt={handleRecordFailedAttempt}
          onResetPin={handleResetPin}
          onEraseAllData={handleEraseAllData}
        />
      </I18nProvider>
    );
  }

  const dueCount = data.families
    .filter((f) => f.active)
    .filter(
      (family) =>
        calculateFamilyLedger({
          family,
          students: data.students,
          sessions: activeSessions,
          payments: activePayments,
        }).isDue,
    ).length;

  return (
    <I18nProvider lang={lang}>
      <div className="app-shell app-canvas min-h-screen text-foreground">
        {/* Minimal Top Header */}
        <header className="px-4 pt-5 pb-2">
          <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
            <img
              src="/icon.svg"
              alt={t('app.name')}
              className="w-10 h-10 rounded-[14px] shadow-xs shrink-0"
            />
            {modal.type === 'none' && tab === 'home' && data.families.length > 0 && (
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

        <PwaUpdateBanner />

        {/* Main content */}
        <main className="max-w-lg mx-auto px-4 pt-2 pb-32">
          {loading ? (
            <p className="text-center text-sm text-muted-foreground py-12">
              {t('common.loading')}
            </p>
          ) : modal.type === 'log_session' ? (
            <LogSessionScreen
              students={data.students}
              subjects={data.subjects}
              studentGrades={data.studentGrades}
              gradePrices={data.gradePrices}
              sessions={activeSessions}
              initialSession={modal.session}
              onSave={handleSaveSession}
              onCancel={() => setModal({ type: 'none' })}
            />
          ) : modal.type === 'add_payment' ? (
            <AddPaymentScreen
              families={data.families}
              students={data.students}
              sessions={activeSessions}
              payments={activePayments}
              initialFamilyId={modal.familyId}
              initialPayment={modal.payment}
              onSave={handleSavePayment}
              onCancel={() => setModal({ type: 'none' })}
            />
          ) : tab === 'home' ? (
            <HomeScreen
              families={data.families}
              students={data.students}
              subjects={data.subjects}
              sessions={activeSessions}
              payments={activePayments}
              monthResults={data.monthResults}
              repeatingStudentIds={repeatingStudentIds}
              seeding={seeding}
              backupReminder={backupReminder}
              onBackupNow={async () => {
                await handleBackupNow();
              }}
              onDismissBackupReminder={handleDismissBackupReminder}
              onLoadDemoData={handleLoadDemoData}
              onOpenLogSession={() => setModal({ type: 'log_session' })}
              onOpenAddPayment={(familyId) =>
                setModal({ type: 'add_payment', familyId })
              }
              onOpenParentMessage={(family) => setMessageFamily(family)}
              onRepeatLastSession={handleRepeatLastSession}
              onDismissMonthResult={handleDismissMonthResult}
            />
          ) : tab === 'history' ? (
            <HistoryScreen
              families={data.families}
              students={data.students}
              subjects={data.subjects}
              sessions={activeSessions}
              payments={activePayments}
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
              families={data.families}
              students={data.students}
              grades={data.grades}
              gradePrices={data.gradePrices}
              studentGrades={data.studentGrades}
              sessions={data.sessions}
              payments={data.payments}
              subjects={data.subjects}
              settings={data.settings}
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
              onLoadDemoData={handleLoadDemoData}
              onBackupNow={handleBackupNow}
              onRestoreBackup={handleRestoreBackup}
              onRestoreSession={handleRestoreSession}
              onRestorePayment={handleRestorePayment}
              onEraseAllData={handleEraseAllData}
              onLockNow={() => setUnlocked(false)}
            />
          ) : (
            <PeopleScreen
              families={data.families}
              students={data.students}
              grades={data.grades}
              studentGrades={data.studentGrades}
              sessions={activeSessions}
              settings={data.settings}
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
            students={data.students}
            subjects={data.subjects}
            sessions={activeSessions}
            payments={activePayments}
            paymentNote={data.settings.paymentNote}
            teacherName={data.settings.teacherName}
            onClose={() => setMessageFamily(null)}
          />
        )}

        {/* 5-second Undo toast for Repeat last session */}
        {undoBanner && (
          <div className="fixed bottom-24 left-4 right-4 max-w-lg mx-auto z-30">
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
          <nav className="fixed bottom-3 left-3 right-3 z-20 pointer-events-none">
            <div className="glass-dock pointer-events-auto max-w-lg mx-auto rounded-[24px] p-1.5 grid grid-cols-4 gap-1">
              {(
                [
                  { id: 'home', labelKey: 'nav.home', badge: dueCount, Icon: Home },
                  { id: 'history', labelKey: 'nav.history', badge: 0, Icon: Clock },
                  { id: 'people', labelKey: 'nav.people', badge: 0, Icon: Users },
                  { id: 'settings', labelKey: 'nav.settings', badge: 0, Icon: SettingsIcon },
                ] as const
              ).map(({ id, labelKey, badge, Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`min-h-[56px] rounded-[18px] py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 relative cursor-pointer transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground font-bold shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2.25 : 1.85} />
                    <span className="text-[11px] leading-tight whitespace-nowrap">
                      {t(labelKey)}
                    </span>
                    {badge > 0 && (
                      <span className="absolute top-1.5 right-2.5 min-w-[18px] h-[18px] rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center px-1 shadow-xs">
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
    </I18nProvider>
  );
}
