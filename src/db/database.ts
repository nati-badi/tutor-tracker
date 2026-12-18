import Dexie, { type EntityTable } from 'dexie';
import type {
  Family,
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
  theme: 'auto',
  backupEveryDays: 7,
  defaultCycleHours: 12,
  defaultMonthDays: 30,
  defaultExpectedHours: 12,
  defaultDueRule: 'all',
};

export class TutorTrackerDB extends Dexie {
  families!: EntityTable<Family, 'id'>;
  students!: EntityTable<Student, 'id'>;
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
  }
}

export const db = new TutorTrackerDB();

export async function ensureDefaultSettings(database: TutorTrackerDB = db): Promise<Settings> {
  const existing = await database.settings.get('default');
  if (existing) {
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
