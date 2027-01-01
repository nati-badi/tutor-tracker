import { describe, expect, it } from 'vitest';
import type { Family, MonthResult, Payment, Session, Student } from '../db/types';
import type { BackupReminderState } from './backup';
import {
  buildDashboardData,
  buildDashboardInsights,
  calculateCollectedThisEthiopianMonth,
  calculateMoneySummary,
  calculateMonthlyProgress,
  calculateWeeklyProgress,
  calculateWeeklyTrend,
  getMondayOfWeek,
  getWeekRange,
} from './dashboard';
import { birrToSantim } from './money';

const DEMO_FAMILY: Family = {
  id: 'fam-1',
  name: 'Demo Family',
  parentName: 'Parent A',
  parentPhone: '0900000001',
  dueRule: 'all',
  active: true,
};

const STUDENT_A: Student = {
  id: 'stu-a',
  familyId: 'fam-1',
  name: 'Student A',
  monthStart: '2026-11-26',
  hoursPerWeek: 3,
  active: true,
};

const STUDENT_B: Student = {
  id: 'stu-b',
  familyId: 'fam-1',
  name: 'Student B',
  monthStart: '2026-11-28',
  hoursPerWeek: 3,
  active: true,
};

const NO_BACKUP_REMINDER: BackupReminderState = { show: false };

function makeSession(overrides: Partial<Session> & { id: string; studentId: string; date: string }): Session {
  return {
    subjectId: 'sub-math',
    hours: 1,
    pricePerHour: birrToSantim(475),
    createdAt: `${overrides.date}T10:00:00.000Z`,
    ...overrides,
  };
}

function makePayment(overrides: Partial<Payment> & { id: string; date: string; amount: number }): Payment {
  return {
    familyId: 'fam-1',
    createdAt: `${overrides.date}T12:00:00.000Z`,
    ...overrides,
  };
}

// The 13 worked-example sessions from docs/BRD.md (using Student A and Student B)
const WORKED_EXAMPLE_SESSIONS: Session[] = [
  makeSession({ id: 's1', studentId: 'stu-a', date: '2026-11-26', pricePerHour: birrToSantim(475) }),
  makeSession({ id: 's2', studentId: 'stu-a', date: '2026-11-28', pricePerHour: birrToSantim(475) }),
  makeSession({ id: 's3', studentId: 'stu-b', date: '2026-11-28', pricePerHour: birrToSantim(450) }),
  makeSession({ id: 's4', studentId: 'stu-a', date: '2026-11-29', pricePerHour: birrToSantim(475) }),
  makeSession({ id: 's5', studentId: 'stu-b', date: '2026-11-29', pricePerHour: birrToSantim(450) }),
  makeSession({ id: 's6', studentId: 'stu-b', date: '2026-12-05', pricePerHour: birrToSantim(450) }),
  makeSession({ id: 's7', studentId: 'stu-a', date: '2026-12-05', pricePerHour: birrToSantim(475) }),
  makeSession({ id: 's8', studentId: 'stu-a', date: '2026-12-07', pricePerHour: birrToSantim(475) }),
  makeSession({ id: 's9', studentId: 'stu-b', date: '2026-12-07', pricePerHour: birrToSantim(450) }),
  makeSession({ id: 's10', studentId: 'stu-a', date: '2026-12-11', pricePerHour: birrToSantim(475) }),
  makeSession({ id: 's11', studentId: 'stu-b', date: '2026-12-11', pricePerHour: birrToSantim(450) }),
  makeSession({ id: 's12', studentId: 'stu-a', date: '2026-12-13', pricePerHour: birrToSantim(475) }),
  makeSession({ id: 's13', studentId: 'stu-b', date: '2026-12-13', pricePerHour: birrToSantim(450) }),
];

describe('dashboard logic', () => {
  describe('weekly hours (Monday to Sunday)', () => {
    it('computes Monday-to-Sunday week bounds correctly', () => {
      // 2026-12-13 is Sunday -> week is Mon 2026-12-07 to Sun 2026-12-13
      expect(getMondayOfWeek('2026-12-13')).toBe('2026-12-07');
      expect(getWeekRange('2026-12-13')).toEqual({
        weekStart: '2026-12-07',
        weekEnd: '2026-12-13',
      });
      // 2026-12-14 is Monday -> week is Mon 2026-12-14 to Sun 2026-12-20
      expect(getWeekRange('2026-12-14')).toEqual({
        weekStart: '2026-12-14',
        weekEnd: '2026-12-20',
      });
    });

    it('sums weekly hours against hoursPerWeek for Student A and Student B and ignores out-of-week and deleted sessions', () => {
      const sessions: Session[] = [
        // Previous Sunday (outside week)
        makeSession({ id: 'prev', studentId: 'stu-a', date: '2026-12-06', hours: 2 }),
        // Monday (inside week)
        makeSession({ id: 'mon-a', studentId: 'stu-a', date: '2026-12-07', hours: 1.5 }),
        // Friday (inside week)
        makeSession({ id: 'fri-a', studentId: 'stu-a', date: '2026-12-11', hours: 1.5 }),
        // Sunday (inside week) for Student B
        makeSession({ id: 'sun-b', studentId: 'stu-b', date: '2026-12-13', hours: 1.5 }),
        // Soft-deleted session inside week (must be ignored)
        makeSession({
          id: 'del-b',
          studentId: 'stu-b',
          date: '2026-12-10',
          hours: 2,
          deletedAt: '2026-12-10T15:00:00.000Z',
        }),
        // Next Monday (outside week)
        makeSession({ id: 'next', studentId: 'stu-b', date: '2026-12-14', hours: 1 }),
      ];

      const result = calculateWeeklyProgress({
        students: [STUDENT_A, STUDENT_B],
        sessions,
        today: '2026-12-11', // Friday in 2026-12-07..2026-12-13
      });

      expect(result.weekRange).toEqual({
        weekStart: '2026-12-07',
        weekEnd: '2026-12-13',
      });

      const a = result.items.find((i) => i.studentId === 'stu-a')!;
      const b = result.items.find((i) => i.studentId === 'stu-b')!;

      expect(a.doneHours).toBe(3);
      expect(a.targetHours).toBe(3);
      expect(a.progressPct).toBe(100);
      expect(a.isComplete).toBe(true);

      expect(b.doneHours).toBe(1.5);
      expect(b.targetHours).toBe(3);
      expect(b.progressPct).toBe(50);
      expect(b.isComplete).toBe(false);
    });
  });

  describe('owed amount', () => {
    it('matches the BRD worked example before and after a 4,000 Birr payment', () => {
      const before = calculateMoneySummary({
        families: [DEMO_FAMILY],
        students: [STUDENT_A, STUDENT_B],
        sessions: WORKED_EXAMPLE_SESSIONS,
        payments: [],
        today: '2026-12-15',
      });

      expect(before.parents).toHaveLength(1);
      expect(before.parents[0].parentLabel).toBe('Parent A');
      expect(before.parents[0].balanceOwedSantim).toBe(birrToSantim(6025));
      expect(before.totalOwedSantim).toBe(birrToSantim(6025));

      const after = calculateMoneySummary({
        families: [DEMO_FAMILY],
        students: [STUDENT_A, STUDENT_B],
        sessions: WORKED_EXAMPLE_SESSIONS,
        payments: [
          makePayment({ id: 'p1', date: '2026-12-14', amount: birrToSantim(4000) }),
        ],
        today: '2026-12-15',
      });

      expect(after.parents[0].balanceOwedSantim).toBe(birrToSantim(2025));
      expect(after.totalOwedSantim).toBe(birrToSantim(2025));
    });
  });

  describe('collected this Ethiopian month', () => {
    it('sums only active payments in the current Ethiopian month', () => {
      // 2026-12-15 is 6 Tahsas 2019 (Ethiopian month 4).
      // 2026-12-10 is 1 Tahsas 2019 (first day of Tahsas 2019).
      // 2026-12-09 is 30 Hidar 2019 (last day of Hidar 2019 — previous month).
      const payments: Payment[] = [
        makePayment({ id: 'p-prev', date: '2026-12-09', amount: birrToSantim(1500) }),
        makePayment({ id: 'p-cur-1', date: '2026-12-10', amount: birrToSantim(2000) }),
        makePayment({ id: 'p-cur-2', date: '2026-12-15', amount: birrToSantim(750) }),
        makePayment({
          id: 'p-deleted',
          date: '2026-12-14',
          amount: birrToSantim(500),
          deletedAt: '2026-12-14T13:00:00.000Z',
        }),
      ];

      const collected = calculateCollectedThisEthiopianMonth({
        payments,
        today: '2026-12-15',
      });

      expect(collected.ethiopianMonth).toBe(4); // Tahsas
      expect(collected.ethiopianYear).toBe(2019);
      expect(collected.amountSantim).toBe(birrToSantim(2750));
    });
  });

  describe('8-week trend', () => {
    it('returns 8 chronological Monday-to-Sunday weeks ending with the current week', () => {
      // today = 2026-12-16 (Wednesday) -> current week is 2026-12-14..2026-12-20
      // 8th week back (index 0) starts 7 weeks earlier: 2026-10-26..2026-11-01
      const sessions: Session[] = [
        // Too old (9 weeks ago) — excluded
        makeSession({ id: 'old', studentId: 'stu-a', date: '2026-10-25', hours: 5 }),
        // Index 0: 2026-10-26..2026-11-01
        makeSession({ id: 'w0-a', studentId: 'stu-a', date: '2026-10-26', hours: 2 }),
        // Index 5: 2026-11-30..2026-12-06
        makeSession({ id: 'w5-a', studentId: 'stu-a', date: '2026-12-05', hours: 1 }),
        makeSession({ id: 'w5-b', studentId: 'stu-b', date: '2026-12-05', hours: 1.5 }),
        // Index 6: 2026-12-07..2026-12-13
        makeSession({ id: 'w6-a', studentId: 'stu-a', date: '2026-12-07', hours: 3 }),
        makeSession({ id: 'w6-b', studentId: 'stu-b', date: '2026-12-13', hours: 3 }),
        // Index 7 (current week): 2026-12-14..2026-12-20
        makeSession({ id: 'w7-a', studentId: 'stu-a', date: '2026-12-15', hours: 2 }),
        makeSession({
          id: 'w7-del',
          studentId: 'stu-b',
          date: '2026-12-16',
          hours: 4,
          deletedAt: '2026-12-16T12:00:00.000Z',
        }),
      ];

      const trend = calculateWeeklyTrend({
        sessions,
        today: '2026-12-16',
      });

      expect(trend.weeks).toHaveLength(8);
      expect(trend.weeks[0].weekStart).toBe('2026-10-26');
      expect(trend.weeks[0].hours).toBe(2);
      expect(trend.weeks[0].isCurrentWeek).toBe(false);

      expect(trend.weeks[5].hours).toBe(2.5);
      expect(trend.weeks[6].hours).toBe(6);

      expect(trend.weeks[7].weekStart).toBe('2026-12-14');
      expect(trend.weeks[7].weekEnd).toBe('2026-12-20');
      expect(trend.weeks[7].hours).toBe(2);
      expect(trend.weeks[7].isCurrentWeek).toBe(true);

      expect(trend.maxHours).toBe(6);
      expect(trend.totalHours).toBe(12.5);
    });
  });

  describe('alerts', () => {
    it('triggers no_lesson_logged only after 7 days (not on day 7, yes on day 8)', () => {
      const sessions: Session[] = [
        // Student A last lesson 7 days ago -> no alert
        makeSession({ id: 'a1', studentId: 'stu-a', date: '2026-12-08', hours: 12 }),
        // Student B last lesson 8 days ago -> alert
        makeSession({ id: 'b1', studentId: 'stu-b', date: '2026-12-07', hours: 12 }),
      ];

      const data = buildDashboardData({
        families: [DEMO_FAMILY],
        students: [STUDENT_A, STUDENT_B],
        sessions,
        payments: [
          makePayment({
            id: 'p1',
            date: '2026-12-10',
            amount: birrToSantim(20000),
          }),
        ],
        monthResults: [],
        backupReminder: NO_BACKUP_REMINDER,
        today: '2026-12-15',
      });

      const noLessonAlerts = data.alerts.filter(
        (a) => a.type === 'no_lesson_logged',
      );
      expect(noLessonAlerts).toHaveLength(1);
      expect(noLessonAlerts[0]).toMatchObject({
        type: 'no_lesson_logged',
        studentId: 'stu-b',
        studentName: 'Student B',
        days: 8,
      });
    });

    it('includes payment_due, student_late, and backup_overdue alerts when applicable', () => {
      // Both students reach 12 unpaid hours in their previous month or across sessions,
      // while Student A is late in the current month.
      const monthResults: MonthResult[] = [
        {
          id: 'stu-a:2026-11-26',
          studentId: 'stu-a',
          monthStart: '2026-11-26',
          monthEnd: '2026-12-23',
          expectedHours: 12,
          doneHours: 12,
          dismissed: true,
        },
        {
          id: 'stu-b:2026-11-28',
          studentId: 'stu-b',
          monthStart: '2026-11-28',
          monthEnd: '2026-12-25',
          expectedHours: 12,
          doneHours: 12,
          dismissed: true,
        },
      ];

      const sessions: Session[] = [
        makeSession({ id: 'a-prev', studentId: 'stu-a', date: '2026-12-10', hours: 12 }),
        makeSession({ id: 'b-prev', studentId: 'stu-b', date: '2026-12-10', hours: 12 }),
        // New month for Student A starts 2026-12-24: only 10 hours done -> 2 hours late
        makeSession({ id: 'a-cur', studentId: 'stu-a', date: '2026-12-26', hours: 10 }),
        // New month for Student B starts 2026-12-26: 12 hours done -> on track
        makeSession({ id: 'b-cur', studentId: 'stu-b', date: '2026-12-26', hours: 12 }),
      ];

      const data = buildDashboardData({
        families: [DEMO_FAMILY],
        students: [STUDENT_A, STUDENT_B],
        sessions,
        payments: [],
        monthResults,
        backupReminder: { show: true, neverBackedUp: false, daysSinceBackup: 9 },
        today: '2026-12-28',
      });

      expect(data.alerts.some((a) => a.type === 'payment_due')).toBe(true);
      expect(
        data.alerts.some(
          (a) =>
            a.type === 'student_late' &&
            a.studentId === 'stu-a' &&
            a.lateHours === 2,
        ),
      ).toBe(true);
      expect(
        data.alerts.some(
          (a) => a.type === 'student_late' && a.studentId === 'stu-b',
        ),
      ).toBe(false);
      expect(
        data.alerts.some(
          (a) => a.type === 'backup_overdue' && a.daysSinceBackup === 9,
        ),
      ).toBe(true);
    });
  });

  describe('insight rules', () => {
    it('generates student_behind_month insight when a student is behind plan this month', () => {
      const insights = buildDashboardInsights({
        activeStudentsCount: 2,
        lateStudents: [{ studentId: 'stu-a', studentName: 'Student A', lateHours: 2 }],
        parentsOwing: [],
        inactiveStudents: [],
      });

      expect(insights).toEqual([
        {
          type: 'student_behind_month',
          studentId: 'stu-a',
          studentName: 'Student A',
          behindHours: 2,
        },
      ]);
    });

    it('generates parent_owes insight when a parent has a balance owed', () => {
      const insights = buildDashboardInsights({
        activeStudentsCount: 2,
        lateStudents: [],
        parentsOwing: [
          {
            familyId: 'fam-1',
            parentLabel: 'Parent A',
            balanceOwedSantim: birrToSantim(2025),
          },
        ],
        inactiveStudents: [],
      });

      expect(insights).toEqual([
        {
          type: 'parent_owes',
          familyId: 'fam-1',
          parentLabel: 'Parent A',
          balanceOwedSantim: birrToSantim(2025),
        },
      ]);
    });

    it('generates no_lesson_recently insight when an active student has no lesson for over 7 days', () => {
      const insights = buildDashboardInsights({
        activeStudentsCount: 2,
        lateStudents: [],
        parentsOwing: [],
        inactiveStudents: [
          { studentId: 'stu-b', studentName: 'Student B', days: 10 },
        ],
      });

      expect(insights).toEqual([
        {
          type: 'no_lesson_recently',
          studentId: 'stu-b',
          studentName: 'Student B',
          days: 10,
        },
      ]);
    });

    it('generates all_on_track insight when nothing is behind, owed, or inactive', () => {
      const insights = buildDashboardInsights({
        activeStudentsCount: 2,
        lateStudents: [],
        parentsOwing: [
          { familyId: 'fam-1', parentLabel: 'Parent A', balanceOwedSantim: 0 },
        ],
        inactiveStudents: [],
      });

      expect(insights).toEqual([{ type: 'all_on_track' }]);
    });

    it('caps insights at 3 lines and balances across categories', () => {
      const insights = buildDashboardInsights({
        activeStudentsCount: 2,
        lateStudents: [
          { studentId: 'stu-a', studentName: 'Student A', lateHours: 4 },
          { studentId: 'stu-b', studentName: 'Student B', lateHours: 2 },
        ],
        parentsOwing: [
          {
            familyId: 'fam-1',
            parentLabel: 'Parent A',
            balanceOwedSantim: birrToSantim(2025),
          },
        ],
        inactiveStudents: [
          { studentId: 'stu-b', studentName: 'Student B', days: 9 },
        ],
      });

      expect(insights).toHaveLength(3);
      expect(insights.map((i) => i.type)).toEqual([
        'student_behind_month',
        'parent_owes',
        'no_lesson_recently',
      ]);
    });
  });

  describe('calculateMonthlyProgress', () => {
    it('evaluates only the current teaching month without carrying over unfinished hours from last month', () => {
      // Month 1: 2026-01-01 to 2026-01-28 (expected 12 hrs, only 6 hrs done -> 6 hrs unfinished)
      // Month 2: 2026-01-29 to 2026-02-25 (expected 12 hrs, 4 hrs done so far)
      const student: Student = {
        ...STUDENT_A,
        monthStart: '2026-01-01',
        hoursPerWeek: 3,
      };
      const sessions: Session[] = [
        {
          id: 's-prev-1',
          studentId: student.id,
          subjectId: 'sub-1',
          date: '2026-01-10',
          hours: 6,
          pricePerHour: birrToSantim(450),
          createdAt: '2026-01-10T10:00:00.000Z',
        },
        {
          id: 's-curr-1',
          studentId: student.id,
          subjectId: 'sub-1',
          date: '2026-02-02',
          hours: 4,
          pricePerHour: birrToSantim(450),
          createdAt: '2026-02-02T10:00:00.000Z',
        },
      ];

      const result = calculateMonthlyProgress({
        students: [student],
        sessions,
        monthResults: [],
        today: '2026-02-05',
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        studentId: student.id,
        monthStart: '2026-01-29',
        monthEnd: '2026-02-25',
        doneHours: 4,
        expectedHours: 12,
        status: 'late',
        lateHours: 8,
        earlyHours: 0,
      });
    });
  });

  describe('paycheck progress in calculateMoneySummary', () => {
    it('tracks unpaid hours across months toward paycheck target', () => {
      const student: Student = {
        ...STUDENT_A,
        monthStart: '2026-01-01',
        hoursPerWeek: 3, // 12 hrs/cycle
      };
      const sessions: Session[] = [
        {
          id: 's-1',
          studentId: student.id,
          subjectId: 'sub-1',
          date: '2026-01-10',
          hours: 6,
          pricePerHour: birrToSantim(450),
          createdAt: '2026-01-10T10:00:00.000Z',
        },
        {
          id: 's-2',
          studentId: student.id,
          subjectId: 'sub-1',
          date: '2026-02-02',
          hours: 4,
          pricePerHour: birrToSantim(450),
          createdAt: '2026-02-02T10:00:00.000Z',
        },
      ];

      const summary = calculateMoneySummary({
        families: [DEMO_FAMILY],
        students: [student],
        sessions,
        payments: [],
        today: '2026-02-05',
      });

      expect(summary.parents).toHaveLength(1);
      expect(summary.parents[0].students).toEqual([
        {
          studentId: student.id,
          studentName: student.name,
          unpaidHours: 10,
          expectedHours: 12,
          hoursLeft: 2,
          hasFinishedCycle: false,
        },
      ]);
    });
  });
});
