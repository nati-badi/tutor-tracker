// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../db/database';
import type {
  Family,
  Grade,
  GradePrice,
  Language,
  Payment,
  Session,
  Settings,
  Student,
  StudentGrade,
  Subject,
} from '../db/types';
import { I18nProvider } from '../i18n';
import { HomeScreen } from './HomeScreen';
import { HistoryScreen } from './HistoryScreen';
import { PeopleScreen } from './PeopleScreen';
import { LogSessionScreen } from './LogSessionScreen';
import { SettingsScreen } from './SettingsScreen';

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function setInputValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function findButtonByText(root: ParentNode, text: string): HTMLButtonElement {
  const buttons = Array.from(root.querySelectorAll('button'));
  const found = buttons.find((b) => (b.textContent ?? '').includes(text));
  if (!found) {
    throw new Error(`Button containing "${text}" not found`);
  }
  return found;
}

const BASE_SETTINGS: Settings = {
  ...DEFAULT_SETTINGS,
  language: 'en',
  theme: 'light',
  backupEveryDays: 7,
  lastBackupAt: '2026-12-20',
};

const GRADES: Grade[] = [
  { id: 'g-9', name: null, nameAm: '9ኛ ክፍል', nameEn: 'Grade 9', active: true },
];

const GRADE_PRICES: GradePrice[] = [
  { id: 'gp-1', gradeId: 'g-9', pricePerHour: 45000, fromDate: '2020-01-01' },
];

const SUBJECTS: Subject[] = [
  { id: 'sub-math', nameAm: 'ሂሳብ', nameEn: 'Maths', active: true },
];

const DEMO_FAMILY: Family = {
  id: 'fam-1',
  name: 'Demo Family',
  parentName: 'Parent A',
  parentPhone: '0911000001',
  dueRule: 'all',
  active: true,
};

const DEMO_STUDENT: Student = {
  id: 'stu-1',
  familyId: 'fam-1',
  name: 'Student A',
  monthStart: '2026-11-26',
  hoursPerWeek: 3,
  active: true,
};

const DEMO_STUDENT_GRADES: StudentGrade[] = [
  { id: 'sg-1', studentId: 'stu-1', gradeId: 'g-9', fromDate: '2020-01-01' },
];

const NO_BACKUP_REMINDER = {
  show: false as const,
  neverBackedUp: false as const,
  daysSinceBackup: 1,
};

describe('Polish states and accessibility', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('shows friendly empty states with next steps on Home (no data and no lessons), History, My students, and Recently deleted', async () => {
    const onGoToPeople = vi.fn();
    const onOpenLogSession = vi.fn();

    // 1. Home with no data
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <HomeScreen
            families={[]}
            students={[]}
            subjects={SUBJECTS}
            sessions={[]}
            payments={[]}
            monthResults={[]}
            repeatingStudentIds={new Set()}
            seeding={false}
            showDemoBanner={false}
            backupReminder={NO_BACKUP_REMINDER}
            onBackupNow={vi.fn().mockResolvedValue(undefined)}
            onDismissBackupReminder={vi.fn().mockResolvedValue(undefined)}
            onRemoveDemoData={vi.fn().mockResolvedValue(undefined)}
            onOpenLogSession={onOpenLogSession}
            onGoToPeople={onGoToPeople}
            onOpenAddPayment={vi.fn()}
            onOpenParentMessage={vi.fn()}
            onRepeatLastSession={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nProvider>,
      );
    });
    expect(container.textContent).toContain('No lessons or students yet');
    await act(async () => {
      findButtonByText(container, 'Add your first student').click();
    });
    expect(onGoToPeople).toHaveBeenCalledTimes(1);

    // 2. Home with students but no lessons
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <HomeScreen
            families={[DEMO_FAMILY]}
            students={[DEMO_STUDENT]}
            subjects={SUBJECTS}
            sessions={[]}
            payments={[]}
            monthResults={[]}
            repeatingStudentIds={new Set()}
            seeding={false}
            showDemoBanner={false}
            backupReminder={NO_BACKUP_REMINDER}
            onBackupNow={vi.fn().mockResolvedValue(undefined)}
            onDismissBackupReminder={vi.fn().mockResolvedValue(undefined)}
            onRemoveDemoData={vi.fn().mockResolvedValue(undefined)}
            onOpenLogSession={onOpenLogSession}
            onGoToPeople={onGoToPeople}
            onOpenAddPayment={vi.fn()}
            onOpenParentMessage={vi.fn()}
            onRepeatLastSession={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nProvider>,
      );
    });
    expect(container.textContent).toContain(
      'No lessons yet. Tap + to log your first one.',
    );

    // 3. History empty state
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <HistoryScreen
            families={[DEMO_FAMILY]}
            students={[DEMO_STUDENT]}
            sessions={[]}
            payments={[]}
            monthResults={[]}
            subjects={SUBJECTS}
            onOpenLogSession={onOpenLogSession}
            onEditSession={vi.fn()}
            onDeleteSession={vi.fn().mockResolvedValue(undefined)}
            onEditPayment={vi.fn()}
            onDeletePayment={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nProvider>,
      );
    });
    expect(container.textContent).toContain(
      'No lessons yet. Tap + to log your first one.',
    );

    // 4. My students empty state
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <PeopleScreen
            families={[]}
            students={[]}
            grades={GRADES}
            studentGrades={[]}
            sessions={[]}
            settings={BASE_SETTINGS}
            onSaveFamily={vi.fn().mockResolvedValue(undefined)}
            onToggleFamilyActive={vi.fn().mockResolvedValue(undefined)}
            onSaveStudent={vi.fn().mockResolvedValue(undefined)}
            onToggleStudentActive={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nProvider>,
      );
    });
    expect(container.textContent).toContain('No students yet');
    expect(container.textContent).toContain('Tap + Add');

    // 5. Recently deleted empty state inside Settings
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <SettingsScreen
            settings={BASE_SETTINGS}
            grades={GRADES}
            gradePrices={GRADE_PRICES}
            studentGrades={[]}
            subjects={SUBJECTS}
            families={[]}
            students={[]}
            sessions={[]}
            payments={[]}
            storageStatus="unsupported"
            seeding={false}
            onUpdateSettings={vi.fn().mockResolvedValue(undefined)}
            onAddGrade={vi.fn().mockResolvedValue(undefined)}
            onRenameGrade={vi.fn().mockResolvedValue(undefined)}
            onToggleGradeActive={vi.fn().mockResolvedValue(undefined)}
            onDeleteGrade={vi.fn().mockResolvedValue(undefined)}
            onSetGradePrice={vi.fn().mockResolvedValue(undefined)}
            onAddSubject={vi.fn().mockResolvedValue(undefined)}
            onRenameSubject={vi.fn().mockResolvedValue(undefined)}
            onToggleSubjectActive={vi.fn().mockResolvedValue(undefined)}
            onRestoreSession={vi.fn().mockResolvedValue(undefined)}
            onRestorePayment={vi.fn().mockResolvedValue(undefined)}
            onBackupNow={vi.fn().mockResolvedValue('downloaded')}
            onRestoreBackup={vi.fn().mockResolvedValue(undefined)}
            onEraseAllData={vi.fn().mockResolvedValue(undefined)}
            onLockNow={vi.fn()}
            onShowTour={vi.fn()}
          />
        </I18nProvider>,
      );
    });
    await act(async () => {
      findButtonByText(container, 'Backup').click();
    });
    expect(container.textContent).toContain('Nothing deleted recently');
    await act(async () => {
      findButtonByText(container, 'Recently deleted').click();
    });
    expect(container.textContent).toContain('Nothing deleted recently');
    expect(container.textContent).toContain('30 days');
  });

  it('keeps user input and shows a plain-word error with fix on failed save (never bare Something went wrong)', async () => {
    const quotaError = Object.assign(new Error('Storage full'), {
      name: 'QuotaExceededError',
    });
    const onSave = vi.fn().mockRejectedValue(quotaError);

    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <LogSessionScreen
            students={[DEMO_STUDENT]}
            subjects={SUBJECTS}
            sessions={[]}
            studentGrades={DEMO_STUDENT_GRADES}
            gradePrices={GRADE_PRICES}
            onSave={onSave}
            onCancel={vi.fn()}
          />
        </I18nProvider>,
      );
    });

    // Expand More details and type a note
    await act(async () => {
      findButtonByText(container, 'More details').click();
    });
    const noteInput = container.querySelector(
      'textarea',
    ) as HTMLTextAreaElement;
    expect(noteInput).toBeTruthy();
    await act(async () => {
      setInputValue(noteInput, 'Fractions chapter 3');
    });

    // Submit
    await act(async () => {
      findButtonByText(container, 'Save').click();
    });

    const alert = container.querySelector('[role="alert"]');
    expect(alert).toBeTruthy();
    expect(alert?.textContent).toContain('Phone storage is full');
    expect(alert?.textContent).not.toMatch(/^Something went wrong\.?$/i);
    // Typed note is still preserved
    expect(noteInput.value).toBe('Fractions chapter 3');
  });

  it('shows visible labels, Required/Optional markers, format examples, and inline validation on Add a student form', async () => {
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <PeopleScreen
            families={[]}
            students={[]}
            grades={GRADES}
            studentGrades={[]}
            sessions={[]}
            settings={BASE_SETTINGS}
            onSaveFamily={vi.fn().mockResolvedValue(undefined)}
            onToggleFamilyActive={vi.fn().mockResolvedValue(undefined)}
            onSaveStudent={vi.fn().mockResolvedValue(undefined)}
            onToggleStudentActive={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nProvider>,
      );
    });

    await act(async () => {
      findButtonByText(container, 'Add').click();
    });
    // If the picker sheet opens, choose "Add a student"
    const addStudentOpt = Array.from(document.body.querySelectorAll('button')).find(
      (b) => (b.textContent ?? '').includes('Add a student'),
    );
    if (addStudentOpt) {
      await act(async () => {
        addStudentOpt.click();
      });
    }

    // Step 1: required marker visible; More contains hours example
    expect(document.body.textContent).toContain('Required');
    await act(async () => {
      findButtonByText(document.body, 'More').click();
    });
    expect(document.body.textContent).toContain('Example: 3 or 2.5');

    // Fill student name and hours per week -> Step 2 (Parent or guardian phone example + validation)
    const nameInput = document.body.querySelector(
      'input[type="text"]',
    ) as HTMLInputElement;
    const hoursInput = document.body.querySelector(
      '#people-student-hours',
    ) as HTMLInputElement;
    expect(nameInput).toBeTruthy();
    expect(hoursInput).toBeTruthy();
    await act(async () => {
      setInputValue(nameInput, 'Student B');
      setInputValue(hoursInput, '3');
    });
    await act(async () => {
      findButtonByText(document.body, 'Next').click();
    });
    expect(document.body.textContent).toContain('Example: 0911000001');

    // Enter invalid phone -> inline validation
    const phoneInput = document.body.querySelector(
      'input[type="tel"]',
    ) as HTMLInputElement;
    expect(phoneInput).toBeTruthy();
    await act(async () => {
      setInputValue(phoneInput, '123');
    });
    await act(async () => {
      findButtonByText(document.body, 'Next').click();
    });
    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain(
      'valid Ethiopian phone number',
    );
  });

  it('shows non-colour text badges for Due and labelled Repeat button on Home', async () => {
    const dueStudent: Student = {
      ...DEMO_STUDENT,
      monthStart: '2026-11-20',
    };
    const sessions: Session[] = [
      {
        id: 's1',
        studentId: 'stu-1',
        date: '2026-11-25',
        hours: 6,
        subjectId: 'sub-math',
        pricePerHour: 45000,
        createdAt: '2026-11-25T10:00:00Z',
      },
      {
        id: 's2',
        studentId: 'stu-1',
        date: '2026-12-10',
        hours: 6,
        subjectId: 'sub-math',
        pricePerHour: 45000,
        createdAt: '2026-12-10T10:00:00Z',
      },
    ];
    const payments: Payment[] = [
      {
        id: 'p1',
        familyId: 'fam-1',
        date: '2026-12-15',
        amount: 200000,
        createdAt: '2026-12-15T10:00:00Z',
      },
    ];
    const monthResults = [
      {
        id: 'mr-1',
        studentId: 'stu-1',
        monthStart: '2026-11-20',
        monthEnd: '2026-12-17',
        expectedHours: 12,
        doneHours: 12,
        dismissed: false,
      },
    ];

    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <HomeScreen
            families={[DEMO_FAMILY]}
            students={[dueStudent]}
            subjects={SUBJECTS}
            sessions={sessions}
            payments={payments}
            monthResults={monthResults}
            repeatingStudentIds={new Set()}
            seeding={false}
            showDemoBanner={false}
            backupReminder={NO_BACKUP_REMINDER}
            onBackupNow={vi.fn().mockResolvedValue(undefined)}
            onDismissBackupReminder={vi.fn().mockResolvedValue(undefined)}
            onRemoveDemoData={vi.fn().mockResolvedValue(undefined)}
            onOpenLogSession={vi.fn()}
            onGoToPeople={vi.fn()}
            onOpenAddPayment={vi.fn()}
            onOpenParentMessage={vi.fn()}
            onRepeatLastSession={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nProvider>,
      );
    });

    // Non-colour text badge + icon is shown for Late alert
    expect(container.textContent).toContain('Late');
    const repeatBtn = findButtonByText(container, 'Repeat');
    expect(repeatBtn.getAttribute('aria-label')).toBeTruthy();
    expect(repeatBtn.getAttribute('title')).toBeTruthy();
  });

  it('shows the privacy line under Settings > Help in both English and Amharic', async () => {
    const renderSettings = async (lang: Language) => {
      await act(async () => {
        root.render(
          <I18nProvider lang={lang}>
            <SettingsScreen
              settings={{ ...BASE_SETTINGS, language: lang }}
              grades={GRADES}
              gradePrices={GRADE_PRICES}
              studentGrades={[]}
              subjects={SUBJECTS}
              families={[]}
              students={[]}
              sessions={[]}
              payments={[]}
              storageStatus="unsupported"
              seeding={false}
              onUpdateSettings={vi.fn().mockResolvedValue(undefined)}
              onAddGrade={vi.fn().mockResolvedValue(undefined)}
              onRenameGrade={vi.fn().mockResolvedValue(undefined)}
              onToggleGradeActive={vi.fn().mockResolvedValue(undefined)}
              onDeleteGrade={vi.fn().mockResolvedValue(undefined)}
              onSetGradePrice={vi.fn().mockResolvedValue(undefined)}
              onAddSubject={vi.fn().mockResolvedValue(undefined)}
              onRenameSubject={vi.fn().mockResolvedValue(undefined)}
              onToggleSubjectActive={vi.fn().mockResolvedValue(undefined)}
              onRestoreSession={vi.fn().mockResolvedValue(undefined)}
              onRestorePayment={vi.fn().mockResolvedValue(undefined)}
              onBackupNow={vi.fn().mockResolvedValue('downloaded')}
              onRestoreBackup={vi.fn().mockResolvedValue(undefined)}
              onEraseAllData={vi.fn().mockResolvedValue(undefined)}
              onLockNow={vi.fn()}
              onShowTour={vi.fn()}
            />
          </I18nProvider>,
        );
      });
    };

    await renderSettings('en');
    const helpBtn = container.querySelector(
      '[data-testid="settings-row-help"]',
    ) as HTMLButtonElement;
    await act(async () => {
      helpBtn.click();
    });
    const privacyEn = container.querySelector(
      '[data-testid="settings-privacy-card"]',
    );
    expect(privacyEn?.textContent).toContain(
      'Your data stays on this phone. Nothing is sent anywhere unless you share a backup.',
    );

    await renderSettings('am');
    const privacyAm = container.querySelector(
      '[data-testid="settings-privacy-card"]',
    );
    expect(privacyAm?.textContent).toContain(
      'መረጃዎ በዚህ ስልክ ላይ ብቻ ይቀመጣል።',
    );
  });
});
