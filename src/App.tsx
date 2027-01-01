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
} from './logic/settingsRules';
import {
  getMissingMonthResults,
  sumHoursInPeriod,
} from './logic/teachingMonth';
import { shouldTriggerWelcomeTour } from './logic/tour';
import {
  getThemeMetaColor,
  isDarkResolvedTheme,
  resolveTheme,
} from './logic/theme';
import { getLocalizedName, I18nProvider, translate, type TranslationKey } from './i18n';
import { CheckCircle2, Clock, Home, Plus, Settings as SettingsIcon, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { hapticSelection, hapticSuccess } from '@/lib/haptics';
import { useBackButton } from '@/lib/useBackHandler';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { useVisualViewport } from '@/lib/useVisualViewport';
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
const TAB_ORDER: readonly Tab[] = ['home', 'history', 'people', 'settings'];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function shouldIgnoreTabSwipeTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (
    target.closest(
      'input, textarea, select, [role="slider"], [contenteditable="true"], [role="dialog"], .bottom-nav',
    )
  ) {
    return true;
  }
  let el: Element | null = target;
  while (el && el !== document.body) {
    if (el.scrollWidth > el.clientWidth + 2) {
      const style = window.getComputedStyle(el);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}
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
  const [inSubView, setInSubView] = useState(false);
  const [tabSwipeDir, setTabSwipeDir] = useState<'left' | 'right' | null>(null);
  const tabTouchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const tabScrollRef = useRef<Partial<Record<Tab, number>>>({});
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [modal, setModal] = useState<ModalScreen>({ type: 'none' });
  const [messageFamily, setMessageFamily] = useState<Family | null>(null);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  async function handleInstallApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }

  function handleSelectTab(nextTab: Tab, swipeDir: 'left' | 'right' | null = null) {
    if (nextTab === tab && !inSubView && modal.type === 'none') {
      hapticSelection();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    hapticSelection();
    if (!inSubView && modal.type === 'none') {
      tabScrollRef.current[tab] = window.scrollY;
    }
    setTabSwipeDir(swipeDir);
    setInSubView(false);
    setTab(nextTab);
    const savedY = tabScrollRef.current[nextTab] ?? 0;
    requestAnimationFrame(() => window.scrollTo({ top: savedY }));
  }

  useBackButton(modal.type !== 'none', () => {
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

  const canSwipeTabs =
    !loading &&
    !inFirstStart &&
    unlocked &&
    modal.type === 'none' &&
    !inSubView &&
    !messageFamily &&
    !showTour;

  function handleAppTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (!canSwipeTabs || e.touches.length !== 1) {
      tabTouchStartRef.current = null;
      return;
    }
    if (shouldIgnoreTabSwipeTarget(e.target)) {
      tabTouchStartRef.current = null;
      return;
    }
    tabTouchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      time: performance.now(),
    };
  }

  function handleAppTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    const start = tabTouchStartRef.current;
    tabTouchStartRef.current = null;
    if (!start || !canSwipeTabs || e.changedTouches.length !== 1) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const dt = Math.max(1, performance.now() - start.time);
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    const isHorizontalSwipe =
      absDx > absDy * 1.4 && (absDx > 56 || (absDx > 36 && absDx / dt > 0.35));
    if (!isHorizontalSwipe) return;

    const currentIdx = TAB_ORDER.indexOf(tab);
    if (currentIdx < 0) return;

    if (dx < 0 && currentIdx < TAB_ORDER.length - 1) {
      handleSelectTab(TAB_ORDER[currentIdx + 1], 'left');
    } else if (dx > 0 && currentIdx > 0) {
      handleSelectTab(TAB_ORDER[currentIdx - 1], 'right');
    }
  }

  const { pullDistance, refreshing } = usePullToRefresh(
    async () => {
      await syncMonthResults();
    },
    !loading && !inFirstStart && unlocked && modal.type === 'none',
  );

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
    hapticSuccess();
    setModal({ type: 'none' });
    if (!isEdit) {
      setTab('home');
    }
    showSuccessToast(isEdit ? 'toast.sessionUpdated' : 'toast.sessionSaved');
  }

  async function handleSavePayment(payment: Payment) {
    const isEdit = modal.type === 'add_payment' && modal.payment != null;
    await db.payments.put(payment);
    hapticSuccess();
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

  useVisualViewport();

  useEffect(() => {
    const theme = settings.theme;
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');

    function applyTheme() {
      const resolved = resolveTheme(theme, mq.matches);
      const isDark = isDarkResolvedTheme(resolved);
      const themeHex = getThemeMetaColor(resolved);
      root.dataset.theme = resolved;
      root.classList.toggle('dark', isDark);
      root.style.colorScheme = isDark ? 'dark' : 'light';
      root.style.backgroundColor = themeHex;
      document.body.style.backgroundColor = themeHex;
      let metaTheme = document.querySelector('meta[name="theme-color"]');
      if (!metaTheme) {
        metaTheme = document.createElement('meta');
        metaTheme.setAttribute('name', 'theme-color');
        document.head.appendChild(metaTheme);
      }
      metaTheme.removeAttribute('media');
      metaTheme.setAttribute('content', themeHex);
    }

    applyTheme();
    if (theme === 'auto') {
      mq.addEventListener('change', applyTheme);
      return () => mq.removeEventListener('change', applyTheme);
    }
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.dataset.amFont = settings.amharicFont ?? 'default';
  }, [settings.amharicFont]);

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
    name: string;
    initialPriceSantim?: number;
  }) {
    const gradeId = crypto.randomUUID();
    await db.grades.put({
      id: gradeId,
      name: input.name.trim(),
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

  async function handleRenameGrade(gradeId: string, name: string) {
    await db.grades.update(gradeId, { name: name.trim() });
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

  async function handleAddSubject(name: string) {
    await db.subjects.put({
      id: crypto.randomUUID(),
      name: name.trim(),
      active: true,
    });
  }

  async function handleRenameSubject(subjectId: string, name: string) {
    await db.subjects.update(subjectId, { name: name.trim() });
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
        <div
          className="app-shell app-canvas min-h-dvh text-foreground"
          onTouchStart={handleAppTouchStart}
          onTouchEnd={handleAppTouchEnd}
          onTouchCancel={() => {
            tabTouchStartRef.current = null;
          }}
        >
          {/* Pull-to-refresh indicator */}
          {(pullDistance > 6 || refreshing) && (
            <div
              aria-live="polite"
              aria-hidden="true"
              className={`pull-refresh-indicator ${refreshing ? 'is-refreshing' : ''}`}
              style={{
                transform: `translate3d(-50%, ${Math.round(
                  refreshing ? 16 : Math.min(48, pullDistance * 0.7),
                )}px, 0)`,
                opacity: refreshing ? 1 : Math.min(1, pullDistance / 36),
              }}
            >
              <span
                className="pull-refresh-spinner"
                style={
                  refreshing
                    ? undefined
                    : { transform: `rotate(${Math.round(pullDistance * 4)}deg)` }
                }
              />
            </div>
          )}

          {/* Consistent Sticky Root TopBar (hidden when a modal or sub-view renders its own SubViewTopBar) */}
          {modal.type === 'none' && !inSubView && (
            <header className="sticky top-0 z-20 top-bar-sticky safe-top">
              <div className="max-w-lg mx-auto px-4 min-h-[60px] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={`${import.meta.env.BASE_URL}icon.svg`}
                    alt={t('app.name')}
                    className="w-8 h-8 rounded-[10px] shrink-0"
                  />
                  <span className="text-[1.0625rem] font-bold tracking-tight text-foreground truncate">
                    {t('app.name')}
                  </span>
                </div>
                {tab === 'home' && families.length > 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setModal({ type: 'add_payment' })}
                    className="shrink-0 px-3.5"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.1} />
                    <span>{t('home.paymentShort')}</span>
                  </Button>
                )}
              </div>
            </header>
          )}

          {/* Main content */}
          <main
            className={`max-w-lg mx-auto px-4 ${
              modal.type === 'none' && !inSubView ? 'pt-3 pb-24' : 'pt-0 pb-24'
            }`}
          >
            {loading ? (
              <div
                className="skeleton-list"
                aria-busy="true"
                aria-label={t('common.loading')}
              >
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="skeleton-row">
                    <div className="skeleton-line skeleton-title" />
                    <div className="skeleton-line skeleton-sub" />
                  </div>
                ))}
              </div>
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
            ) : (
              <div
                key={tab}
                className={`tab-swipe-panel ${tabSwipeDir ? `tab-swipe-${tabSwipeDir}` : ''}`}
                onAnimationEnd={() => setTabSwipeDir(null)}
              >
                {tab === 'home' ? (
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
                    onGoToPeople={() => handleSelectTab('people')}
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
                    onSubViewChange={setInSubView}
                    canInstallApp={Boolean(installPrompt)}
                    onInstallApp={() => void handleInstallApp()}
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
                    onSubViewChange={setInSubView}
                  />
                )}
              </div>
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
              <div className="inline-flex items-center gap-2 rounded-[20px] bg-paid-bg text-paid-fg px-4 py-3 shadow-lg text-sm font-semibold leading-snug">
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
                  className="bg-money-bg text-money-fg shrink-0 rounded-[16px]"
                >
                  {t('common.undo')}
                </Button>
              </div>
            </div>
          )}

          {/* Docked Full-Width BottomNav */}
          {modal.type === 'none' && (
            <nav aria-label={t('app.name')} className="bottom-nav">
              <div className="bottom-nav-inner">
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
                      data-active={active ? 'true' : 'false'}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => handleSelectTab(id)}
                      aria-label={
                        badge > 0
                          ? `${tabLabel} (${badge} ${t('status.due')})`
                          : tabLabel
                      }
                      className="bottom-nav-item"
                    >
                      <Icon
                        className="w-5 h-5 shrink-0"
                        strokeWidth={active ? 2.2 : 1.85}
                        fill={active ? 'currentColor' : 'none'}
                        fillOpacity={active ? 0.16 : 0}
                        aria-hidden="true"
                      />
                      <span className="bottom-nav-label leading-none">
                        {tabLabel}
                      </span>
                      {badge > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1 right-1 min-w-[1.125rem] h-[1.125rem] rounded-full bg-destructive text-destructive-foreground text-[0.625rem] font-bold flex items-center justify-center px-1 tabular-nums"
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
