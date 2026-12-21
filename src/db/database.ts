import Dexie, { type EntityTable } from 'dexie';
import {
  migrateGradeToV5,
  migrateLegacySettingsToV4,
  migrateLegacyStudentToV4,
  migrateSettingsToV5,
  migrateSubjectToV5,
  migrateV1DataToV2,
  type LegacyV1GradePrice,
  type LegacyV1StudentGrade,
  type LegacyV1Subject,
} from '../logic/migration';
import {
  DEFAULT_LOCK_AFTER_MINUTES,
  isValidLockAfterMinutes,
} from '../logic/security';
import { partitionExpiredDeleted } from '../logic/softDelete';
import type {
  Family,
  Grade,
  GradePrice,
  MonthResult,
  Payment,
  Session,
  Settings,
  Student,
  StudentGrade,
  Subject,
} from './types';

export const DEFAULT_SETTINGS: Settings = {
  id: 'default',
  failedPinAttempts: 0,
  lockAfterMinutes: DEFAULT_LOCK_AFTER_MINUTES,
  theme: 'auto',
  language: 'am',
  backupEveryDays: 7,
  defaultDueRule: 'all',
};

export class TutorTrackerDB extends Dexie {
  families!: EntityTable<Family, 'id'>;
  students!: EntityTable<Student, 'id'>;
  grades!: EntityTable<Grade, 'id'>;
  studentGrades!: EntityTable<StudentGrade, 'id'>;
  gradePrices!: EntityTable<GradePrice, 'id'>;
  subjects!: EntityTable<Subject, 'id'>;
  sessions!: EntityTable<Session, 'id'>;
  payments!: EntityTable<Payment, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  monthResults!: EntityTable<MonthResult, 'id'>;

  constructor(name = 'TutorTrackerDB') {
    super(name);
    this.version(1).stores({
      families: 'id, name, active',
      students: 'id, familyId, name, active',
      studentGrades: 'id, studentId, [studentId+fromDate]',
      gradePrices: 'id, grade, [grade+fromDate]',
      subjects: 'id, name, active',
      sessions: 'id, studentId, date, subjectId, [studentId+date]',
      payments: 'id, familyId, date, [familyId+date]',
      settings: 'id',
      monthResults: 'id, studentId, &[studentId+monthStart]',
    });

    this.version(2)
      .stores({
        families: 'id, name, active',
        students: 'id, familyId, name, active',
        grades: 'id, sortOrder, active',
        studentGrades: 'id, studentId, gradeId, [studentId+fromDate]',
        gradePrices: 'id, gradeId, [gradeId+fromDate]',
        subjects: 'id, nameAm, active',
        sessions: 'id, studentId, date, subjectId, [studentId+date]',
        payments: 'id, familyId, date, [familyId+date]',
        settings: 'id',
        monthResults: 'id, studentId, &[studentId+monthStart]',
      })
      .upgrade(async (tx) => {
        const oldStudentGrades = (await tx
          .table('studentGrades')
          .toArray()) as LegacyV1StudentGrade[];
        const oldGradePrices = (await tx
          .table('gradePrices')
          .toArray()) as LegacyV1GradePrice[];
        const oldSubjects = (await tx
          .table('subjects')
          .toArray()) as LegacyV1Subject[];

        const migrated = migrateV1DataToV2({
          studentGrades: oldStudentGrades,
          gradePrices: oldGradePrices,
          subjects: oldSubjects,
        });

        if (migrated.grades.length > 0) {
          await tx.table('grades').bulkPut(migrated.grades);
        }

        await tx.table('studentGrades').clear();
        if (migrated.studentGrades.length > 0) {
          await tx.table('studentGrades').bulkPut(migrated.studentGrades);
        }

        await tx.table('gradePrices').clear();
        if (migrated.gradePrices.length > 0) {
          await tx.table('gradePrices').bulkPut(migrated.gradePrices);
        }

        await tx.table('subjects').clear();
        if (migrated.subjects.length > 0) {
          await tx.table('subjects').bulkPut(migrated.subjects);
        }
      });

    this.version(3)
      .stores({
        families: 'id, name, active',
        students: 'id, familyId, name, active',
        grades: 'id, sortOrder, active',
        studentGrades: 'id, studentId, gradeId, [studentId+fromDate]',
        gradePrices: 'id, gradeId, [gradeId+fromDate]',
        subjects: 'id, nameAm, active',
        sessions: 'id, studentId, date, subjectId, [studentId+date], deletedAt',
        payments: 'id, familyId, date, [familyId+date], deletedAt',
        settings: 'id',
        monthResults: 'id, studentId, &[studentId+monthStart]',
      })
      .upgrade(async () => {
        // Existing sessions and payments remain active (deletedAt undefined).
      });

    this.version(4)
      .stores({
        families: 'id, name, active',
        students: 'id, familyId, name, active',
        grades: 'id, sortOrder, active',
        studentGrades: 'id, studentId, gradeId, [studentId+fromDate]',
        gradePrices: 'id, gradeId, [gradeId+fromDate]',
        subjects: 'id, nameAm, active',
        sessions: 'id, studentId, date, subjectId, [studentId+date], deletedAt',
        payments: 'id, familyId, date, [familyId+date], deletedAt',
        settings: 'id',
        monthResults: 'id, studentId, &[studentId+monthStart]',
      })
      .upgrade(async (tx) => {
        const oldStudents = (await tx
          .table('students')
          .toArray()) as Record<string, unknown>[];
        if (oldStudents.length > 0) {
          const migratedStudents = oldStudents.map(migrateLegacyStudentToV4);
          await tx.table('students').clear();
          await tx.table('students').bulkPut(migratedStudents);
        }

        const oldSettings = (await tx
          .table('settings')
          .toArray()) as Record<string, unknown>[];
        if (oldSettings.length > 0) {
          const migratedSettings = oldSettings.map(migrateLegacySettingsToV4);
          await tx.table('settings').clear();
          await tx.table('settings').bulkPut(migratedSettings);
        }

        // Saved MonthResults keep their old dates and numbers untouched.
      });

    this.version(5)
      .stores({
        families: 'id, name, active',
        students: 'id, familyId, name, active',
        grades: 'id, active',
        studentGrades: 'id, studentId, gradeId, [studentId+fromDate]',
        gradePrices: 'id, gradeId, [gradeId+fromDate]',
        subjects: 'id, active',
        sessions: 'id, studentId, date, subjectId, [studentId+date], deletedAt',
        payments: 'id, familyId, date, [familyId+date], deletedAt',
        settings: 'id',
        monthResults: 'id, studentId, &[studentId+monthStart]',
      })
      .upgrade(async (tx) => {
        const oldGrades = (await tx
          .table('grades')
          .toArray()) as Record<string, unknown>[];
        if (oldGrades.length > 0) {
          const migratedGrades = oldGrades.map(migrateGradeToV5);
          await tx.table('grades').clear();
          await tx.table('grades').bulkPut(migratedGrades);
        }

        const oldSubjects = (await tx
          .table('subjects')
          .toArray()) as Record<string, unknown>[];
        if (oldSubjects.length > 0) {
          const migratedSubjects = oldSubjects.map(migrateSubjectToV5);
          await tx.table('subjects').clear();
          await tx.table('subjects').bulkPut(migratedSubjects);
        }

        const oldSettings = (await tx
          .table('settings')
          .toArray()) as Record<string, unknown>[];
        if (oldSettings.length > 0) {
          const migratedSettings = oldSettings.map(migrateSettingsToV5);
          await tx.table('settings').clear();
          await tx.table('settings').bulkPut(migratedSettings);
        }
      });
  }
}

export const db = new TutorTrackerDB();

export async function purgeExpiredDeletedRecords(
  nowMs: number = Date.now(),
  database: TutorTrackerDB = db,
): Promise<{ deletedSessions: number; deletedPayments: number }> {
  const [sessions, payments] = await Promise.all([
    database.sessions.toArray(),
    database.payments.toArray(),
  ]);

  const sessionPartition = partitionExpiredDeleted(sessions, nowMs);
  const paymentPartition = partitionExpiredDeleted(payments, nowMs);

  await Promise.all([
    sessionPartition.expiredIds.length > 0
      ? database.sessions.bulkDelete(sessionPartition.expiredIds)
      : Promise.resolve(),
    paymentPartition.expiredIds.length > 0
      ? database.payments.bulkDelete(paymentPartition.expiredIds)
      : Promise.resolve(),
  ]);

  return {
    deletedSessions: sessionPartition.expiredIds.length,
    deletedPayments: paymentPartition.expiredIds.length,
  };
}

export async function ensureDefaultSettings(
  database: TutorTrackerDB = db,
): Promise<Settings> {
  const existing = await database.settings.get('default');
  if (existing) {
    const needsLanguage = !existing.language;
    const needsLockAfter = !isValidLockAfterMinutes(existing.lockAfterMinutes);
    if (needsLanguage || needsLockAfter) {
      const updated: Settings = {
        ...existing,
        language: existing.language ?? 'am',
        lockAfterMinutes: isValidLockAfterMinutes(existing.lockAfterMinutes)
          ? existing.lockAfterMinutes
          : DEFAULT_LOCK_AFTER_MINUTES,
      };
      await database.settings.put(updated);
      return updated;
    }
    return existing;
  }
  await database.settings.put({ ...DEFAULT_SETTINGS });
  return { ...DEFAULT_SETTINGS };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
