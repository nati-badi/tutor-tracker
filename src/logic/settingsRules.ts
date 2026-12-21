import type { Grade, Language, Subject } from '../db/types';
import {
  getGradeOnDate,
  type MoneyGradePrice,
  type MoneyPayment,
  type MoneySession,
  type MoneyStudent,
  type MoneyStudentGrade,
} from './money';

export const INITIAL_PRICE_FROM_DATE = '2000-01-01';

export interface GradePriceEntry extends MoneyGradePrice {
  id: string;
}

export interface GradePriceGroup {
  gradeId: string;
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

/**
 * A grade used by any student, session, or price can never be deleted, only hidden.
 */
export function isGradeUsed(
  gradeId: string,
  studentGrades: readonly MoneyStudentGrade[],
  sessions: readonly MoneySession[],
  gradePrices: readonly MoneyGradePrice[] = [],
): boolean {
  if (gradePrices.some((gp) => gp.gradeId === gradeId)) {
    return true;
  }
  if (studentGrades.some((sg) => sg.gradeId === gradeId)) {
    return true;
  }
  return sessions.some((session) => {
    const resolvedGradeId = getGradeOnDate(
      studentGrades,
      session.studentId,
      session.date,
    );
    return resolvedGradeId === gradeId;
  });
}

export function canDeleteGrade(
  gradeId: string,
  studentGrades: readonly MoneyStudentGrade[],
  sessions: readonly MoneySession[],
  gradePrices: readonly MoneyGradePrice[],
): boolean {
  return !isGradeUsed(gradeId, studentGrades, sessions, gradePrices);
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
    (gp) => gp.gradeId === target.gradeId,
  ).length;
  if (sameGradeCount > 1) {
    return true;
  }
  return !isGradeUsed(target.gradeId, studentGrades, sessions, []);
}

/**
 * The first price of a grade uses 2000-01-01 so every old session finds a price.
 * Subsequent price changes use today's local calendar date.
 */
export function getNextGradePriceFromDate(
  gradeId: string,
  existingGradePrices: readonly MoneyGradePrice[],
  todayGregorian: string,
): string {
  const hasAnyPrice = existingGradePrices.some((gp) => gp.gradeId === gradeId);
  return hasAnyPrice ? todayGregorian : INITIAL_PRICE_FROM_DATE;
}

/**
 * Builds the GradePrice row to save when setting a grade's price without a date picker.
 * - First price of the grade uses fromDate = 2000-01-01.
 * - Changing a price uses fromDate = todayGregorian.
 * - If a price row already exists for (gradeId, fromDate), reuses its id so same-day updates overwrite cleanly.
 */
export function buildGradePriceSave(params: {
  gradeId: string;
  pricePerHourSantim: number;
  existingGradePrices: readonly GradePriceEntry[];
  todayGregorian: string;
  createId: () => string;
}): GradePriceEntry {
  const {
    gradeId,
    pricePerHourSantim,
    existingGradePrices,
    todayGregorian,
    createId,
  } = params;

  const fromDate = getNextGradePriceFromDate(
    gradeId,
    existingGradePrices,
    todayGregorian,
  );

  const sameDayExisting = existingGradePrices.find(
    (gp) => gp.gradeId === gradeId && gp.fromDate === fromDate,
  );

  return {
    id: sameDayExisting ? sameDayExisting.id : createId(),
    gradeId,
    fromDate,
    pricePerHour: pricePerHourSantim,
  };
}

/**
 * Builds the StudentGrade row to save when changing an existing student's grade.
 * Uses todayGregorian as fromDate, reusing an existing same-day row's id if present.
 */
export function buildStudentGradeChange(params: {
  studentId: string;
  gradeId: string;
  existingStudentGrades: readonly MoneyStudentGrade[];
  todayGregorian: string;
  createId: () => string;
}): MoneyStudentGrade {
  const {
    studentId,
    gradeId,
    existingStudentGrades,
    todayGregorian,
    createId,
  } = params;

  const sameDayExisting = existingStudentGrades.find(
    (sg) => sg.studentId === studentId && sg.fromDate === todayGregorian,
  );

  return {
    id: sameDayExisting ? sameDayExisting.id : createId(),
    studentId,
    gradeId,
    fromDate: todayGregorian,
  };
}

export interface NamedItem {
  id: string;
  name?: string | null;
  nameAm?: string;
  nameEn?: string;
  active: boolean;
}

/**
 * Resolves the display name of a Grade or Subject.
 * - Uses `name` if it is set (non-empty).
 * - Otherwise uses `nameAm` or `nameEn` according to `lang`, falling back to the other.
 */
export function getItemDisplayName(
  item: { name?: string | null; nameAm?: string; nameEn?: string },
  lang: Language,
): string {
  const customName = item.name?.trim() ?? '';
  if (customName) {
    return customName;
  }
  const amName = item.nameAm?.trim() ?? '';
  const enName = item.nameEn?.trim() ?? '';
  if (lang === 'en') {
    return enName || amName;
  }
  return amName || enName;
}

export function normalizeItemName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function validateItemName(params: {
  value: string;
  existingItems: readonly NamedItem[];
  lang: Language;
  excludeId?: string;
}): 'empty' | 'duplicate' | null {
  const normalized = normalizeItemName(params.value);
  if (!normalized) {
    return 'empty';
  }
  for (const item of params.existingItems) {
    if (!item.active) continue;
    if (params.excludeId && item.id === params.excludeId) continue;

    const custom = item.name?.trim() ?? '';
    const activeNames = custom
      ? [custom]
      : [item.nameAm?.trim() ?? '', item.nameEn?.trim() ?? ''].filter(Boolean);

    if (activeNames.some((n) => normalizeItemName(n) === normalized)) {
      return 'duplicate';
    }
  }
  return null;
}

function parseLeadingNumber(name: string): number | null {
  const match = name.match(/\d+/);
  return match ? Number(match[0]) : null;
}

/**
 * Sorts grades automatically:
 * 1. Names with no number come first, in alphabetical order (e.g. KG).
 * 2. Remaining grades sort by the first number in the name, small to large
 *    using numeric comparison (e.g. Grade 8, Grade 9, Grade 10, Grade 11, Grade 12).
 * Hidden grades follow the exact same sorting.
 */
export function sortGrades(
  grades: readonly Grade[],
  lang: Language = 'en',
): Grade[] {
  const locale = lang === 'am' ? 'am' : 'en';
  return [...grades].sort((a, b) => {
    const nameA = getItemDisplayName(a, lang);
    const nameB = getItemDisplayName(b, lang);
    const numA = parseLeadingNumber(nameA);
    const numB = parseLeadingNumber(nameB);

    if (numA === null && numB !== null) return -1;
    if (numA !== null && numB === null) return 1;
    if (numA !== null && numB !== null && numA !== numB) {
      return numA - numB;
    }

    return (
      nameA.localeCompare(nameB, locale, { sensitivity: 'base' }) ||
      nameA.localeCompare(nameB, locale) ||
      a.id.localeCompare(b.id)
    );
  });
}

/**
 * Sorts subjects automatically in alphabetical order of the shown name in `lang`.
 * Hidden subjects follow the exact same sorting.
 */
export function sortSubjects(
  subjects: readonly Subject[],
  lang: Language = 'en',
): Subject[] {
  const locale = lang === 'am' ? 'am' : 'en';
  return [...subjects].sort((a, b) => {
    const nameA = getItemDisplayName(a, lang);
    const nameB = getItemDisplayName(b, lang);
    return (
      nameA.localeCompare(nameB, locale, { sensitivity: 'base' }) ||
      nameA.localeCompare(nameB, locale) ||
      a.id.localeCompare(b.id)
    );
  });
}

export function getCurrentGradePrice(
  gradePrices: readonly GradePriceEntry[],
  gradeId: string,
  asOfDate: string,
): GradePriceEntry | null {
  const matching = gradePrices
    .filter((gp) => gp.gradeId === gradeId && gp.fromDate <= asOfDate)
    .sort((a, b) => a.fromDate.localeCompare(b.fromDate) || a.id.localeCompare(b.id));
  return matching.length > 0 ? matching[matching.length - 1] : null;
}

/**
 * Groups grade prices by gradeId, returning the active price as of `asOfDate`
 * and the full history sorted newest first.
 */
export function groupGradePrices(
  gradePrices: readonly GradePriceEntry[],
  asOfDate: string,
): GradePriceGroup[] {
  const byGrade = new Map<string, GradePriceEntry[]>();
  for (const gp of gradePrices) {
    const list = byGrade.get(gp.gradeId) ?? [];
    list.push(gp);
    byGrade.set(gp.gradeId, list);
  }

  return Array.from(byGrade.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([gradeId, entries]) => {
      const history = [...entries].sort(
        (a, b) => b.fromDate.localeCompare(a.fromDate) || b.id.localeCompare(a.id),
      );
      const currentPrice =
        history.find((entry) => entry.fromDate <= asOfDate) ?? null;
      return {
        gradeId,
        currentPrice,
        history,
      };
    });
}
