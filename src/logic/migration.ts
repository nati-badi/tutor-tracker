import type {
  Grade,
  GradePrice,
  Settings,
  Student,
  StudentGrade,
  Subject,
} from '../db/types';
import {
  DEFAULT_HOURS_PER_WEEK,
  TEACHING_MONTH_WEEKS,
  normalizeHoursPerWeek,
} from './teachingMonth';

export interface LegacyV1StudentGrade {
  id: string;
  studentId: string;
  grade: number;
  fromDate: string;
}

export interface LegacyV1GradePrice {
  id: string;
  grade: number;
  fromDate: string;
  pricePerHour: number;
}

export interface LegacyV1Subject {
  id: string;
  name: string;
  active: boolean;
}

export interface BrdSubjectSeed {
  id: string;
  nameAm: string;
  nameEn: string;
  aliases: readonly string[];
}

export const BRD_SUBJECT_SEEDS: readonly BrdSubjectSeed[] = [
  { id: 'subj-math', nameAm: 'ማትስ', nameEn: 'Math', aliases: ['math', 'maths', 'mathematics'] },
  { id: 'subj-chem', nameAm: 'ኬሚስትሪ', nameEn: 'Chemistry', aliases: ['chemistry', 'chem'] },
  { id: 'subj-phys', nameAm: 'ፊዚክስ', nameEn: 'Physics', aliases: ['physics', 'phys'] },
  { id: 'subj-bio', nameAm: 'ባዮሎጂ', nameEn: 'Biology', aliases: ['biology', 'bio'] },
  { id: 'subj-eng', nameAm: 'እንግሊዝኛ', nameEn: 'English', aliases: ['english', 'eng'] },
  { id: 'subj-econ', nameAm: 'ኢኮኖሚክስ', nameEn: 'Economics', aliases: ['economics', 'econ'] },
];

export function gradeIdFromLegacyNumber(gradeNumber: number): string {
  return `grade-${gradeNumber}`;
}

export function migrateLegacySubject(legacy: LegacyV1Subject): Subject {
  const trimmed = legacy.name.trim();
  const lower = trimmed.toLowerCase();

  for (const seed of BRD_SUBJECT_SEEDS) {
    if (seed.aliases.includes(lower)) {
      return {
        id: legacy.id,
        name: null,
        nameAm: seed.nameAm,
        nameEn: trimmed,
        active: legacy.active,
      };
    }
    if (trimmed === seed.nameAm) {
      return {
        id: legacy.id,
        name: null,
        nameAm: seed.nameAm,
        nameEn: seed.nameEn,
        active: legacy.active,
      };
    }
  }

  return {
    id: legacy.id,
    name: trimmed,
    active: legacy.active,
  };
}

export function migrateV1DataToV2(input: {
  studentGrades: readonly LegacyV1StudentGrade[];
  gradePrices: readonly LegacyV1GradePrice[];
  subjects: readonly LegacyV1Subject[];
}): {
  grades: Grade[];
  studentGrades: StudentGrade[];
  gradePrices: GradePrice[];
  subjects: Subject[];
} {
  const gradeNumbers = new Set<number>();
  for (const sg of input.studentGrades) {
    gradeNumbers.add(sg.grade);
  }
  for (const gp of input.gradePrices) {
    gradeNumbers.add(gp.grade);
  }

  const sortedNumbers = Array.from(gradeNumbers).sort((a, b) => a - b);

  const grades: Grade[] = sortedNumbers.map((num) => ({
    id: gradeIdFromLegacyNumber(num),
    name: null,
    nameAm: `ክፍል ${num}`,
    nameEn: `Grade ${num}`,
    active: true,
  }));

  const studentGrades: StudentGrade[] = input.studentGrades.map((sg) => ({
    id: sg.id,
    studentId: sg.studentId,
    gradeId: gradeIdFromLegacyNumber(sg.grade),
    fromDate: sg.fromDate,
  }));

  const gradePrices: GradePrice[] = input.gradePrices.map((gp) => ({
    id: gp.id,
    gradeId: gradeIdFromLegacyNumber(gp.grade),
    fromDate: gp.fromDate,
    pricePerHour: gp.pricePerHour,
  }));

  const subjects: Subject[] = input.subjects.map(migrateLegacySubject);

  return {
    grades,
    studentGrades,
    gradePrices,
    subjects,
  };
}

export function deriveHoursPerWeekFromExpected(expectedHours: unknown): number {
  if (
    typeof expectedHours === 'number' &&
    Number.isFinite(expectedHours) &&
    expectedHours > 0
  ) {
    return normalizeHoursPerWeek(
      expectedHours / TEACHING_MONTH_WEEKS,
      DEFAULT_HOURS_PER_WEEK,
    );
  }
  return DEFAULT_HOURS_PER_WEEK;
}

export function migrateLegacyStudentToV4(
  legacy: Record<string, unknown>,
): Student {
  const {
    cycleHours: _cycleHours,
    monthDays: _monthDays,
    expectedHours,
    hoursPerWeek,
    ...rest
  } = legacy;

  const resolvedHoursPerWeek =
    typeof hoursPerWeek === 'number' &&
    Number.isFinite(hoursPerWeek) &&
    hoursPerWeek > 0
      ? normalizeHoursPerWeek(hoursPerWeek, DEFAULT_HOURS_PER_WEEK)
      : deriveHoursPerWeekFromExpected(expectedHours);

  return {
    ...(rest as Omit<Student, 'hoursPerWeek'>),
    hoursPerWeek: resolvedHoursPerWeek,
  };
}

export function migrateLegacySettingsToV4(
  legacy: Record<string, unknown>,
): Settings {
  return migrateSettingsToV5(legacy);
}

export function migrateGradeToV5(legacy: Record<string, unknown>): Grade {
  const {
    sortOrder: _sortOrder,
    name,
    nameAm,
    nameEn,
    id,
    active,
  } = legacy;

  const customName =
    typeof name === 'string' && name.trim().length > 0 ? name.trim() : null;

  const result: Grade = {
    id: String(id),
    name: customName,
    active: Boolean(active),
  };
  if (typeof nameAm === 'string' && nameAm.trim().length > 0) {
    result.nameAm = nameAm;
  }
  if (typeof nameEn === 'string' && nameEn.trim().length > 0) {
    result.nameEn = nameEn;
  }
  return result;
}

export function migrateSubjectToV5(legacy: Record<string, unknown>): Subject {
  const {
    sortOrder: _sortOrder,
    name,
    nameAm,
    nameEn,
    id,
    active,
  } = legacy;

  const customName =
    typeof name === 'string' && name.trim().length > 0 ? name.trim() : null;

  const result: Subject = {
    id: String(id),
    name: customName,
    active: Boolean(active),
  };
  if (typeof nameAm === 'string' && nameAm.trim().length > 0) {
    result.nameAm = nameAm;
  }
  if (typeof nameEn === 'string' && nameEn.trim().length > 0) {
    result.nameEn = nameEn;
  }
  return result;
}

export function migrateSettingsToV5(
  legacy: Record<string, unknown>,
): Settings {
  const {
    defaultCycleHours: _defaultCycleHours,
    defaultMonthDays: _defaultMonthDays,
    defaultExpectedHours: _defaultExpectedHours,
    defaultHoursPerWeek: _defaultHoursPerWeek,
    ...rest
  } = legacy;

  return rest as unknown as Settings;
}
