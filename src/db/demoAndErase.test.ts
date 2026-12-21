import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { build } from 'vite';
import { DEFAULT_SETTINGS, TutorTrackerDB } from './database';
import { eraseAllData } from './backupDb';
import { loadDemoData, removeDemoData } from './seed';
import { hasDemoData } from '../logic/demoData';

describe('demo data and erase all data', () => {
  let testDb: TutorTrackerDB;

  beforeEach(() => {
    testDb = new TutorTrackerDB(`TutorTrackerDemoTest_${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('marks demo records with isDemo and removes only demo records while leaving real records intact', async () => {
    await loadDemoData(testDb);

    // Verify demo records are marked isDemo
    const demoFamilies = await testDb.families.toArray();
    const demoStudents = await testDb.students.toArray();
    const demoSessions = await testDb.sessions.toArray();
    expect(demoFamilies.length).toBeGreaterThan(0);
    expect(demoFamilies.every((f) => f.isDemo === true)).toBe(true);
    expect(demoStudents.every((s) => s.isDemo === true)).toBe(true);
    expect(demoSessions.every((s) => s.isDemo === true)).toBe(true);

    // Add a demo month result as well
    await testDb.monthResults.put({
      id: 'demo-student-a:2026-11-26',
      studentId: 'demo-student-a',
      monthStart: '2026-11-26',
      monthEnd: '2026-12-25',
      expectedHours: 12,
      doneHours: 7,
      dismissed: false,
      isDemo: true,
    });

    // Add real records alongside demo data
    await testDb.families.put({
      id: 'real-fam-1',
      name: 'Family One',
      parentPhone: '0911111111',
      dueRule: 'all',
      active: true,
    });
    await testDb.students.put({
      id: 'real-stu-1',
      familyId: 'real-fam-1',
      name: 'Real Student',
      monthStart: '2026-12-01',
      cycleHours: 12,
      monthDays: 30,
      expectedHours: 12,
      active: true,
    });
    await testDb.studentGrades.put({
      id: 'real-sg-1',
      studentId: 'real-stu-1',
      gradeId: 'grade-11',
      fromDate: '2026-01-01',
    });
    await testDb.sessions.put({
      id: 'real-ses-1',
      studentId: 'real-stu-1',
      date: '2026-12-10',
      subjectId: 'subj-math',
      hours: 2,
      pricePerHour: 47500,
      createdAt: '2026-12-10T09:00:00.000Z',
    });
    await testDb.payments.put({
      id: 'real-pay-1',
      familyId: 'real-fam-1',
      date: '2026-12-12',
      amount: 50000,
      createdAt: '2026-12-12T09:00:00.000Z',
    });
    await testDb.monthResults.put({
      id: 'real-stu-1:2026-11-01',
      studentId: 'real-stu-1',
      monthStart: '2026-11-01',
      monthEnd: '2026-11-30',
      expectedHours: 12,
      doneHours: 12,
      dismissed: false,
    });

    expect(
      hasDemoData({
        families: await testDb.families.toArray(),
        students: await testDb.students.toArray(),
        studentGrades: await testDb.studentGrades.toArray(),
        sessions: await testDb.sessions.toArray(),
        payments: await testDb.payments.toArray(),
        monthResults: await testDb.monthResults.toArray(),
      }),
    ).toBe(true);

    // Remove only demo data
    await removeDemoData(testDb);

    const remainingFamilies = await testDb.families.toArray();
    const remainingStudents = await testDb.students.toArray();
    const remainingStudentGrades = await testDb.studentGrades.toArray();
    const remainingSessions = await testDb.sessions.toArray();
    const remainingPayments = await testDb.payments.toArray();
    const remainingMonthResults = await testDb.monthResults.toArray();

    expect(remainingFamilies.map((f) => f.id)).toEqual(['real-fam-1']);
    expect(remainingStudents.map((s) => s.id)).toEqual(['real-stu-1']);
    expect(remainingStudentGrades.map((sg) => sg.id)).toEqual(['real-sg-1']);
    expect(remainingSessions.map((s) => s.id)).toEqual(['real-ses-1']);
    expect(remainingPayments.map((p) => p.id)).toEqual(['real-pay-1']);
    expect(remainingMonthResults.map((m) => m.id)).toEqual([
      'real-stu-1:2026-11-01',
    ]);

    // Seed grades, prices, and subjects are preserved for real students
    expect((await testDb.grades.toArray()).length).toBeGreaterThan(0);
    expect((await testDb.gradePrices.toArray()).length).toBeGreaterThan(0);
    expect((await testDb.subjects.toArray()).length).toBeGreaterThan(0);

    expect(
      hasDemoData({
        families: remainingFamilies,
        students: remainingStudents,
        studentGrades: remainingStudentGrades,
        sessions: remainingSessions,
        payments: remainingPayments,
        monthResults: remainingMonthResults,
      }),
    ).toBe(false);
  });

  it('eraseAllData clears every table and resets settings to defaults', async () => {
    await loadDemoData(testDb);
    await testDb.payments.put({
      id: 'pay-1',
      familyId: 'demo-family-1',
      date: '2026-12-15',
      amount: 100000,
      createdAt: '2026-12-15T10:00:00.000Z',
    });
    await testDb.monthResults.put({
      id: 'demo-student-a:2026-11-26',
      studentId: 'demo-student-a',
      monthStart: '2026-11-26',
      monthEnd: '2026-12-25',
      expectedHours: 12,
      doneHours: 7,
      dismissed: false,
    });
    await testDb.settings.put({
      ...DEFAULT_SETTINGS,
      pinHash: 'some-hash',
      pinSalt: 'some-salt',
      securityQuestion: 'Question?',
      securityAnswerHash: 'ans-hash',
      securityAnswerSalt: 'ans-salt',
      teacherName: 'Teacher A',
      language: 'en',
      tourCompleted: true,
      lastBackupAt: '2026-12-15T10:00:00.000Z',
    });

    await eraseAllData(testDb);

    expect(await testDb.families.count()).toBe(0);
    expect(await testDb.students.count()).toBe(0);
    expect(await testDb.grades.count()).toBe(0);
    expect(await testDb.studentGrades.count()).toBe(0);
    expect(await testDb.gradePrices.count()).toBe(0);
    expect(await testDb.subjects.count()).toBe(0);
    expect(await testDb.sessions.count()).toBe(0);
    expect(await testDb.payments.count()).toBe(0);
    expect(await testDb.monthResults.count()).toBe(0);

    const resetSettings = await testDb.settings.get('default');
    expect(resetSettings).toEqual(DEFAULT_SETTINGS);
    expect(resetSettings?.pinHash).toBeUndefined();
    expect(resetSettings?.teacherName).toBeUndefined();
    expect(resetSettings?.tourCompleted).toBeUndefined();
  });

  it(
    'production build has no Load demo data button or demo seed data',
    async () => {
      const nodeEnv = (
        globalThis as unknown as {
          process?: { env?: Record<string, string | undefined> };
        }
      ).process?.env;
      const prevNodeEnv = nodeEnv?.NODE_ENV;
      if (nodeEnv) {
        nodeEnv.NODE_ENV = 'production';
      }
      let result;
      try {
        result = await build({
          mode: 'production',
          logLevel: 'silent',
          build: {
            write: false,
          },
        });
      } finally {
        if (nodeEnv) {
          nodeEnv.NODE_ENV = prevNodeEnv;
        }
      }

      const outputs = Array.isArray(result) ? result : [result];
      const jsChunks: string[] = [];
      for (const out of outputs) {
        if ('output' in out) {
          for (const item of out.output) {
            if (item.type === 'chunk') {
              jsChunks.push(item.code);
            }
          }
        }
      }

      expect(jsChunks.length).toBeGreaterThan(0);
      const bundleCode = jsChunks.join('\n');

      // Demo seed builder and Load demo data button are dead-code eliminated in production
      expect(bundleCode).not.toContain('demo-family-1');
      expect(bundleCode).not.toContain('demo-student-a');
      expect(bundleCode).not.toContain('demo-session-01');
      expect(bundleCode).not.toContain('("common.loadDemoData")');
    },
    30_000,
  );
});
