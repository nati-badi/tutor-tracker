import { describe, expect, it } from 'vitest';
import type { Session } from '../db/types';
import { getLastTimeSummary } from './lastTime';

describe('getLastTimeSummary', () => {
  const sessions: Session[] = [
    {
      id: 'ses-1',
      studentId: 'stu-a',
      date: '2026-12-01',
      subjectId: 'sub-math',
      hours: 1,
      pricePerHour: 47500,
      topic: 'Fractions',
      homework: 'done',
      nextPlan: 'Decimals',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'ses-2',
      studentId: 'stu-a',
      date: '2026-12-10',
      subjectId: 'sub-chem',
      hours: 1,
      pricePerHour: 47500,
      topic: '  Acids and bases  ',
      homework: 'partly',
      nextPlan: '   ', // empty after trim -> omitted
      createdAt: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 'ses-3-deleted',
      studentId: 'stu-a',
      date: '2026-12-15',
      subjectId: 'sub-phys',
      hours: 1,
      pricePerHour: 47500,
      topic: 'Deleted lesson',
      createdAt: '2026-12-15T10:00:00.000Z',
      deletedAt: '2026-12-16T09:00:00.000Z',
    },
  ];

  it('picks the newest non-deleted session for Student A and omits empty fields', () => {
    const result = getLastTimeSummary(sessions, 'stu-a');
    expect(result).toEqual({
      sessionId: 'ses-2',
      date: '2026-12-10',
      subjectId: 'sub-chem',
      topic: 'Acids and bases',
      homework: 'partly',
    });
    expect(result).not.toHaveProperty('nextPlan');
  });

  it('returns null when Student B has no earlier non-deleted session', () => {
    expect(getLastTimeSummary(sessions, 'stu-b')).toBeNull();
  });

  it('excludes the session being edited when excludeSessionId is passed', () => {
    const result = getLastTimeSummary(sessions, 'stu-a', 'ses-2');
    expect(result).toEqual({
      sessionId: 'ses-1',
      date: '2026-12-01',
      subjectId: 'sub-math',
      topic: 'Fractions',
      homework: 'done',
      nextPlan: 'Decimals',
    });
  });
});
