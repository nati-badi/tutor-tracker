import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOURS_PER_WEEK,
  TEACHING_MONTH_DAYS,
  TEACHING_MONTH_WEEKS,
  evaluateTeachingMonth,
  getCurrentTeachingMonth,
  getExpectedHoursForMonth,
  getFinishedTeachingMonths,
  getMissingMonthResults,
  getTeachingMonthEnd,
  getTeachingMonthPeriod,
  normalizeHoursPerWeek,
  type TeachingMonthSession,
  type TeachingMonthStudent,
} from './teachingMonth';

const STUDENT_A: TeachingMonthStudent = {
  id: 'student-a',
  monthStart: '2026-11-26',
  hoursPerWeek: 3, // 3 * 4 = 12 expected hours per 28-day month
};

describe('derived hours and 4-week (28-day) month values', () => {
  it('derives expectedHours as hoursPerWeek * 4 and month length as 28 days', () => {
    expect(DEFAULT_HOURS_PER_WEEK).toBe(3);
    expect(TEACHING_MONTH_WEEKS).toBe(4);
    expect(TEACHING_MONTH_DAYS).toBe(28);

    expect(getExpectedHoursForMonth(3)).toBe(12);
    expect(getExpectedHoursForMonth(2.5)).toBe(10);
    expect(getExpectedHoursForMonth(1.5)).toBe(6);
    expect(getExpectedHoursForMonth(4)).toBe(16);
    expect(getExpectedHoursForMonth(0.5)).toBe(2);
  });

  it('normalizes hoursPerWeek to steps of 0.5 with default 3 when empty', () => {
    expect(normalizeHoursPerWeek(3)).toBe(3);
    expect(normalizeHoursPerWeek(2.5)).toBe(2.5);
    expect(normalizeHoursPerWeek(2.75)).toBe(3);
    expect(normalizeHoursPerWeek(2.24)).toBe(2);
    expect(normalizeHoursPerWeek(0.1)).toBe(0.5);
    expect(normalizeHoursPerWeek(undefined)).toBe(3);
    expect(normalizeHoursPerWeek(0)).toBe(3);
    expect(normalizeHoursPerWeek(NaN)).toBe(3);
  });
});

describe('teachingMonth evaluation (late, on track, early)', () => {
  it('marks 10 hours as 2 hours late when expectedHours is 12', () => {
    const result = evaluateTeachingMonth({
      monthStart: '2026-11-26',
      monthEnd: '2026-12-23',
      expectedHours: getExpectedHoursForMonth(3),
      doneHours: 10,
    });

    expect(result.status).toBe('late');
    expect(result.lateHours).toBe(2);
    expect(result.earlyHours).toBe(0);
    expect(result.diffHours).toBe(-2);
  });

  it('marks 12 hours as on track when expectedHours is 12', () => {
    const result = evaluateTeachingMonth({
      monthStart: '2026-11-26',
      monthEnd: '2026-12-23',
      expectedHours: getExpectedHoursForMonth(3),
      doneHours: 12,
    });

    expect(result.status).toBe('on_track');
    expect(result.lateHours).toBe(0);
    expect(result.earlyHours).toBe(0);
    expect(result.diffHours).toBe(0);
  });

  it('marks 14 hours as 2 hours early when expectedHours is 12', () => {
    const result = evaluateTeachingMonth({
      monthStart: '2026-11-26',
      monthEnd: '2026-12-23',
      expectedHours: getExpectedHoursForMonth(3),
      doneHours: 14,
    });

    expect(result.status).toBe('early');
    expect(result.earlyHours).toBe(2);
    expect(result.lateHours).toBe(0);
    expect(result.diffHours).toBe(2);
  });
});

describe('28-day teaching month rollover and late/early after 28 days', () => {
  it('runs from 2026-11-26 to 2026-12-23 inclusive and rolls over on 2026-12-24', () => {
    expect(getTeachingMonthEnd('2026-11-26')).toBe('2026-12-23');

    const month0 = getTeachingMonthPeriod('2026-11-26', 0);
    expect(month0).toEqual({ monthStart: '2026-11-26', monthEnd: '2026-12-23' });

    const month1 = getTeachingMonthPeriod('2026-11-26', 1);
    expect(month1).toEqual({ monthStart: '2026-12-24', monthEnd: '2027-01-20' });
  });

  it('counts only sessions inside the active 28-day window and computes days left', () => {
    const sessions: TeachingMonthSession[] = [
      { studentId: 'student-a', date: '2026-11-25', hours: 2 }, // before first monthStart -> ignored
      { studentId: 'student-a', date: '2026-11-26', hours: 3 }, // day 1 of month 0
      { studentId: 'student-a', date: '2026-12-10', hours: 5 }, // inside month 0
      { studentId: 'student-a', date: '2026-12-24', hours: 1 }, // day 1 of month 1
      { studentId: 'student-b', date: '2026-12-10', hours: 4 }, // different student -> ignored
    ];

    const duringMonth0 = getCurrentTeachingMonth(STUDENT_A, sessions, '2026-12-17');
    expect(duringMonth0.monthStart).toBe('2026-11-26');
    expect(duringMonth0.monthEnd).toBe('2026-12-23');
    expect(duringMonth0.expectedHours).toBe(12);
    expect(duringMonth0.doneHours).toBe(8);
    expect(duringMonth0.daysLeft).toBe(7);

    const onDay28 = getCurrentTeachingMonth(STUDENT_A, sessions, '2026-12-23');
    expect(onDay28.monthStart).toBe('2026-11-26');
    expect(onDay28.daysLeft).toBe(1);

    const onDay1OfNextMonth = getCurrentTeachingMonth(STUDENT_A, sessions, '2026-12-24');
    expect(onDay1OfNextMonth.monthStart).toBe('2026-12-24');
    expect(onDay1OfNextMonth.monthEnd).toBe('2027-01-20');
    expect(onDay1OfNextMonth.doneHours).toBe(1);
    expect(onDay1OfNextMonth.daysLeft).toBe(28);
  });

  it('computes late and early after 28 days using hoursPerWeek * 4', () => {
    const customStudent: TeachingMonthStudent = {
      id: 'student-custom',
      monthStart: '2026-11-26',
      hoursPerWeek: 2.5, // expectedHours = 10
    };

    const sessions: TeachingMonthSession[] = [
      { studentId: 'student-custom', date: '2026-11-28', hours: 8 }, // month 0: 8 vs 10 -> 2 hrs late
      { studentId: 'student-custom', date: '2027-01-05', hours: 12.5 }, // month 1: 12.5 vs 10 -> 2.5 hrs early
    ];

    const missing = getMissingMonthResults({
      student: customStudent,
      sessions,
      existingMonthStarts: new Set(),
      today: '2027-01-21',
    });

    expect(missing).toEqual([
      {
        studentId: 'student-custom',
        monthStart: '2026-11-26',
        monthEnd: '2026-12-23',
        expectedHours: 10,
        doneHours: 8,
        dismissed: false,
      },
      {
        studentId: 'student-custom',
        monthStart: '2026-12-24',
        monthEnd: '2027-01-20',
        expectedHours: 10,
        doneHours: 12.5,
        dismissed: false,
      },
    ]);

    const evalMonth0 = evaluateTeachingMonth(missing[0]);
    expect(evalMonth0.status).toBe('late');
    expect(evalMonth0.lateHours).toBe(2);

    const evalMonth1 = evaluateTeachingMonth(missing[1]);
    expect(evalMonth1.status).toBe('early');
    expect(evalMonth1.earlyHours).toBe(2.5);
  });

  it('keeps old 30-day saved MonthResults unchanged and starts unfinished months at 28 days right after them', () => {
    const savedOldMonth = {
      monthStart: '2026-11-26',
      monthEnd: '2026-12-25', // old 30-day month
    };

    const sessions: TeachingMonthSession[] = [
      { studentId: 'student-a', date: '2026-11-28', hours: 10 },
      { studentId: 'student-a', date: '2027-01-05', hours: 14 },
    ];

    // Current month on 2027-01-10 starts the day after the saved 30-day month (2026-12-26) and runs 28 days to 2027-01-22
    const current = getCurrentTeachingMonth(
      STUDENT_A,
      sessions,
      '2027-01-10',
      [savedOldMonth],
    );
    expect(current.monthStart).toBe('2026-12-26');
    expect(current.monthEnd).toBe('2027-01-22');
    expect(current.expectedHours).toBe(12);
    expect(current.doneHours).toBe(14);
    expect(current.daysLeft).toBe(13);

    // Once 2027-01-23 arrives, only the new 28-day month is created; the old 30-day month is never duplicated or overwritten
    const missing = getMissingMonthResults({
      student: STUDENT_A,
      sessions,
      savedMonthResults: [savedOldMonth],
      today: '2027-01-23',
    });

    expect(missing).toEqual([
      {
        studentId: 'student-a',
        monthStart: '2026-12-26',
        monthEnd: '2027-01-22',
        expectedHours: 12,
        doneHours: 14,
        dismissed: false,
      },
    ]);
  });

  it('finds all finished 28-day months', () => {
    const finished = getFinishedTeachingMonths('2026-11-26', '2027-01-21');
    expect(finished).toEqual([
      { monthStart: '2026-11-26', monthEnd: '2026-12-23' },
      { monthStart: '2026-12-24', monthEnd: '2027-01-20' },
    ]);
  });
});
