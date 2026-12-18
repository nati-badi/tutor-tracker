import { addDays, gregorianToUnixDays } from './dates';

export type TeachingMonthStatus = 'late' | 'on_track' | 'early';

export interface TeachingMonthStudent {
  id: string;
  monthStart: string; // YYYY-MM-DD
  monthDays: number; // default 30
  expectedHours: number; // default 12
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

export function getTeachingMonthEnd(monthStart: string, monthDays: number): string {
  if (monthDays < 1) {
    throw new RangeError(`monthDays must be at least 1, got ${monthDays}`);
  }
  return addDays(monthStart, monthDays - 1);
}

export function getTeachingMonthPeriod(
  firstMonthStart: string,
  monthDays: number,
  periodIndex: number,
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
  monthDays: number,
  today: string,
): TeachingMonthPeriod[] {
  if (monthDays < 1) {
    throw new RangeError(`monthDays must be at least 1, got ${monthDays}`);
  }

  const finished: TeachingMonthPeriod[] = [];
  let periodIndex = 0;

  while (true) {
    const period = getTeachingMonthPeriod(firstMonthStart, monthDays, periodIndex);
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
): CurrentTeachingMonthSummary {
  const firstStartDays = gregorianToUnixDays(student.monthStart);
  const todayDays = gregorianToUnixDays(today);

  let periodIndex = 0;
  if (todayDays >= firstStartDays) {
    periodIndex = Math.floor((todayDays - firstStartDays) / student.monthDays);
  }

  const period = getTeachingMonthPeriod(
    student.monthStart,
    student.monthDays,
    periodIndex,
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
    expectedHours: student.expectedHours,
    doneHours,
  });

  const endDays = gregorianToUnixDays(period.monthEnd);
  const daysLeft =
    todayDays < firstStartDays
      ? student.monthDays
      : Math.max(0, endDays - todayDays + 1);

  return {
    ...evaluation,
    daysLeft,
  };
}

export function getMissingMonthResults(params: {
  student: TeachingMonthStudent;
  sessions: readonly TeachingMonthSession[];
  existingMonthStarts: ReadonlySet<string>;
  today: string;
}): NewMonthResultRecord[] {
  const { student, sessions, existingMonthStarts, today } = params;
  const finished = getFinishedTeachingMonths(
    student.monthStart,
    student.monthDays,
    today,
  );

  return finished
    .filter((period) => !existingMonthStarts.has(period.monthStart))
    .map((period) => ({
      studentId: student.id,
      monthStart: period.monthStart,
      monthEnd: period.monthEnd,
      expectedHours: student.expectedHours,
      doneHours: sumHoursInPeriod(
        sessions,
        student.id,
        period.monthStart,
        period.monthEnd,
      ),
      dismissed: false,
    }));
}
