import { birrToSantim } from '../logic/money';
import { db, DEFAULT_SETTINGS, type TutorTrackerDB } from './database';
import type {
  Family,
  GradePrice,
  Session,
  Student,
  StudentGrade,
  Subject,
} from './types';

export function buildDemoData(): {
  families: Family[];
  students: Student[];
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

  const studentGrades: StudentGrade[] = [
    {
      id: 'demo-sg-a',
      studentId: 'demo-student-a',
      grade: 11,
      fromDate: '2026-01-01',
    },
    {
      id: 'demo-sg-b',
      studentId: 'demo-student-b',
      grade: 10,
      fromDate: '2026-01-01',
    },
  ];

  const gradePrices: GradePrice[] = [
    { id: 'demo-gp-9', grade: 9, fromDate: '2026-01-01', pricePerHour: birrToSantim(425) },
    { id: 'demo-gp-10', grade: 10, fromDate: '2026-01-01', pricePerHour: birrToSantim(450) },
    { id: 'demo-gp-11', grade: 11, fromDate: '2026-01-01', pricePerHour: birrToSantim(475) },
    { id: 'demo-gp-12', grade: 12, fromDate: '2026-01-01', pricePerHour: birrToSantim(500) },
  ];

  const subjects: Subject[] = [
    { id: 'subj-math', name: 'ማትስ', active: true },
    { id: 'subj-chem', name: 'ኬሚስትሪ', active: true },
    { id: 'subj-phys', name: 'ፊዚክስ', active: true },
    { id: 'subj-bio', name: 'ባዮሎጂ', active: true },
    { id: 'subj-eng', name: 'እንግሊዝኛ', active: true },
    { id: 'subj-econ', name: 'ኢኮኖሚክስ', active: true },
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
      await database.studentGrades.bulkAdd(demo.studentGrades);
      await database.gradePrices.bulkAdd(demo.gradePrices);
      await database.subjects.bulkAdd(demo.subjects);
      await database.sessions.bulkAdd(demo.sessions);
    },
  );
}
