import { describe, expect, it } from 'vitest';
import type { Payment, Session } from '../db/types';
import { calculateFamilyLedger } from './money';
import { buildParentMessage } from './parentMessage';
import {
  getRecentlyDeletedEntries,
  partitionExpiredDeleted,
  restoreDeletedRecord,
  softDeleteRecord,
} from './softDelete';
import { getCurrentTeachingMonth } from './teachingMonth';

describe('softDelete', () => {
  const family = {
    id: 'fam-1',
    name: 'Demo Family',
    dueRule: 'all' as const,
  };

  const students = [
    {
      id: 'stu-a',
      familyId: 'fam-1',
      name: 'Student A',
      monthStart: '2026-11-26',
      cycleHours: 12,
      monthDays: 30,
      expectedHours: 12,
      active: true,
    },
    {
      id: 'stu-b',
      familyId: 'fam-1',
      name: 'Student B',
      monthStart: '2026-11-26',
      cycleHours: 12,
      monthDays: 30,
      expectedHours: 12,
      active: true,
    },
  ];

  const baseSessions: Session[] = [
    {
      id: 'ses-1',
      studentId: 'stu-a',
      date: '2026-11-28',
      subjectId: 'sub-math',
      hours: 2,
      pricePerHour: 47500, // 950 Birr
      createdAt: '2026-11-28T10:00:00.000Z',
    },
    {
      id: 'ses-2',
      studentId: 'stu-b',
      date: '2026-11-29',
      subjectId: 'sub-chem',
      hours: 2,
      pricePerHour: 45000, // 900 Birr
      createdAt: '2026-11-29T10:00:00.000Z',
    },
  ];

  const basePayments: Payment[] = [
    {
      id: 'pay-1',
      familyId: 'fam-1',
      date: '2026-12-01',
      amount: 100000, // 1,000 Birr -> pays ses-1 (950) + 50 of ses-2
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ];

  it('changes balance, FIFO result, teaching month, and parent message on soft delete, and restores them back', () => {
    const beforeLedger = calculateFamilyLedger({
      family,
      students,
      sessions: baseSessions,
      payments: basePayments,
    });
    expect(beforeLedger.balanceOwed).toBe(85000); // 1850 - 1000 = 850 Birr
    expect(beforeLedger.sessions.map((s) => s.status)).toEqual([
      'paid',
      'partly_paid',
    ]);

    // Soft-delete the first session (Student A, 950 Birr)
    const afterSessionDelete = [
      softDeleteRecord(baseSessions[0], '2026-12-10T12:00:00.000Z'),
      baseSessions[1],
    ];
    const ledgerAfterSessionDelete = calculateFamilyLedger({
      family,
      students,
      sessions: afterSessionDelete,
      payments: basePayments,
    });
    // Now 1,000 Birr payment covers ses-2 (900 Birr) in full with 100 Birr credit
    expect(ledgerAfterSessionDelete.balanceOwed).toBe(0);
    expect(ledgerAfterSessionDelete.credit).toBe(10000);
    expect(ledgerAfterSessionDelete.sessions).toHaveLength(1);
    expect(ledgerAfterSessionDelete.sessions[0].status).toBe('paid');

    // Teaching month for Student A ignores soft-deleted session
    const monthDeleted = getCurrentTeachingMonth(
      students[0],
      afterSessionDelete,
      '2026-12-15',
    );
    expect(monthDeleted.doneHours).toBe(0);

    // Parent message ignores soft-deleted session (shows no balance owed + credit)
    const msgAfterDelete = buildParentMessage({
      family,
      students,
      sessions: afterSessionDelete,
      payments: basePayments,
      today: '2026-12-15',
    });
    expect(msgAfterDelete).toContain('ምንም ቀሪ ሂሳብ የለም');
    expect(msgAfterDelete).toContain('100 ብር');

    // Soft-delete the payment as well
    const afterPaymentDelete = [
      softDeleteRecord(basePayments[0], '2026-12-11T12:00:00.000Z'),
    ];
    const ledgerAfterPaymentDelete = calculateFamilyLedger({
      family,
      students,
      sessions: baseSessions,
      payments: afterPaymentDelete,
    });
    expect(ledgerAfterPaymentDelete.balanceOwed).toBe(185000);
    expect(ledgerAfterPaymentDelete.sessions.map((s) => s.status)).toEqual([
      'unpaid',
      'unpaid',
    ]);

    // Restoring puts both session and payment back exactly as they were
    const restoredSessions = [
      restoreDeletedRecord(afterSessionDelete[0]),
      afterSessionDelete[1],
    ];
    const restoredPayments = [restoreDeletedRecord(afterPaymentDelete[0])];

    expect(restoredSessions[0]).toEqual(baseSessions[0]);
    expect(restoredPayments[0]).toEqual(basePayments[0]);

    const restoredLedger = calculateFamilyLedger({
      family,
      students,
      sessions: restoredSessions,
      payments: restoredPayments,
    });
    expect(restoredLedger.balanceOwed).toBe(beforeLedger.balanceOwed);
    expect(restoredLedger.credit).toBe(beforeLedger.credit);
    expect(restoredLedger.sessions.map((s) => s.status)).toEqual([
      'paid',
      'partly_paid',
    ]);

    const monthRestored = getCurrentTeachingMonth(
      students[0],
      restoredSessions,
      '2026-12-15',
    );
    expect(monthRestored.doneHours).toBe(2);
  });

  it('removes deleted records older than 30 days on start and keeps newer deleted and active records', () => {
    const nowMs = Date.parse('2026-12-18T12:00:00.000Z');
    const sessions: Session[] = [
      baseSessions[0], // active
      softDeleteRecord(baseSessions[1], '2026-11-17T11:59:59.000Z'), // > 30 days ago (31 days)
      {
        ...baseSessions[0],
        id: 'ses-recent-deleted',
        deletedAt: '2026-11-19T12:00:00.000Z', // 29 days ago -> keep
      },
    ];

    const result = partitionExpiredDeleted(sessions, nowMs);
    expect(result.expiredIds).toEqual(['ses-2']);
    expect(result.kept.map((s) => s.id)).toEqual([
      'ses-1',
      'ses-recent-deleted',
    ]);
  });

  it('lists recently deleted sessions and payments newest first', () => {
    const deletedSession = softDeleteRecord(
      baseSessions[0],
      '2026-12-10T09:00:00.000Z',
    );
    const deletedPayment = softDeleteRecord(
      basePayments[0],
      '2026-12-12T15:00:00.000Z',
    );

    const entries = getRecentlyDeletedEntries(
      [deletedSession, baseSessions[1]],
      [deletedPayment],
    );

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ kind: 'payment', id: 'pay-1' });
    expect(entries[1]).toMatchObject({ kind: 'session', id: 'ses-1' });
  });
});
