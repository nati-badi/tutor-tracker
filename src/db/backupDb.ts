import type { BackupPayload } from '../logic/backup';
import { getBackupFileName } from '../logic/backup';
import { DEFAULT_SETTINGS, db, type TutorTrackerDB } from './database';
import type { Settings } from './types';

export async function restoreBackupInTransaction(
  payload: BackupPayload,
  database: TutorTrackerDB = db,
): Promise<void> {
  const {
    families,
    students,
    grades,
    studentGrades,
    gradePrices,
    subjects,
    sessions,
    payments,
    monthResults,
    settings: restoredSettings,
  } = payload.data;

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
      const currentSettings = await database.settings.get('default');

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

      await Promise.all([
        families.length > 0 ? database.families.bulkPut(families) : Promise.resolve(),
        students.length > 0 ? database.students.bulkPut(students) : Promise.resolve(),
        grades.length > 0 ? database.grades.bulkPut(grades) : Promise.resolve(),
        studentGrades.length > 0
          ? database.studentGrades.bulkPut(studentGrades)
          : Promise.resolve(),
        gradePrices.length > 0
          ? database.gradePrices.bulkPut(gradePrices)
          : Promise.resolve(),
        subjects.length > 0 ? database.subjects.bulkPut(subjects) : Promise.resolve(),
        sessions.length > 0 ? database.sessions.bulkPut(sessions) : Promise.resolve(),
        payments.length > 0 ? database.payments.bulkPut(payments) : Promise.resolve(),
        monthResults.length > 0
          ? database.monthResults.bulkPut(monthResults)
          : Promise.resolve(),
      ]);

      const mergedSettings: Settings = {
        ...DEFAULT_SETTINGS,
        ...(restoredSettings ?? {}),
        id: 'default',
        pinHash: currentSettings?.pinHash,
        pinSalt: currentSettings?.pinSalt,
        failedPinAttempts: currentSettings?.failedPinAttempts ?? 0,
        pinLockedUntil: currentSettings?.pinLockedUntil,
        securityQuestion: currentSettings?.securityQuestion,
        securityAnswerHash: currentSettings?.securityAnswerHash,
        securityAnswerSalt: currentSettings?.securityAnswerSalt,
        lastBackupAt: currentSettings?.lastBackupAt,
      };
      await database.settings.put(mergedSettings);
    },
  );
}

export async function eraseAllData(
  database: TutorTrackerDB = db,
): Promise<void> {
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
        database.settings.clear(),
      ]);
      await database.settings.put({ ...DEFAULT_SETTINGS });
    },
  );
}

export async function exportBackupFile(
  payload: BackupPayload,
  todayGregorian: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const filename = getBackupFileName(todayGregorian);
  const content = JSON.stringify(payload, null, 2);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const file = new File([blob], filename, { type: 'text/plain' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: 'Tutor Tracker Backup',
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to download if share failed for another reason
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
