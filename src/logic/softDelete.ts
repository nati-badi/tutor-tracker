import type { Payment, Session } from '../db/types';

export const DELETED_RETENTION_DAYS = 30;
const MS_PER_DAY = 86_400_000;

export interface SoftDeletable {
  id: string;
  deletedAt?: string;
}

export type RecentlyDeletedEntry =
  | { kind: 'session'; id: string; deletedAt: string; session: Session }
  | { kind: 'payment'; id: string; deletedAt: string; payment: Payment };

export function isDeleted(record: { deletedAt?: string }): boolean {
  return typeof record.deletedAt === 'string' && record.deletedAt.length > 0;
}

export function filterActiveRecords<T extends { deletedAt?: string }>(
  records: readonly T[],
): T[] {
  return records.filter((record) => !isDeleted(record));
}

export function filterDeletedRecords<T extends { deletedAt?: string }>(
  records: readonly T[],
): T[] {
  return records.filter((record) => isDeleted(record));
}

export function isExpiredDeleted(
  deletedAt: string | undefined,
  nowMs: number,
  retentionDays: number = DELETED_RETENTION_DAYS,
): boolean {
  if (!deletedAt) {
    return false;
  }
  const deletedMs = Date.parse(deletedAt);
  if (Number.isNaN(deletedMs)) {
    return false;
  }
  return nowMs - deletedMs > retentionDays * MS_PER_DAY;
}

export function partitionExpiredDeleted<T extends SoftDeletable>(
  records: readonly T[],
  nowMs: number,
  retentionDays: number = DELETED_RETENTION_DAYS,
): { expiredIds: string[]; kept: T[] } {
  const expiredIds: string[] = [];
  const kept: T[] = [];

  for (const record of records) {
    if (isExpiredDeleted(record.deletedAt, nowMs, retentionDays)) {
      expiredIds.push(record.id);
    } else {
      kept.push(record);
    }
  }

  return { expiredIds, kept };
}

export function softDeleteRecord<T extends { deletedAt?: string }>(
  record: T,
  deletedAt: string,
): T {
  return { ...record, deletedAt };
}

export function restoreDeletedRecord<T extends { deletedAt?: string }>(
  record: T,
): T {
  const copy = { ...record };
  delete copy.deletedAt;
  return copy;
}

export function getRecentlyDeletedEntries(
  sessions: readonly Session[],
  payments: readonly Payment[],
): RecentlyDeletedEntry[] {
  const list: RecentlyDeletedEntry[] = [];

  for (const session of sessions) {
    if (session.deletedAt) {
      list.push({
        kind: 'session',
        id: session.id,
        deletedAt: session.deletedAt,
        session,
      });
    }
  }

  for (const payment of payments) {
    if (payment.deletedAt) {
      list.push({
        kind: 'payment',
        id: payment.id,
        deletedAt: payment.deletedAt,
        payment,
      });
    }
  }

  // Newest deleted first
  list.sort(
    (a, b) =>
      b.deletedAt.localeCompare(a.deletedAt) || b.id.localeCompare(a.id),
  );

  return list;
}
