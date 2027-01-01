import type {
  Family,
  MonthResult,
  Payment,
  Session,
  Student,
} from '../db/types';
import type { BackupReminderState } from './backup';
import {
  addDays,
  gregorianToEthiopian,
  gregorianToUnixDays,
  unixDaysToGregorian,
} from './dates';
import {
  calculateFamilyLedger,
  getLastSessionForStudent,
  type FamilyLedgerSummary,
} from './money';
import { filterActiveRecords } from './softDelete';
import {
  getCurrentTeachingMonth,
  type TeachingMonthStatus,
} from './teachingMonth';

export const NO_LESSON_ALERT_AFTER_DAYS = 7;
export const TREND_WEEK_COUNT = 8;
export const MAX_DASHBOARD_INSIGHTS = 3;

export interface WeekRange {
  weekStart: string; // YYYY-MM-DD (Monday)
  weekEnd: string; // YYYY-MM-DD (Sunday)
}

export type DashboardAlert =
  | {
      type: 'payment_due';
      familyId: string;
      familyName: string;
      parentLabel: string;
      balanceOwedSantim: number;
      countingStudentCount: number;
    }
  | {
      type: 'student_late';
      studentId: string;
      studentName: string;
      lateHours: number;
      doneHours: number;
      expectedHours: number;
      daysLeft: number;
    }
  | {
      type: 'no_lesson_logged';
      studentId: string;
      studentName: string;
      days: number;
      lastSessionDate: string;
    }
  | {
      type: 'backup_overdue';
      neverBackedUp: boolean;
      daysSinceBackup: number | null;
    };

export interface StudentWeeklyProgress {
  studentId: string;
  studentName: string;
  familyId: string;
  doneHours: number;
  targetHours: number;
  progressPct: number;
  isComplete: boolean;
  lastSession: Session | null;
}

export interface StudentMonthlyProgress {
  studentId: string;
  studentName: string;
  familyId: string;
  monthStart: string;
  monthEnd: string;
  doneHours: number;
  expectedHours: number;
  progressPct: number;
  status: TeachingMonthStatus;
  lateHours: number;
  earlyHours: number;
  daysLeft: number;
}

export interface StudentPaycheckProgress {
  studentId: string;
  studentName: string;
  unpaidHours: number;
  expectedHours: number;
  hoursLeft: number;
  hasFinishedCycle: boolean;
}

export interface ParentOwedSummary {
  familyId: string;
  familyName: string;
  parentLabel: string;
  balanceOwedSantim: number;
  creditSantim: number;
  totalPaidSantim: number;
  isDue: boolean;
  students: StudentPaycheckProgress[];
}

export interface DashboardMoneySummary {
  parents: ParentOwedSummary[];
  totalOwedSantim: number;
  collectedThisEthiopianMonthSantim: number;
  ethiopianMonth: number; // 1..13
  ethiopianYear: number;
}

export interface WeeklyTrendPoint {
  weekStart: string; // YYYY-MM-DD (Monday)
  weekEnd: string; // YYYY-MM-DD (Sunday)
  hours: number;
  isCurrentWeek: boolean;
}

export interface WeeklyTrendSummary {
  weeks: WeeklyTrendPoint[];
  maxHours: number;
  totalHours: number;
}

export type DashboardInsight =
  | {
      type: 'student_behind_month';
      studentId: string;
      studentName: string;
      behindHours: number;
    }
  | {
      type: 'parent_owes';
      familyId: string;
      parentLabel: string;
      balanceOwedSantim: number;
    }
  | {
      type: 'no_lesson_recently';
      studentId: string;
      studentName: string;
      days: number;
    }
  | {
      type: 'all_on_track';
    };

export interface DashboardData {
  weekRange: WeekRange;
  alerts: DashboardAlert[];
  weeklyProgress: StudentWeeklyProgress[];
  monthlyProgress: StudentMonthlyProgress[];
  money: DashboardMoneySummary;
  trend: WeeklyTrendSummary;
  insights: DashboardInsight[];
}

export interface BuildDashboardInput {
  families: readonly Family[];
  students: readonly Student[];
  sessions: readonly Session[];
  payments: readonly Payment[];
  monthResults: readonly MonthResult[];
  backupReminder: BackupReminderState;
  today: string; // Gregorian YYYY-MM-DD
}

export function formatDashboardHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/**
 * Returns the Monday (YYYY-MM-DD) of the Monday-to-Sunday week containing `gregorian`.
 */
export function getMondayOfWeek(gregorian: string): string {
  const unixDays = gregorianToUnixDays(gregorian);
  // 1970-01-01 (unixDays = 0) was Thursday (index 3 in Monday-first 0..6)
  const weekdayIndex = (((unixDays + 3) % 7) + 7) % 7;
  return unixDaysToGregorian(unixDays - weekdayIndex);
}

/**
 * Returns the Monday-to-Sunday week range containing `gregorian`.
 */
export function getWeekRange(gregorian: string): WeekRange {
  const weekStart = getMondayOfWeek(gregorian);
  const weekEnd = addDays(weekStart, 6);
  return { weekStart, weekEnd };
}

function getParentLabel(family: Family): string {
  const trimmed = family.parentName?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : family.name;
}

/**
 * Calculates this week's hours (Monday to Sunday) against hoursPerWeek for each active student.
 */
export function calculateWeeklyProgress(params: {
  students: readonly Student[];
  sessions: readonly Session[];
  today: string;
}): { weekRange: WeekRange; items: StudentWeeklyProgress[] } {
  const { students, sessions, today } = params;
  const activeSessions = filterActiveRecords(sessions);
  const weekRange = getWeekRange(today);

  const items: StudentWeeklyProgress[] = students
    .filter((student) => student.active)
    .map((student) => {
      const doneHours = activeSessions
        .filter(
          (s) =>
            s.studentId === student.id &&
            s.date >= weekRange.weekStart &&
            s.date <= weekRange.weekEnd,
        )
        .reduce((sum, s) => sum + s.hours, 0);

      const targetHours = student.hoursPerWeek;
      const progressPct =
        targetHours > 0 ? Math.min(100, (doneHours / targetHours) * 100) : 0;
      const isComplete = targetHours > 0 && doneHours >= targetHours;
      const lastSession = getLastSessionForStudent(activeSessions, student.id);

      return {
        studentId: student.id,
        studentName: student.name,
        familyId: student.familyId,
        doneHours,
        targetHours,
        progressPct,
        isComplete,
        lastSession,
      };
    });

  return { weekRange, items };
}

/**
 * Calculates each active student's independent current-month assessment
 * (only hours logged in the current 28-day teaching month; never carries over
 * unfinished hours from previous months).
 */
export function calculateMonthlyProgress(params: {
  students: readonly Student[];
  sessions: readonly Session[];
  monthResults: readonly MonthResult[];
  today: string;
}): StudentMonthlyProgress[] {
  const { students, sessions, monthResults, today } = params;
  const activeSessions = filterActiveRecords(sessions);

  return students
    .filter((student) => student.active)
    .map((student) => {
      const studentMonthResults = monthResults.filter(
        (mr) => mr.studentId === student.id,
      );
      const currentMonth = getCurrentTeachingMonth(
        student,
        activeSessions,
        today,
        studentMonthResults,
      );
      const progressPct =
        currentMonth.expectedHours > 0
          ? Math.min(100, (currentMonth.doneHours / currentMonth.expectedHours) * 100)
          : 0;

      return {
        studentId: student.id,
        studentName: student.name,
        familyId: student.familyId,
        monthStart: currentMonth.monthStart,
        monthEnd: currentMonth.monthEnd,
        doneHours: currentMonth.doneHours,
        expectedHours: currentMonth.expectedHours,
        progressPct,
        status: currentMonth.status,
        lateHours: currentMonth.lateHours,
        earlyHours: currentMonth.earlyHours,
        daysLeft: currentMonth.daysLeft,
      };
    });
}

/**
 * Calculates total money collected (whole santim) in the current Ethiopian month.
 */
export function calculateCollectedThisEthiopianMonth(params: {
  payments: readonly Payment[];
  today: string;
}): { amountSantim: number; ethiopianMonth: number; ethiopianYear: number } {
  const { payments, today } = params;
  const activePayments = filterActiveRecords(payments);
  const ethToday = gregorianToEthiopian(today);

  let amountSantim = 0;
  for (const payment of activePayments) {
    const ethPayment = gregorianToEthiopian(payment.date);
    if (
      ethPayment.year === ethToday.year &&
      ethPayment.month === ethToday.month
    ) {
      amountSantim += payment.amount;
    }
  }

  return {
    amountSantim,
    ethiopianMonth: ethToday.month,
    ethiopianYear: ethToday.year,
  };
}

/**
 * Calculates owed amounts per active family (reusing calculateFamilyLedger)
 * and total collected in the current Ethiopian month.
 */
export function calculateMoneySummary(params: {
  families: readonly Family[];
  students: readonly Student[];
  sessions: readonly Session[];
  payments: readonly Payment[];
  today: string;
  precomputedLedgers?: ReadonlyMap<string, FamilyLedgerSummary>;
}): DashboardMoneySummary {
  const { families, students, sessions, payments, today, precomputedLedgers } =
    params;
  const activeSessions = filterActiveRecords(sessions);
  const activePayments = filterActiveRecords(payments);

  const studentNameById = new Map(students.map((s) => [s.id, s.name]));

  const parents: ParentOwedSummary[] = families
    .filter((f) => f.active)
    .map((family) => {
      const ledger =
        precomputedLedgers?.get(family.id) ??
        calculateFamilyLedger({
          family,
          students,
          sessions: activeSessions,
          payments: activePayments,
        });

      const studentPaychecks: StudentPaycheckProgress[] = ledger.students
        .filter((s) => s.active)
        .map((s) => ({
          studentId: s.studentId,
          studentName: studentNameById.get(s.studentId) ?? '',
          unpaidHours: s.unpaidHours,
          expectedHours: s.expectedHours,
          hoursLeft: s.hasFinishedCycle
            ? 0
            : Math.max(0, Math.round((s.expectedHours - s.unpaidHours) * 100) / 100),
          hasFinishedCycle: s.hasFinishedCycle,
        }));

      return {
        familyId: family.id,
        familyName: family.name,
        parentLabel: getParentLabel(family),
        balanceOwedSantim: ledger.balanceOwed,
        creditSantim: ledger.credit,
        totalPaidSantim: ledger.totalPaid,
        isDue: ledger.isDue,
        students: studentPaychecks,
      };
    });

  const totalOwedSantim = parents.reduce(
    (sum, item) => sum + item.balanceOwedSantim,
    0,
  );

  const collected = calculateCollectedThisEthiopianMonth({
    payments: activePayments,
    today,
  });

  return {
    parents,
    totalOwedSantim,
    collectedThisEthiopianMonthSantim: collected.amountSantim,
    ethiopianMonth: collected.ethiopianMonth,
    ethiopianYear: collected.ethiopianYear,
  };
}

/**
 * Calculates total hours taught per week (Monday to Sunday) for the last `weekCount` weeks
 * (default 8), ordered oldest first and ending with the current week.
 */
export function calculateWeeklyTrend(params: {
  sessions: readonly Session[];
  today: string;
  weekCount?: number;
}): WeeklyTrendSummary {
  const { sessions, today, weekCount = TREND_WEEK_COUNT } = params;
  const activeSessions = filterActiveRecords(sessions);
  const currentWeekStart = getMondayOfWeek(today);

  const weeks: WeeklyTrendPoint[] = [];
  let maxHours = 0;
  let totalHours = 0;

  for (let i = weekCount - 1; i >= 0; i -= 1) {
    const weekStart = addDays(currentWeekStart, -i * 7);
    const weekEnd = addDays(weekStart, 6);
    const hours = activeSessions
      .filter((s) => s.date >= weekStart && s.date <= weekEnd)
      .reduce((sum, s) => sum + s.hours, 0);

    if (hours > maxHours) {
      maxHours = hours;
    }
    totalHours += hours;

    weeks.push({
      weekStart,
      weekEnd,
      hours,
      isCurrentWeek: i === 0,
    });
  }

  return { weeks, maxHours, totalHours };
}

/**
 * Builds the 1 to 3 short dashboard insights using simple rules.
 */
export function buildDashboardInsights(params: {
  activeStudentsCount: number;
  lateStudents: ReadonlyArray<{
    studentId: string;
    studentName: string;
    lateHours: number;
  }>;
  parentsOwing: ReadonlyArray<{
    familyId: string;
    parentLabel: string;
    balanceOwedSantim: number;
  }>;
  inactiveStudents: ReadonlyArray<{
    studentId: string;
    studentName: string;
    days: number;
  }>;
}): DashboardInsight[] {
  const { activeStudentsCount, lateStudents, parentsOwing, inactiveStudents } =
    params;

  const behindQueue: DashboardInsight[] = [...lateStudents]
    .sort((a, b) => b.lateHours - a.lateHours)
    .map((s) => ({
      type: 'student_behind_month',
      studentId: s.studentId,
      studentName: s.studentName,
      behindHours: s.lateHours,
    }));

  const owesQueue: DashboardInsight[] = [...parentsOwing]
    .filter((p) => p.balanceOwedSantim > 0)
    .sort((a, b) => b.balanceOwedSantim - a.balanceOwedSantim)
    .map((p) => ({
      type: 'parent_owes',
      familyId: p.familyId,
      parentLabel: p.parentLabel,
      balanceOwedSantim: p.balanceOwedSantim,
    }));

  const noLessonQueue: DashboardInsight[] = [...inactiveStudents]
    .sort((a, b) => b.days - a.days)
    .map((s) => ({
      type: 'no_lesson_recently',
      studentId: s.studentId,
      studentName: s.studentName,
      days: s.days,
    }));

  const insights: DashboardInsight[] = [];
  const queues = [behindQueue, owesQueue, noLessonQueue];

  // Round-robin across categories so up to 3 lines cover different actionable topics first
  while (insights.length < MAX_DASHBOARD_INSIGHTS) {
    let added = false;
    for (const queue of queues) {
      if (insights.length >= MAX_DASHBOARD_INSIGHTS) break;
      const next = queue.shift();
      if (next) {
        insights.push(next);
        added = true;
      }
    }
    if (!added) break;
  }

  if (insights.length === 0 && activeStudentsCount > 0) {
    insights.push({ type: 'all_on_track' });
  }

  return insights;
}

/**
 * Builds all dashboard data for the Home screen in one pure calculation.
 */
export function buildDashboardData(input: BuildDashboardInput): DashboardData {
  const {
    families,
    students,
    sessions,
    payments,
    monthResults,
    backupReminder,
    today,
  } = input;

  const activeSessions = filterActiveRecords(sessions);
  const activePayments = filterActiveRecords(payments);
  const activeFamilies = families.filter((f) => f.active);
  const activeStudents = students.filter((s) => s.active);

  // Precompute family ledgers once using existing money logic
  const ledgerByFamilyId = new Map<string, FamilyLedgerSummary>();
  for (const family of activeFamilies) {
    ledgerByFamilyId.set(
      family.id,
      calculateFamilyLedger({
        family,
        students,
        sessions: activeSessions,
        payments: activePayments,
      }),
    );
  }

  // 1) Alerts
  const alerts: DashboardAlert[] = [];

  // 1a) Payment due alerts
  for (const family of activeFamilies) {
    const ledger = ledgerByFamilyId.get(family.id)!;
    if (ledger.isDue) {
      alerts.push({
        type: 'payment_due',
        familyId: family.id,
        familyName: family.name,
        parentLabel: getParentLabel(family),
        balanceOwedSantim: ledger.balanceOwed,
        countingStudentCount: ledger.countingStudentIds.length,
      });
    }
  }

  // 1b) Student late this month (using existing teaching-month logic)
  const lateStudents: Array<{
    studentId: string;
    studentName: string;
    lateHours: number;
  }> = [];

  for (const student of activeStudents) {
    const studentMonthResults = monthResults.filter(
      (mr) => mr.studentId === student.id,
    );
    const currentMonth = getCurrentTeachingMonth(
      student,
      activeSessions,
      today,
      studentMonthResults,
    );
    if (
      today >= currentMonth.monthStart &&
      currentMonth.status === 'late' &&
      currentMonth.lateHours > 0
    ) {
      alerts.push({
        type: 'student_late',
        studentId: student.id,
        studentName: student.name,
        lateHours: currentMonth.lateHours,
        doneHours: currentMonth.doneHours,
        expectedHours: currentMonth.expectedHours,
        daysLeft: currentMonth.daysLeft,
      });
      lateStudents.push({
        studentId: student.id,
        studentName: student.name,
        lateHours: currentMonth.lateHours,
      });
    }
  }

  // 1c) No lesson logged for N days (after 7 days)
  const inactiveStudents: Array<{
    studentId: string;
    studentName: string;
    days: number;
  }> = [];
  const todayUnixDays = gregorianToUnixDays(today);

  for (const student of activeStudents) {
    const lastSession = getLastSessionForStudent(activeSessions, student.id);
    if (!lastSession) continue;
    const daysSince = todayUnixDays - gregorianToUnixDays(lastSession.date);
    if (daysSince > NO_LESSON_ALERT_AFTER_DAYS) {
      alerts.push({
        type: 'no_lesson_logged',
        studentId: student.id,
        studentName: student.name,
        days: daysSince,
        lastSessionDate: lastSession.date,
      });
      inactiveStudents.push({
        studentId: student.id,
        studentName: student.name,
        days: daysSince,
      });
    }
  }

  // 1d) Backup overdue
  if (backupReminder.show) {
    alerts.push({
      type: 'backup_overdue',
      neverBackedUp: backupReminder.neverBackedUp,
      daysSinceBackup: backupReminder.daysSinceBackup,
    });
  }

  // 2) This week (Monday to Sunday)
  const weekly = calculateWeeklyProgress({
    students,
    sessions: activeSessions,
    today,
  });

  // 2b) Monthly assessment (current 28-day teaching month only, no carryover)
  const monthlyProgress = calculateMonthlyProgress({
    students,
    sessions: activeSessions,
    monthResults,
    today,
  });

  // 3) Money
  const money = calculateMoneySummary({
    families,
    students,
    sessions: activeSessions,
    payments: activePayments,
    today,
    precomputedLedgers: ledgerByFamilyId,
  });

  // 4) 8-week trend
  const trend = calculateWeeklyTrend({
    sessions: activeSessions,
    today,
  });

  // 5) 1 to 3 short insight lines
  const insights = buildDashboardInsights({
    activeStudentsCount: activeStudents.length,
    lateStudents,
    parentsOwing: money.parents.map((p) => ({
      familyId: p.familyId,
      parentLabel: p.parentLabel,
      balanceOwedSantim: p.balanceOwedSantim,
    })),
    inactiveStudents,
  });

  return {
    weekRange: weekly.weekRange,
    alerts,
    weeklyProgress: weekly.items,
    monthlyProgress,
    money,
    trend,
    insights,
  };
}
