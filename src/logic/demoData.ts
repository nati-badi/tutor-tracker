import type {
  Family,
  MonthResult,
  Payment,
  Session,
  Student,
  StudentGrade,
} from '../db/types';

export interface DemoDataCheckInput {
  families: ReadonlyArray<Pick<Family, 'isDemo'>>;
  students: ReadonlyArray<Pick<Student, 'isDemo'>>;
  studentGrades?: ReadonlyArray<Pick<StudentGrade, 'isDemo'>>;
  sessions: ReadonlyArray<Pick<Session, 'isDemo'>>;
  payments: ReadonlyArray<Pick<Payment, 'isDemo'>>;
  monthResults?: ReadonlyArray<Pick<MonthResult, 'isDemo'>>;
}

export function hasDemoData(input: DemoDataCheckInput): boolean {
  return (
    input.families.some((f) => f.isDemo === true) ||
    input.students.some((s) => s.isDemo === true) ||
    (input.studentGrades?.some((sg) => sg.isDemo === true) ?? false) ||
    input.sessions.some((s) => s.isDemo === true) ||
    input.payments.some((p) => p.isDemo === true) ||
    (input.monthResults?.some((m) => m.isDemo === true) ?? false)
  );
}

export interface DemoRecordIdsToDelete {
  familyIds: string[];
  studentIds: string[];
  studentGradeIds: string[];
  sessionIds: string[];
  paymentIds: string[];
  monthResultIds: string[];
}

export function getDemoRecordIdsToDelete(input: {
  families: ReadonlyArray<Pick<Family, 'id' | 'isDemo'>>;
  students: ReadonlyArray<Pick<Student, 'id' | 'familyId' | 'isDemo'>>;
  studentGrades: ReadonlyArray<Pick<StudentGrade, 'id' | 'studentId' | 'isDemo'>>;
  sessions: ReadonlyArray<Pick<Session, 'id' | 'studentId' | 'isDemo'>>;
  payments: ReadonlyArray<Pick<Payment, 'id' | 'familyId' | 'isDemo'>>;
  monthResults: ReadonlyArray<Pick<MonthResult, 'id' | 'studentId' | 'isDemo'>>;
}): DemoRecordIdsToDelete {
  const demoFamilyIds = new Set(
    input.families.filter((f) => f.isDemo === true).map((f) => f.id),
  );
  const demoStudentIds = new Set(
    input.students
      .filter((s) => s.isDemo === true || demoFamilyIds.has(s.familyId))
      .map((s) => s.id),
  );

  return {
    familyIds: Array.from(demoFamilyIds),
    studentIds: Array.from(demoStudentIds),
    studentGradeIds: input.studentGrades
      .filter((sg) => sg.isDemo === true || demoStudentIds.has(sg.studentId))
      .map((sg) => sg.id),
    sessionIds: input.sessions
      .filter((s) => s.isDemo === true || demoStudentIds.has(s.studentId))
      .map((s) => s.id),
    paymentIds: input.payments
      .filter((p) => p.isDemo === true || demoFamilyIds.has(p.familyId))
      .map((p) => p.id),
    monthResultIds: input.monthResults
      .filter((m) => m.isDemo === true || demoStudentIds.has(m.studentId))
      .map((m) => m.id),
  };
}
