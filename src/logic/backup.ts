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
} from '../db/types';
import { addDays, gregorianToUnixDays } from './dates';
import {
  migrateGradeToV5,
  migrateLegacyStudentToV4,
  migrateSettingsToV5,
  migrateSubjectToV5,
  migrateV1DataToV2,
  type LegacyV1GradePrice,
  type LegacyV1StudentGrade,
  type LegacyV1Subject,
} from './migration';
import { isExpiredDeleted } from './softDelete';

export const BACKUP_APP_ID = 'tutor-tracker';
export const BACKUP_SCHEMA_VERSION = 4;

export type BackupSettings = Pick<
  Settings,
  | 'theme'
  | 'language'
  | 'backupEveryDays'
  | 'defaultDueRule'
  | 'paymentNote'
  | 'teacherName'
> & {
  lockAfterMinutes?: Settings['lockAfterMinutes'];
};

export interface BackupData {
  families: Family[];
  students: Student[];
  grades: Grade[];
  studentGrades: StudentGrade[];
  gradePrices: GradePrice[];
  subjects: Subject[];
  sessions: Session[];
  payments: Payment[];
  monthResults: MonthResult[];
  settings?: BackupSettings;
}

export interface BackupPayload {
  appId: typeof BACKUP_APP_ID;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  data: BackupData;
}

export interface BackupSummary {
  families: number;
  students: number;
  sessions: number;
  payments: number;
  exportedAt: string;
}

export function getBackupFileName(todayGregorian: string): string {
  return `tutor-tracker-backup-${todayGregorian}.txt`;
}

export function createBackupPayload(
  input: {
    families: Family[];
    students: Student[];
    grades: Grade[];
    studentGrades: StudentGrade[];
    gradePrices: GradePrice[];
    subjects: Subject[];
    sessions: Session[];
    payments: Payment[];
    monthResults: MonthResult[];
    settings: Settings;
  },
  exportedAt: string = new Date().toISOString(),
): BackupPayload {
  const exportedAtMs = Date.parse(exportedAt);
  const sessions = Number.isNaN(exportedAtMs)
    ? input.sessions
    : input.sessions.filter((s) => !isExpiredDeleted(s.deletedAt, exportedAtMs));
  const payments = Number.isNaN(exportedAtMs)
    ? input.payments
    : input.payments.filter((p) => !isExpiredDeleted(p.deletedAt, exportedAtMs));

  return {
    appId: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    data: {
      families: input.families,
      students: input.students,
      grades: input.grades,
      studentGrades: input.studentGrades,
      gradePrices: input.gradePrices,
      subjects: input.subjects,
      sessions,
      payments,
      monthResults: input.monthResults,
      settings: {
        theme: input.settings.theme,
        language: input.settings.language ?? 'am',
        lockAfterMinutes: input.settings.lockAfterMinutes,
        backupEveryDays: input.settings.backupEveryDays,
        defaultDueRule: input.settings.defaultDueRule,
        paymentNote: input.settings.paymentNote,
        teacherName: input.settings.teacherName,
      },
    },
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

function isOptionalString(v: unknown): boolean {
  return v === undefined || typeof v === 'string';
}

function isNullableOptionalString(v: unknown): boolean {
  return v === undefined || v === null || typeof v === 'string';
}

function hasAnyDisplayName(v: Record<string, unknown>): boolean {
  const candidates = [v.name, v.nameAm, v.nameEn];
  return candidates.some((c) => typeof c === 'string' && c.trim().length > 0);
}

function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isBoolean(v: unknown): v is boolean {
  return typeof v === 'boolean';
}

function isValidDueRule(v: unknown): boolean {
  return v === 'all' || v === 'any' || v === 'familyHours';
}

function validateCommonTables(
  d: Record<string, unknown>,
  version: number,
): string | null {
  for (const f of d.families as unknown[]) {
    if (
      !isObject(f) ||
      !isNonEmptyString(f.id) ||
      !isNonEmptyString(f.name) ||
      typeof f.parentPhone !== 'string' ||
      !isValidDueRule(f.dueRule) ||
      !isBoolean(f.active)
    ) {
      return 'Invalid family record in backup';
    }
  }

  for (const s of d.students as unknown[]) {
    if (
      !isObject(s) ||
      !isNonEmptyString(s.id) ||
      !isNonEmptyString(s.familyId) ||
      !isNonEmptyString(s.name) ||
      !isNonEmptyString(s.monthStart) ||
      !isBoolean(s.active)
    ) {
      return 'Invalid student record in backup';
    }

    if (version >= 3) {
      if (!isNumber(s.hoursPerWeek) || s.hoursPerWeek <= 0) {
        return 'Invalid student record in backup';
      }
    } else {
      const hasLegacyHours =
        isNumber(s.cycleHours) &&
        isNumber(s.monthDays) &&
        isNumber(s.expectedHours);
      const hasNewHours = isNumber(s.hoursPerWeek) && s.hoursPerWeek > 0;
      if (!hasLegacyHours && !hasNewHours) {
        return 'Invalid student record in backup';
      }
    }
  }

  for (const ses of d.sessions as unknown[]) {
    if (
      !isObject(ses) ||
      !isNonEmptyString(ses.id) ||
      !isNonEmptyString(ses.studentId) ||
      !isNonEmptyString(ses.date) ||
      !isNonEmptyString(ses.subjectId) ||
      !isNumber(ses.hours) ||
      !isNumber(ses.pricePerHour) ||
      !isNonEmptyString(ses.createdAt) ||
      !isOptionalString(ses.deletedAt)
    ) {
      return 'Invalid session record in backup';
    }
  }

  for (const pay of d.payments as unknown[]) {
    if (
      !isObject(pay) ||
      !isNonEmptyString(pay.id) ||
      !isNonEmptyString(pay.familyId) ||
      !isNonEmptyString(pay.date) ||
      !isNumber(pay.amount) ||
      !isNonEmptyString(pay.createdAt) ||
      !isOptionalString(pay.deletedAt)
    ) {
      return 'Invalid payment record in backup';
    }
  }

  for (const mr of d.monthResults as unknown[]) {
    if (
      !isObject(mr) ||
      !isNonEmptyString(mr.id) ||
      !isNonEmptyString(mr.studentId) ||
      !isNonEmptyString(mr.monthStart) ||
      !isNonEmptyString(mr.monthEnd) ||
      !isNumber(mr.expectedHours) ||
      !isNumber(mr.doneHours) ||
      !isBoolean(mr.dismissed)
    ) {
      return 'Invalid monthResult record in backup';
    }
  }

  return null;
}

function migrateBackupSettings(rawSettings: unknown): BackupSettings | undefined {
  if (!isObject(rawSettings)) {
    return undefined;
  }
  const migrated = migrateSettingsToV5(rawSettings);
  return {
    theme: migrated.theme,
    language: migrated.language,
    lockAfterMinutes: migrated.lockAfterMinutes,
    backupEveryDays: migrated.backupEveryDays,
    defaultDueRule: migrated.defaultDueRule,
    paymentNote: migrated.paymentNote,
    teacherName: migrated.teacherName,
  };
}

export function parseAndValidateBackup(
  rawText: string,
):
  | { ok: true; payload: BackupPayload; summary: BackupSummary }
  | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON file' };
  }

  if (!isObject(parsed)) {
    return { ok: false, error: 'Backup file must be a JSON object' };
  }

  if (parsed.appId !== BACKUP_APP_ID) {
    return { ok: false, error: 'This file is not a Tutor Tracker backup' };
  }

  const version = parsed.schemaVersion;
  if (
    version !== 1 &&
    version !== 2 &&
    version !== 3 &&
    version !== BACKUP_SCHEMA_VERSION
  ) {
    return {
      ok: false,
      error: `Unsupported backup version: ${String(version)}`,
    };
  }

  if (!isNonEmptyString(parsed.exportedAt)) {
    return { ok: false, error: 'Missing exportedAt timestamp' };
  }

  if (!isObject(parsed.data)) {
    return { ok: false, error: 'Missing backup data section' };
  }

  const d = parsed.data;
  const commonArrays = [
    'families',
    'students',
    'studentGrades',
    'gradePrices',
    'subjects',
    'sessions',
    'payments',
    'monthResults',
  ] as const;

  for (const key of commonArrays) {
    if (!Array.isArray(d[key])) {
      return { ok: false, error: `Missing or invalid "${key}" list` };
    }
  }

  const commonError = validateCommonTables(d, version);
  if (commonError) {
    return { ok: false, error: commonError };
  }

  if (version === 1) {
    for (const sg of d.studentGrades as unknown[]) {
      if (
        !isObject(sg) ||
        !isNonEmptyString(sg.id) ||
        !isNonEmptyString(sg.studentId) ||
        !isNumber(sg.grade) ||
        !isNonEmptyString(sg.fromDate)
      ) {
        return { ok: false, error: 'Invalid studentGrade record in backup' };
      }
    }

    for (const gp of d.gradePrices as unknown[]) {
      if (
        !isObject(gp) ||
        !isNonEmptyString(gp.id) ||
        !isNumber(gp.grade) ||
        !isNonEmptyString(gp.fromDate) ||
        !isNumber(gp.pricePerHour)
      ) {
        return { ok: false, error: 'Invalid gradePrice record in backup' };
      }
    }

    for (const sub of d.subjects as unknown[]) {
      if (
        !isObject(sub) ||
        !isNonEmptyString(sub.id) ||
        !isNonEmptyString(sub.name) ||
        !isBoolean(sub.active)
      ) {
        return { ok: false, error: 'Invalid subject record in backup' };
      }
    }

    const migrated = migrateV1DataToV2({
      studentGrades: d.studentGrades as LegacyV1StudentGrade[],
      gradePrices: d.gradePrices as LegacyV1GradePrice[],
      subjects: d.subjects as LegacyV1Subject[],
    });

    const migratedStudents = (d.students as Record<string, unknown>[]).map(
      migrateLegacyStudentToV4,
    );

    const payload: BackupPayload = {
      appId: BACKUP_APP_ID,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: parsed.exportedAt,
      data: {
        families: d.families as Family[],
        students: migratedStudents,
        grades: migrated.grades,
        studentGrades: migrated.studentGrades,
        gradePrices: migrated.gradePrices,
        subjects: migrated.subjects,
        sessions: d.sessions as Session[],
        payments: d.payments as Payment[],
        monthResults: d.monthResults as MonthResult[],
        settings: migrateBackupSettings(d.settings),
      },
    };

    return {
      ok: true,
      payload,
      summary: {
        families: payload.data.families.length,
        students: payload.data.students.length,
        sessions: payload.data.sessions.length,
        payments: payload.data.payments.length,
        exportedAt: payload.exportedAt,
      },
    };
  }

  // schemaVersion === 2, 3, or 4
  if (!Array.isArray(d.grades)) {
    return { ok: false, error: 'Missing or invalid "grades" list' };
  }

  for (const g of d.grades as unknown[]) {
    if (
      !isObject(g) ||
      !isNonEmptyString(g.id) ||
      !isNullableOptionalString(g.name) ||
      !isOptionalString(g.nameAm) ||
      !isOptionalString(g.nameEn) ||
      !hasAnyDisplayName(g) ||
      !isBoolean(g.active)
    ) {
      return { ok: false, error: 'Invalid grade record in backup' };
    }
  }

  for (const sg of d.studentGrades as unknown[]) {
    if (
      !isObject(sg) ||
      !isNonEmptyString(sg.id) ||
      !isNonEmptyString(sg.studentId) ||
      !isNonEmptyString(sg.gradeId) ||
      !isNonEmptyString(sg.fromDate)
    ) {
      return { ok: false, error: 'Invalid studentGrade record in backup' };
    }
  }

  for (const gp of d.gradePrices as unknown[]) {
    if (
      !isObject(gp) ||
      !isNonEmptyString(gp.id) ||
      !isNonEmptyString(gp.gradeId) ||
      !isNonEmptyString(gp.fromDate) ||
      !isNumber(gp.pricePerHour)
    ) {
      return { ok: false, error: 'Invalid gradePrice record in backup' };
    }
  }

  for (const sub of d.subjects as unknown[]) {
    if (
      !isObject(sub) ||
      !isNonEmptyString(sub.id) ||
      !isNullableOptionalString(sub.name) ||
      !isOptionalString(sub.nameAm) ||
      !isOptionalString(sub.nameEn) ||
      !hasAnyDisplayName(sub) ||
      !isBoolean(sub.active)
    ) {
      return { ok: false, error: 'Invalid subject record in backup' };
    }
  }

  const normalizedStudents =
    version === 2
      ? (d.students as Record<string, unknown>[]).map(migrateLegacyStudentToV4)
      : (d.students as Student[]);

  const normalizedGrades = (d.grades as Record<string, unknown>[]).map(
    migrateGradeToV5,
  );
  const normalizedSubjects = (d.subjects as Record<string, unknown>[]).map(
    migrateSubjectToV5,
  );

  const payload: BackupPayload = {
    appId: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: parsed.exportedAt,
    data: {
      families: d.families as Family[],
      students: normalizedStudents,
      grades: normalizedGrades,
      studentGrades: d.studentGrades as StudentGrade[],
      gradePrices: d.gradePrices as GradePrice[],
      subjects: normalizedSubjects,
      sessions: d.sessions as Session[],
      payments: d.payments as Payment[],
      monthResults: d.monthResults as MonthResult[],
      settings: migrateBackupSettings(d.settings),
    },
  };

  return {
    ok: true,
    payload,
    summary: {
      families: payload.data.families.length,
      students: payload.data.students.length,
      sessions: payload.data.sessions.length,
      payments: payload.data.payments.length,
      exportedAt: payload.exportedAt,
    },
  };
}

export type BackupReminderState =
  | { show: false }
  | { show: true; neverBackedUp: true; daysSinceBackup: null }
  | { show: true; neverBackedUp: false; daysSinceBackup: number };

export function getBackupReminderState(params: {
  lastBackupAt?: string;
  backupEveryDays: number;
  backupReminderDismissedUntil?: string;
  hasData: boolean;
  todayGregorian: string;
}): BackupReminderState {
  const {
    lastBackupAt,
    backupEveryDays,
    backupReminderDismissedUntil,
    hasData,
    todayGregorian,
  } = params;

  if (backupEveryDays <= 0) {
    return { show: false };
  }

  if (
    backupReminderDismissedUntil &&
    todayGregorian < backupReminderDismissedUntil
  ) {
    return { show: false };
  }

  if (!lastBackupAt) {
    if (!hasData) {
      return { show: false };
    }
    return { show: true, neverBackedUp: true, daysSinceBackup: null };
  }

  const lastDate = lastBackupAt.slice(0, 10);
  const days =
    gregorianToUnixDays(todayGregorian) - gregorianToUnixDays(lastDate);
  if (days >= backupEveryDays) {
    return { show: true, neverBackedUp: false, daysSinceBackup: days };
  }

  return { show: false };
}

export function getNextDayGregorian(todayGregorian: string): string {
  return addDays(todayGregorian, 1);
}
