import type { HomeworkStatus, Session } from '../db/types';
import { getLastSessionForStudent } from './money';
import { isDeleted } from './softDelete';

export interface LastTimeSummary {
  sessionId: string;
  date: string; // Gregorian YYYY-MM-DD
  subjectId: string;
  topic?: string;
  homework?: HomeworkStatus;
  nextPlan?: string;
}

/**
 * Picks the student's most recent non-deleted session for the "Last time" card.
 * Empty optional note fields are omitted.
 */
export function getLastTimeSummary(
  sessions: readonly Session[],
  studentId: string,
  excludeSessionId?: string,
): LastTimeSummary | null {
  if (!studentId) {
    return null;
  }

  const eligible = sessions.filter(
    (s) => !isDeleted(s) && s.id !== excludeSessionId,
  );
  const latest = getLastSessionForStudent(eligible, studentId);
  if (!latest) {
    return null;
  }

  const topic = latest.topic?.trim() || undefined;
  const nextPlan = latest.nextPlan?.trim() || undefined;

  return {
    sessionId: latest.id,
    date: latest.date,
    subjectId: latest.subjectId,
    ...(topic ? { topic } : {}),
    ...(latest.homework ? { homework: latest.homework } : {}),
    ...(nextPlan ? { nextPlan } : {}),
  };
}
