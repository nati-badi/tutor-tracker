import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  db,
  ensureDefaultSettings,
  requestPersistentStorage,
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
  const [students, sessions, existingResults] = await Promise.all([
    db.students.toArray(),
    db.sessions.toArray(),
    db.monthResults.toArray(),
  ]);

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
      await requestPersistentStorage();
      const s = await ensureDefaultSettings();
      await ensureSeedGradesAndSubjects();
      await refreshData();
      if (active) {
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

  async function handleSaveSession(session: Session) {
    const isEdit = modal.type === 'log_session' && modal.session != null;
    const isFirstSessionForStudent =
      !isEdit && !data.sessions.some((s) => s.studentId === session.studentId);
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
    await db.sessions.delete(sessionId);
    await refreshData();
  }

  async function handleDeletePayment(paymentId: string) {
    await db.payments.delete(paymentId);
    await refreshData();
  }

  async function handleRepeatLastSession(student: Student) {
    if (repeatingRef.current.has(student.id)) {
      return;
    }
    const lastSession = getLastSessionForStudent(data.sessions, student.id);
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
    hasData: data.sessions.length > 0 || data.payments.length > 0,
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
          sessions: data.sessions,
          payments: data.payments,
        }).isDue,
    ).length;

  return (
    <I18nProvider lang={lang}>
      <div className="app-shell min-h-screen bg-[#EBF3F3] text-[#1E293B]">
        {/* Top Bar */}
        <header className="bg-[#1F3A3D] text-white px-4 py-3 shadow-sm sticky top-0 z-10">
          <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
            <h1 className="text-[19px] font-bold leading-tight">
              {t('app.name')}
            </h1>
            {modal.type === 'none' && tab === 'home' && data.families.length > 0 && (
              <button
                type="button"
                onClick={() => setModal({ type: 'add_payment' })}
                className="min-h-[48px] px-3.5 rounded-xl bg-[#2C5357] text-white text-[15px] font-semibold cursor-pointer shrink-0"
              >
                + {t('home.paymentShort')}
              </button>
            )}
          </div>
        </header>

        <PwaUpdateBanner />

        {/* Main content */}
        <main className="max-w-xl mx-auto p-4 pb-24">
          {loading ? (
            <p className="text-center text-sm text-slate-500 py-10">
              {t('common.loading')}
            </p>
          ) : modal.type === 'log_session' ? (
            <LogSessionScreen
              students={data.students}
              subjects={data.subjects}
              studentGrades={data.studentGrades}
              gradePrices={data.gradePrices}
              initialSession={modal.session}
              onSave={handleSaveSession}
              onCancel={() => setModal({ type: 'none' })}
            />
          ) : modal.type === 'add_payment' ? (
            <AddPaymentScreen
              families={data.families}
              students={data.students}
              sessions={data.sessions}
              payments={data.payments}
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
              sessions={data.sessions}
              payments={data.payments}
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
              sessions={data.sessions}
              payments={data.payments}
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
              grades={data.grades}
              gradePrices={data.gradePrices}
              studentGrades={data.studentGrades}
              sessions={data.sessions}
              subjects={data.subjects}
              settings={data.settings}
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
              onEraseAllData={handleEraseAllData}
              onLockNow={() => setUnlocked(false)}
            />
          ) : (
            <PeopleScreen
              families={data.families}
              students={data.students}
              grades={data.grades}
              studentGrades={data.studentGrades}
              sessions={data.sessions}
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
            sessions={data.sessions}
            payments={data.payments}
            onClose={() => setMessageFamily(null)}
          />
        )}

        {/* 5-second Undo toast for Repeat last session */}
        {undoBanner && (
          <div className="fixed bottom-20 left-4 right-4 max-w-xl mx-auto z-30">
            <div className="rounded-xl bg-[#1F3A3D] text-white px-4 py-3 shadow-lg flex items-center justify-between gap-3">
              <div className="text-sm font-semibold">
                {t('home.undoLogged', {
                  student: undoBanner.studentName,
                  subject: undoBanner.subjectName,
                  hours: undoBanner.hours,
                })}
              </div>
              <button
                type="button"
                onClick={handleUndoRepeat}
                className="min-h-[48px] px-4 rounded-xl bg-[#FEF3C7] text-[#92400E] font-bold text-[16px] shrink-0 cursor-pointer"
              >
                {t('common.undo')}
              </button>
            </div>
          </div>
        )}

        {/* Bottom Tab Bar */}
        {modal.type === 'none' && (
          <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-[#D1E5E6] z-20">
            <div className="max-w-xl mx-auto grid grid-cols-4">
              {(
                [
                  { id: 'home', labelKey: 'nav.home', badge: dueCount },
                  { id: 'history', labelKey: 'nav.history', badge: 0 },
                  { id: 'people', labelKey: 'nav.people', badge: 0 },
                  { id: 'settings', labelKey: 'nav.settings', badge: 0 },
                ] as const
              ).map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`min-h-[56px] py-2 px-1 flex flex-col items-center justify-center relative cursor-pointer ${
                      active ? 'text-[#1F3A3D] font-bold' : 'text-slate-500'
                    }`}
                  >
                    <span className="text-[13px] leading-tight whitespace-nowrap">
                      {t(item.labelKey)}
                    </span>
                    {item.badge > 0 && (
                      <span className="absolute top-1.5 right-3 min-w-[18px] h-[18px] rounded-full bg-[#991B1B] text-white text-[10px] font-bold flex items-center justify-center px-1">
                        {item.badge}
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
