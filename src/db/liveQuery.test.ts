import 'fake-indexeddb/auto';
import { liveQuery } from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TutorTrackerDB } from './database';
import type { GradePrice, Session, Student, StudentGrade } from './types';
import { resolveSessionPrice } from '../logic/money';
import {
  INITIAL_PRICE_FROM_DATE,
  buildGradePriceSave,
} from '../logic/settingsRules';

function waitForEmission<T>(
  observable: ReturnType<typeof liveQuery<T>>,
  predicate: (value: T) => boolean,
  timeoutMs = 2000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      sub.unsubscribe();
      reject(new Error('Timed out waiting for liveQuery emission'));
    }, timeoutMs);

    const sub = observable.subscribe({
      next: (val) => {
        if (predicate(val)) {
          clearTimeout(timer);
          sub.unsubscribe();
          resolve(val);
        }
      },
      error: (err) => {
        clearTimeout(timer);
        sub.unsubscribe();
        reject(err);
      },
    });
  });
}

describe('Dexie liveQuery and price-change rules', () => {
  let testDb: TutorTrackerDB;

  beforeEach(() => {
    testDb = new TutorTrackerDB(`TutorTrackerTest_${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('updates a live query automatically after a write', async () => {
    const emissions: Session[][] = [];
    const observable = liveQuery(() => testDb.sessions.toArray());

    const gotInitial = new Promise<void>((resolve) => {
      const sub = observable.subscribe({
        next: (rows) => {
          emissions.push(rows);
          if (emissions.length === 1) {
            resolve();
          }
        },
      });
      // Keep subscription open for the next assertion via outer promise
      setTimeout(() => sub.unsubscribe(), 1500);
    });

    await gotInitial;
    expect(emissions[0]).toEqual([]);

    const waitForNewRow = waitForEmission(
      observable,
      (rows) => rows.length === 1 && rows[0].id === 'session-live-1',
    );

    await testDb.sessions.add({
      id: 'session-live-1',
      studentId: 'student-a',
      date: '2026-12-21',
      subjectId: 'sub-math',
      hours: 1,
      pricePerHour: 47500,
      createdAt: '2026-12-21T08:00:00.000Z',
    });

    const updated = await waitForNewRow;
    expect(updated).toHaveLength(1);
    expect(updated[0].pricePerHour).toBe(47500);

    // Updating the record also pushes a fresh liveQuery emission
    const waitForEdit = waitForEmission(
      observable,
      (rows) => rows.length === 1 && rows[0].hours === 1.5,
    );
    await testDb.sessions.update('session-live-1', { hours: 1.5 });
    const afterEdit = await waitForEdit;
    expect(afterEdit[0].hours).toBe(1.5);
  });

  it('changing a grade price or student priceOverride changes the next new session only', async () => {
    const student: Student = {
      id: 'student-a',
      familyId: 'demo-family',
      name: 'Student A',
      monthStart: '2026-12-01',
      cycleHours: 12,
      monthDays: 30,
      expectedHours: 12,
      active: true,
    };
    const studentGrade: StudentGrade = {
      id: 'sg-1',
      studentId: 'student-a',
      gradeId: 'grade-11',
      fromDate: INITIAL_PRICE_FROM_DATE,
    };
    const initialPrice: GradePrice = {
      id: 'gp-11-init',
      gradeId: 'grade-11',
      fromDate: INITIAL_PRICE_FROM_DATE,
      pricePerHour: 47500, // 475 Birr
    };

    await testDb.students.put(student);
    await testDb.studentGrades.put(studentGrade);
    await testDb.gradePrices.put(initialPrice);

    // Log an old session on 2026-12-10 at 475 Birr/hr
    const oldPrice = resolveSessionPrice({
      student,
      studentGrades: await testDb.studentGrades.toArray(),
      gradePrices: await testDb.gradePrices.toArray(),
      date: '2026-12-10',
    });
    expect(oldPrice).toBe(47500);

    await testDb.sessions.put({
      id: 'session-old',
      studentId: student.id,
      date: '2026-12-10',
      subjectId: 'sub-math',
      hours: 1,
      pricePerHour: oldPrice!,
      createdAt: '2026-12-10T10:00:00.000Z',
    });

    // Change Grade 11 price to 500 Birr/hr from today (2026-12-21)
    const updatedPriceRow = buildGradePriceSave({
      gradeId: 'grade-11',
      pricePerHourSantim: 50000,
      existingGradePrices: await testDb.gradePrices.toArray(),
      todayGregorian: '2026-12-21',
      createId: () => 'gp-11-new',
    });
    await testDb.gradePrices.put(updatedPriceRow);

    // Next new session today gets 500 Birr/hr
    const newPrice = resolveSessionPrice({
      student,
      studentGrades: await testDb.studentGrades.toArray(),
      gradePrices: await testDb.gradePrices.toArray(),
      date: '2026-12-21',
    });
    expect(newPrice).toBe(50000);

    await testDb.sessions.put({
      id: 'session-new',
      studentId: student.id,
      date: '2026-12-21',
      subjectId: 'sub-math',
      hours: 1,
      pricePerHour: newPrice!,
      createdAt: '2026-12-21T10:00:00.000Z',
    });

    // Old session keeps its saved 475 Birr/hr; new session has 500 Birr/hr
    const savedOld = await testDb.sessions.get('session-old');
    const savedNew = await testDb.sessions.get('session-new');
    expect(savedOld?.pricePerHour).toBe(47500);
    expect(savedNew?.pricePerHour).toBe(50000);

    // Changing student priceOverride to 550 Birr/hr also affects only the next new session
    await testDb.students.update(student.id, { priceOverride: 55000 });
    const updatedStudent = (await testDb.students.get(student.id))!;
    const overridePrice = resolveSessionPrice({
      student: updatedStudent,
      studentGrades: await testDb.studentGrades.toArray(),
      gradePrices: await testDb.gradePrices.toArray(),
      date: '2026-12-21',
    });
    expect(overridePrice).toBe(55000);

    // Previously saved sessions remain untouched
    expect((await testDb.sessions.get('session-old'))?.pricePerHour).toBe(47500);
    expect((await testDb.sessions.get('session-new'))?.pricePerHour).toBe(50000);
  });
});
