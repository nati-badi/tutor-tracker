import type { MonthResult, Session, Student } from '../db/types';
import { computeSessionEarned } from './money';
import { filterActiveRecords } from './softDelete';
import {
  getCurrentTeachingMonth,
  type TeachingMonthStatus,
} from './teachingMonth';

export interface StudentCurrentMonthSummary {
  studentId: string;
  studentName: string;
  monthStart: string;
  monthEnd: string;
  doneHours: number;
  expectedHours: number;
  earnedSantim: number;
  status: TeachingMonthStatus;
  lateHours: number;
  earlyHours: number;
}

/**
 * Builds the compact current-teaching-month summary line for each active student
 * using the existing teaching month and money logic.
 */
export function getCurrentMonthSummaries(params: {
  students: readonly Student[];
  sessions: readonly Session[];
  today: string; // Gregorian YYYY-MM-DD
  monthResults?: readonly MonthResult[];
}): StudentCurrentMonthSummary[] {
  const { students, sessions, today, monthResults } = params;
  const activeSessions = filterActiveRecords(sessions);

  return students
    .filter((student) => student.active)
    .map((student) => {
      const studentMonthResults = monthResults?.filter(
        (r) => r.studentId === student.id,
      );
      const month = getCurrentTeachingMonth(
        student,
        activeSessions,
        today,
        studentMonthResults,
      );
      const earnedSantim = activeSessions
        .filter(
          (s) =>
            s.studentId === student.id &&
            s.date >= month.monthStart &&
            s.date <= month.monthEnd,
        )
        .reduce(
          (sum, s) => sum + computeSessionEarned(s.hours, s.pricePerHour),
          0,
        );

      return {
        studentId: student.id,
        studentName: student.name,
        monthStart: month.monthStart,
        monthEnd: month.monthEnd,
        doneHours: month.doneHours,
        expectedHours: month.expectedHours,
        earnedSantim,
        status: month.status,
        lateHours: month.lateHours,
        earlyHours: month.earlyHours,
      };
    });
}
