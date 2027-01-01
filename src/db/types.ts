import type { DueRule } from '../logic/money';
import type { LockAfterMinutes } from '../logic/security';

export type HomeworkStatus = 'done' | 'partly' | 'not_done';

export type ThemeMode =
  | 'light'
  | 'dark'
  | 'auto'
  | 'sage'
  | 'indigo';

export type AmharicFont = 'default' | 'balderasu' | 'nokia' | 'chiret';

export type Language = 'am' | 'en';

export interface Family {
  id: string;
  name: string;
  parentName?: string;
  parentPhone: string;
  parentTelegramUsername?: string;
  dueRule: DueRule;
  familyDueHours?: number;
  active: boolean;
  isDemo?: boolean;
}

export interface Student {
  id: string;
  familyId: string;
  name: string;
  phone?: string;
  monthStart: string; // YYYY-MM-DD
  hoursPerWeek: number; // steps of 0.5, default 3
  priceOverride?: number; // whole santim
  telegramUsername?: string;
  active: boolean;
  isDemo?: boolean;
}

export interface Grade {
  id: string;
  name?: string | null;
  nameAm?: string;
  nameEn?: string;
  active: boolean;
}

export interface StudentGrade {
  id: string;
  studentId: string;
  gradeId: string;
  fromDate: string; // YYYY-MM-DD
  isDemo?: boolean;
}

export interface GradePrice {
  id: string;
  gradeId: string;
  fromDate: string; // YYYY-MM-DD
  pricePerHour: number; // whole santim
}

export interface Subject {
  id: string;
  name?: string | null;
  nameAm?: string;
  nameEn?: string;
  active: boolean;
}

export interface Session {
  id: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  subjectId: string;
  hours: number;
  pricePerHour: number; // whole santim
  topic?: string;
  understanding?: 1 | 2 | 3 | 4 | 5;
  homework?: HomeworkStatus;
  nextPlan?: string;
  createdAt: string; // ISO timestamp
  deletedAt?: string; // ISO timestamp
  isDemo?: boolean;
}

export interface Payment {
  id: string;
  familyId: string;
  date: string; // YYYY-MM-DD
  amount: number; // whole santim
  note?: string;
  createdAt: string; // ISO timestamp
  deletedAt?: string; // ISO timestamp
  isDemo?: boolean;
}

export interface Settings {
  id: 'default';
  pinHash?: string;
  pinSalt?: string;
  failedPinAttempts: number;
  pinLockedUntil?: string;
  securityQuestion?: string;
  securityAnswerHash?: string;
  securityAnswerSalt?: string;
  lockAfterMinutes: LockAfterMinutes;
  theme: ThemeMode;
  amharicFont?: AmharicFont;
  language: Language;
  backupEveryDays: number;
  backupReminderDismissedUntil?: string;
  defaultDueRule: DueRule;
  paymentNote?: string;
  teacherName?: string;
  tourCompleted?: boolean;
  lastBackupAt?: string;
}

export interface MonthResult {
  id: string;
  studentId: string;
  monthStart: string; // YYYY-MM-DD
  monthEnd: string; // YYYY-MM-DD
  expectedHours: number;
  doneHours: number;
  dismissed: boolean;
  isDemo?: boolean;
}
