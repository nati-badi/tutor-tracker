import {
  getGradeOnDate,
  type MoneyGradePrice,
  type MoneyPayment,
  type MoneySession,
  type MoneyStudent,
  type MoneyStudentGrade,
} from './money';

export interface GradePriceEntry extends MoneyGradePrice {
  id: string;
}

export interface GradePriceGroup {
  grade: number;
  currentPrice: GradePriceEntry | null;
  history: GradePriceEntry[];
}

export function isStudentUsed(
  studentId: string,
  sessions: readonly MoneySession[],
): boolean {
  return sessions.some((s) => s.studentId === studentId);
}

export function isFamilyUsed(
  familyId: string,
  students: readonly MoneyStudent[],
  sessions: readonly MoneySession[],
  payments: readonly MoneyPayment[],
): boolean {
  if (payments.some((p) => p.familyId === familyId)) {
    return true;
  }
  const familyStudentIds = new Set(
    students.filter((s) => s.familyId === familyId).map((s) => s.id),
  );
  return sessions.some((s) => familyStudentIds.has(s.studentId));
}

export function isGradeUsed(
  grade: number,
  studentGrades: readonly MoneyStudentGrade[],
  sessions: readonly MoneySession[],
): boolean {
  if (studentGrades.some((sg) => sg.grade === grade)) {
    return true;
  }
  return sessions.some((session) => {
    const resolvedGrade = getGradeOnDate(
      studentGrades,
      session.studentId,
      session.date,
    );
    return resolvedGrade === grade;
  });
}

/**
 * A grade's last remaining price cannot be deleted if any student grade or
 * session references that grade.
 */
export function canDeleteGradePrice(
  priceId: string,
  gradePrices: readonly GradePriceEntry[],
  studentGrades: readonly MoneyStudentGrade[],
  sessions: readonly MoneySession[],
): boolean {
  const target = gradePrices.find((gp) => gp.id === priceId);
  if (!target) {
    return false;
  }
  const sameGradeCount = gradePrices.filter(
    (gp) => gp.grade === target.grade,
  ).length;
  if (sameGradeCount > 1) {
    return true;
  }
  return !isGradeUsed(target.grade, studentGrades, sessions);
}

/**
 * Groups grade prices by grade, returning the active price as of `asOfDate`
 * and the full history sorted newest first.
 */
export function groupGradePrices(
  gradePrices: readonly GradePriceEntry[],
  asOfDate: string,
): GradePriceGroup[] {
  const byGrade = new Map<number, GradePriceEntry[]>();
  for (const gp of gradePrices) {
    const list = byGrade.get(gp.grade) ?? [];
    list.push(gp);
    byGrade.set(gp.grade, list);
  }

  return Array.from(byGrade.entries())
    .sort(([a], [b]) => a - b)
    .map(([grade, entries]) => {
      const history = [...entries].sort((a, b) =>
        b.fromDate.localeCompare(a.fromDate),
      );
      const currentPrice =
        history.find((entry) => entry.fromDate <= asOfDate) ?? null;
      return {
        grade,
        currentPrice,
        history,
      };
    });
}
