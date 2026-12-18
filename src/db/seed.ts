import { BRD_SUBJECT_SEEDS, gradeIdFromLegacyNumber } from '../logic/migration';
import { birrToSantim } from '../logic/money';
import { INITIAL_PRICE_FROM_DATE } from '../logic/settingsRules';
import { db, DEFAULT_SETTINGS, type TutorTrackerDB } from './database';
import type {
  Family,
  Grade,
  GradePrice,
  Session,
  Student,
  StudentGrade,
  Subject,
} from './types';

export function buildSeedGrades(): Grade[] {
  return [
    { id: gradeIdFromLegacyNumber(9), nameAm: 'ክፍል 9', nameEn: 'Grade 9', sortOrder: 1, active: true },
    { id: gradeIdFromLegacyNumber(10), nameAm: 'ክፍል 10', nameEn: 'Grade 10', sortOrder: 2, active: true },
    { id: gradeIdFromLegacyNumber(11), nameAm: 'ክፍል 11', nameEn: 'Grade 11', sortOrder: 3, active: true },
    { id: gradeIdFromLegacyNumber(12), nameAm: 'ክፍል 12', nameEn: 'Grade 12', sortOrder: 4, active: true },
  ];
}

export function buildSeedGradePrices(): GradePrice[] {
  return [
    { id: 'seed-gp-9', gradeId: gradeIdFromLegacyNumber(9), fromDate: INITIAL_PRICE_FROM_DATE, pricePerHour: birrToSantim(425) },
    { id: 'seed-gp-10', gradeId: gradeIdFromLegacyNumber(10), fromDate: INITIAL_PRICE_FROM_DATE, pricePerHour: birrToSantim(450) },
    { id: 'seed-gp-11', gradeId: gradeIdFromLegacyNumber(11), fromDate: INITIAL_PRICE_FROM_DATE, pricePerHour: birrToSantim(475) },
    { id: 'seed-gp-12', gradeId: gradeIdFromLegacyNumber(12), fromDate: INITIAL_PRICE_FROM_DATE, pricePerHour: birrToSantim(500) },
  ];
}

export function buildSeedSubjects(): Subject[] {
  return BRD_SUBJECT_SEEDS.map((seed) => ({
    id: seed.id,
    nameAm: seed.nameAm,
    nameEn: seed.nameEn,
    active: true,
  }));
}

export async function ensureSeedGradesAndSubjects(
  database: TutorTrackerDB = db,
): Promise<void> {
  await database.transaction(
    'rw',
    [database.grades, database.gradePrices, database.subjects],
    async () => {
      const gradeCount = await database.grades.count();
      if (gradeCount === 0) {
        await database.grades.bulkPut(buildSeedGrades());
        const priceCount = await database.gradePrices.count();
        if (priceCount === 0) {
          await database.gradePrices.bulkPut(buildSeedGradePrices());
        }
      }

      const subjectCount = await database.subjects.count();
      if (subjectCount === 0) {
        await database.subjects.bulkPut(buildSeedSubjects());
      }
    },
  );
}

export function buildDemoData(): {
  families: Family[];
  students: Student[];
  grades: Grade[];
  studentGrades: StudentGrade[];
  gradePrices: GradePrice[];
  subjects: Subject[];
  sessions: Session[];
} {
  const families: Family[] = [
    {
      id: 'demo-family-1',
      name: 'Demo Family',
      parentName: 'Demo Parent',
      parentPhone: '0900000000',
      dueRule: 'all',
      active: true,
    },
  ];

  const students: Student[] = [
    {
      id: 'demo-student-a',
      familyId: 'demo-family-1',
      name: 'Student A',
      phone: '0900000001',
      monthStart: '2026-11-26',
      cycleHours: 12,
      monthDays: 30,
      expectedHours: 12,
      active: true,
    },
    {
      id: 'demo-student-b',
      familyId: 'demo-family-1',
      name: 'Student B',
      phone: '0900000002',
      monthStart: '2026-11-28',
      cycleHours: 12,
      monthDays: 30,
      expectedHours: 12,
      active: true,
    },
  ];

  const grades = buildSeedGrades();
  const gradePrices = buildSeedGradePrices();
  const subjects = buildSeedSubjects();

  const studentGrades: StudentGrade[] = [
    {
      id: 'demo-sg-a',
      studentId: 'demo-student-a',
      gradeId: gradeIdFromLegacyNumber(11),
      fromDate: INITIAL_PRICE_FROM_DATE,
    },
    {
      id: 'demo-sg-b',
      studentId: 'demo-student-b',
      gradeId: gradeIdFromLegacyNumber(10),
      fromDate: INITIAL_PRICE_FROM_DATE,
    },
  ];

  const priceA = birrToSantim(475);
  const priceB = birrToSantim(450);

  const rawSessions: Array<{
    date: string;
    studentId: string;
    subjectId: string;
    pricePerHour: number;
  }> = [
    { date: '2026-11-26', studentId: 'demo-student-a', subjectId: 'subj-chem', pricePerHour: priceA },
    { date: '2026-11-28', studentId: 'demo-student-a', subjectId: 'subj-math', pricePerHour: priceA },
    { date: '2026-11-28', studentId: 'demo-student-b', subjectId: 'subj-math', pricePerHour: priceB },
    { date: '2026-11-29', studentId: 'demo-student-a', subjectId: 'subj-math', pricePerHour: priceA },
    { date: '2026-11-29', studentId: 'demo-student-b', subjectId: 'subj-chem', pricePerHour: priceB },
    { date: '2026-12-05', studentId: 'demo-student-b', subjectId: 'subj-phys', pricePerHour: priceB },
    { date: '2026-12-05', studentId: 'demo-student-a', subjectId: 'subj-chem', pricePerHour: priceA },
    { date: '2026-12-07', studentId: 'demo-student-a', subjectId: 'subj-math', pricePerHour: priceA },
    { date: '2026-12-07', studentId: 'demo-student-b', subjectId: 'subj-math', pricePerHour: priceB },
    { date: '2026-12-11', studentId: 'demo-student-a', subjectId: 'subj-math', pricePerHour: priceA },
    { date: '2026-12-11', studentId: 'demo-student-b', subjectId: 'subj-chem', pricePerHour: priceB },
    { date: '2026-12-13', studentId: 'demo-student-a', subjectId: 'subj-math', pricePerHour: priceA },
    { date: '2026-12-13', studentId: 'demo-student-b', subjectId: 'subj-econ', pricePerHour: priceB },
  ];

  const sessions: Session[] = rawSessions.map((item, idx) => ({
    id: `demo-session-${String(idx + 1).padStart(2, '0')}`,
    studentId: item.studentId,
    date: item.date,
    subjectId: item.subjectId,
    hours: 1,
    pricePerHour: item.pricePerHour,
    createdAt: `2026-12-13T10:${String(idx).padStart(2, '0')}:00.000Z`,
  }));

  return {
    families,
    students,
    grades,
    studentGrades,
    gradePrices,
    subjects,
    sessions,
  };
}

export async function loadDemoData(database: TutorTrackerDB = db): Promise<void> {
  const demo = buildDemoData();

  await database.transaction(
    'rw',
    [
      database.families,
      database.students,
      database.grades,
      database.studentGrades,
      database.gradePrices,
      database.subjects,
      database.sessions,
      database.payments,
      database.monthResults,
      database.settings,
    ],
    async () => {
      await Promise.all([
        database.families.clear(),
        database.students.clear(),
        database.grades.clear(),
        database.studentGrades.clear(),
        database.gradePrices.clear(),
        database.subjects.clear(),
        database.sessions.clear(),
        database.payments.clear(),
        database.monthResults.clear(),
      ]);

      const existingSettings = await database.settings.get('default');
      if (!existingSettings) {
        await database.settings.put({ ...DEFAULT_SETTINGS });
      }

      await database.families.bulkAdd(demo.families);
      await database.students.bulkAdd(demo.students);
      await database.grades.bulkAdd(demo.grades);
      await database.studentGrades.bulkAdd(demo.studentGrades);
      await database.gradePrices.bulkAdd(demo.gradePrices);
      await database.subjects.bulkAdd(demo.subjects);
      await database.sessions.bulkAdd(demo.sessions);
    },
  );
}
