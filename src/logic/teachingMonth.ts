import { addDays, gregorianToUnixDays } from './dates';

export const DEFAULT_HOURS_PER_WEEK = 3;
export const TEACHING_MONTH_WEEKS = 4;
export const TEACHING_MONTH_DAYS = TEACHING_MONTH_WEEKS * 7; // 28 days

export type TeachingMonthStatus = 'late' | 'on_track' | 'early';

export interface TeachingMonthStudent {
  id: string;
  monthStart: string; // YYYY-MM-DD
  hoursPerWeek: number; // default 3, steps of 0.5
}

export interface TeachingMonthSession {
  studentId: string;
  date: string; // YYYY-MM-DD
  hours: number;
  deletedAt?: string;
}

export interface TeachingMonthPeriod {
  monthStart: string; // YYYY-MM-DD (inclusive)
  monthEnd: string; // YYYY-MM-DD (inclusive)
}

export interface TeachingMonthEvaluation extends TeachingMonthPeriod {
  expectedHours: number;
  doneHours: number;
  diffHours: number; // doneHours - expectedHours
  status: TeachingMonthStatus;
  lateHours: number; // > 0 when status === 'late'
  earlyHours: number; // > 0 when status === 'early'
}

export interface CurrentTeachingMonthSummary extends TeachingMonthEvaluation {
  daysLeft: number;
}

export interface NewMonthResultRecord extends TeachingMonthPeriod {
  studentId: string;
  expectedHours: number;
  doneHours: number;
  dismissed: boolean;
}

export function roundToHalfHour(value: number): number {
  return Math.round(value * 2) / 2;
}

export function normalizeHoursPerWeek(
  value: unknown,
  fallback: number = DEFAULT_HOURS_PER_WEEK,
): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.max(0.5, roundToHalfHour(value));
  }
  return fallback;
}

export function getExpectedHoursForMonth(hoursPerWeek: number): number {
  return hoursPerWeek * TEACHING_MONTH_WEEKS;
}

export function getTeachingMonthEnd(
  monthStart: string,
  monthDays: number = TEACHING_MONTH_DAYS,
): string {
  if (monthDays < 1) {
    throw new RangeError(`monthDays must be at least 1, got ${monthDays}`);
  }
  return addDays(monthStart, monthDays - 1);
}

export function getTeachingMonthPeriod(
  firstMonthStart: string,
  periodIndex: number,
  monthDays: number = TEACHING_MONTH_DAYS,
): TeachingMonthPeriod {
  if (monthDays < 1) {
    throw new RangeError(`monthDays must be at least 1, got ${monthDays}`);
  }
  if (periodIndex < 0) {
    throw new RangeError(`periodIndex must be >= 0, got ${periodIndex}`);
  }
  const monthStart = addDays(firstMonthStart, periodIndex * monthDays);
  const monthEnd = getTeachingMonthEnd(monthStart, monthDays);
  return { monthStart, monthEnd };
}

export function getUnfinishedMonthAnchorStart(
  firstMonthStart: string,
  savedMonthResults?: readonly TeachingMonthPeriod[],
): string {
  if (!savedMonthResults || savedMonthResults.length === 0) {
    return firstMonthStart;
  }

  let latestEnd = savedMonthResults[0].monthEnd;
  for (let i = 1; i < savedMonthResults.length; i += 1) {
    if (savedMonthResults[i].monthEnd > latestEnd) {
      latestEnd = savedMonthResults[i].monthEnd;
    }
  }

  const dayAfterLatest = addDays(latestEnd, 1);
  return dayAfterLatest > firstMonthStart ? dayAfterLatest : firstMonthStart;
}

export function sumHoursInPeriod(
  sessions: readonly TeachingMonthSession[],
  studentId: string,
  monthStart: string,
  monthEnd: string,
): number {
  return sessions
    .filter(
      (s) =>
        !s.deletedAt &&
        s.studentId === studentId &&
        s.date >= monthStart &&
        s.date <= monthEnd,
    )
    .reduce((sum, s) => sum + s.hours, 0);
}

export function evaluateTeachingMonth(params: {
  monthStart: string;
  monthEnd: string;
  expectedHours: number;
  doneHours: number;
}): TeachingMonthEvaluation {
  const { monthStart, monthEnd, expectedHours, doneHours } = params;
  const diffHours = doneHours - expectedHours;

  let status: TeachingMonthStatus;
  if (diffHours < 0) {
    status = 'late';
  } else if (diffHours > 0) {
    status = 'early';
  } else {
    status = 'on_track';
  }

  return {
    monthStart,
    monthEnd,
    expectedHours,
    doneHours,
    diffHours,
    status,
    lateHours: diffHours < 0 ? Math.abs(diffHours) : 0,
    earlyHours: diffHours > 0 ? diffHours : 0,
  };
}

export function getFinishedTeachingMonths(
  firstMonthStart: string,
  today: string,
  monthDays: number = TEACHING_MONTH_DAYS,
): TeachingMonthPeriod[] {
  if (monthDays < 1) {
    throw new RangeError(`monthDays must be at least 1, got ${monthDays}`);
  }

  const finished: TeachingMonthPeriod[] = [];
  let periodIndex = 0;

  while (true) {
    const period = getTeachingMonthPeriod(firstMonthStart, periodIndex, monthDays);
    if (period.monthEnd < today) {
      finished.push(period);
      periodIndex += 1;
    } else {
      break;
    }
  }

  return finished;
}

export function getCurrentTeachingMonth(
  student: TeachingMonthStudent,
  sessions: readonly TeachingMonthSession[],
  today: string,
  savedMonthResults?: readonly TeachingMonthPeriod[],
): CurrentTeachingMonthSummary {
  const anchorStart = getUnfinishedMonthAnchorStart(
    student.monthStart,
    savedMonthResults,
  );
  const anchorStartDays = gregorianToUnixDays(anchorStart);
  const todayDays = gregorianToUnixDays(today);

  let periodIndex = 0;
  if (todayDays >= anchorStartDays) {
    periodIndex = Math.floor((todayDays - anchorStartDays) / TEACHING_MONTH_DAYS);
  }

  const period = getTeachingMonthPeriod(
    anchorStart,
    periodIndex,
    TEACHING_MONTH_DAYS,
  );
  const doneHours = sumHoursInPeriod(
    sessions,
    student.id,
    period.monthStart,
    period.monthEnd,
  );

  const evaluation = evaluateTeachingMonth({
    monthStart: period.monthStart,
    monthEnd: period.monthEnd,
    expectedHours: getExpectedHoursForMonth(student.hoursPerWeek),
    doneHours,
  });

  const endDays = gregorianToUnixDays(period.monthEnd);
  const daysLeft =
    todayDays < anchorStartDays
      ? TEACHING_MONTH_DAYS
      : Math.max(0, endDays - todayDays + 1);

  return {
    ...evaluation,
    daysLeft,
  };
}

export function getMissingMonthResults(params: {
  student: TeachingMonthStudent;
  sessions: readonly TeachingMonthSession[];
  existingMonthStarts?: ReadonlySet<string>;
  savedMonthResults?: readonly TeachingMonthPeriod[];
  today: string;
}): NewMonthResultRecord[] {
  const { student, sessions, existingMonthStarts, savedMonthResults, today } = params;
  const anchorStart = getUnfinishedMonthAnchorStart(
    student.monthStart,
    savedMonthResults,
  );
  const existingStarts = new Set<string>(existingMonthStarts ?? []);
  if (savedMonthResults) {
    for (const r of savedMonthResults) {
      existingStarts.add(r.monthStart);
    }
  }

  const finished = getFinishedTeachingMonths(
    anchorStart,
    today,
    TEACHING_MONTH_DAYS,
  );
  const expectedHours = getExpectedHoursForMonth(student.hoursPerWeek);

  return finished
    .filter((period) => !existingStarts.has(period.monthStart))
    .map((period) => ({
      studentId: student.id,
      monthStart: period.monthStart,
      monthEnd: period.monthEnd,
      expectedHours,
      doneHours: sumHoursInPeriod(
        sessions,
        student.id,
        period.monthStart,
        period.monthEnd,
      ),
      dismissed: false,
    }));
}
