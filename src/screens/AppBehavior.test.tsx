// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RestoreBackupModal } from '../components/RestoreBackupModal';
import { BottomSheet } from '../components/ui/bottom-sheet';
import { DEFAULT_SETTINGS } from '../db/database';
import type {
  Family,
  Grade,
  GradePrice,
  Session,
  Student,
  StudentGrade,
  Subject,
} from '../db/types';
import { I18nProvider } from '../i18n';
import { appBackStack } from '../logic/backStack';
import { createBackupPayload } from '../logic/backup';
import { getTodayGregorian } from '../logic/dates';
import { generateSalt, hashSecret } from '../logic/security';
import { AddPaymentScreen } from './AddPaymentScreen';
import { HistoryScreen } from './HistoryScreen';
import { LogSessionScreen } from './LogSessionScreen';
import { PeopleScreen } from './PeopleScreen';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function setInputValue(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('App behavior fixes', () => {
  let container: HTMLDivElement;
  let root: Root;

  const family: Family = {
    id: 'fam-1',
    name: 'Demo Family',
    parentName: 'Parent A',
    parentPhone: '0911000001',
    dueRule: 'all',
    active: true,
  };

  const students: Student[] = [
    {
      id: 'stu-a',
      familyId: 'fam-1',
      name: 'Student A',
      monthStart: '2026-11-26',
      hoursPerWeek: 3,
      active: true,
    },
    {
      id: 'stu-b',
      familyId: 'fam-1',
      name: 'Student B',
      monthStart: '2026-11-28',
      hoursPerWeek: 3,
      active: true,
    },
  ];

  const grades: Grade[] = [
    { id: 'grade-10', name: null, nameAm: 'ክፍል 10', nameEn: 'Grade 10', active: true },
    { id: 'grade-11', name: null, nameAm: 'ክፍል 11', nameEn: 'Grade 11', active: true },
  ];

  const studentGrades: StudentGrade[] = [
    { id: 'sg-a', studentId: 'stu-a', gradeId: 'grade-11', fromDate: '2000-01-01' },
    { id: 'sg-b', studentId: 'stu-b', gradeId: 'grade-10', fromDate: '2000-01-01' },
  ];

  const gradePrices: GradePrice[] = [
    { id: 'gp-10', gradeId: 'grade-10', fromDate: '2000-01-01', pricePerHour: 45000 },
    { id: 'gp-11', gradeId: 'grade-11', fromDate: '2000-01-01', pricePerHour: 47500 },
  ];

  const subjects: Subject[] = [
    { id: 'subj-math', nameAm: 'ማትስ', nameEn: 'Math', active: true },
  ];

  beforeEach(() => {
    appBackStack.reset();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    appBackStack.reset();
  });

  it('a fast double tap on Log a session Save button saves once only and disables while saving', async () => {
    let resolveSave: (() => void) | null = null;
    const onSave = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    );

    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <LogSessionScreen
            students={students}
            subjects={subjects}
            studentGrades={studentGrades}
            gradePrices={gradePrices}
            sessions={[]}
            onSave={onSave}
            onCancel={vi.fn()}
          />
        </I18nProvider>,
      );
    });

    const saveBtn = container.querySelector(
      '[data-testid="log-session-save-button"]',
    ) as HTMLButtonElement;
    expect(saveBtn).not.toBeNull();
    expect(saveBtn.disabled).toBe(false);

    // Sticky save bar exists for keyboard visibility
    expect(
      container.querySelector('[data-testid="log-session-save-bar"]')?.className,
    ).toContain('sticky');

    // Fast double tap in the same tick before the first save resolves
    await act(async () => {
      saveBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      saveBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(saveBtn.disabled).toBe(true);

    // Finish save -> button re-enables
    await act(async () => {
      resolveSave?.();
    });
    expect(saveBtn.disabled).toBe(false);
  });

  it('a fast double tap on Add a payment Save button saves once only and uses numeric inputMode', async () => {
    let resolveSave: (() => void) | null = null;
    const onSave = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    );

    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <AddPaymentScreen
            families={[family]}
            students={students}
            sessions={[]}
            payments={[]}
            onSave={onSave}
            onCancel={vi.fn()}
          />
        </I18nProvider>,
      );
    });

    const amountInput = container.querySelector(
      'input[type="number"]',
    ) as HTMLInputElement;
    expect(amountInput.getAttribute('inputmode')).toBe('numeric');
    expect(
      container.querySelector('[data-testid="add-payment-save-bar"]')?.className,
    ).toContain('sticky');

    await act(async () => {
      setInputValue(amountInput, '500');
    });

    const saveBtn = container.querySelector(
      '[data-testid="add-payment-save-button"]',
    ) as HTMLButtonElement;

    await act(async () => {
      saveBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      saveBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(saveBtn.disabled).toBe(true);

    await act(async () => {
      resolveSave?.();
    });
    expect(saveBtn.disabled).toBe(false);
  });

  it('Back closes an open BottomSheet and does not leave the app', async () => {
    const pushStateSpy = vi.spyOn(window.history, 'pushState');
    let isOpen = true;
    const onOpenChange = vi.fn((next: boolean) => {
      isOpen = next;
    });

    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <BottomSheet
            open={isOpen}
            onOpenChange={onOpenChange}
            title="Test sheet"
            data-testid="test-back-sheet"
          >
            <div>Sheet body</div>
          </BottomSheet>
        </I18nProvider>,
      );
    });

    expect(document.querySelector('[data-testid="test-back-sheet"]')).not.toBeNull();
    expect(pushStateSpy).toHaveBeenCalled();
    expect(appBackStack.getDepth()).toBe(1);

    // Simulate Android Back button (popstate)
    await act(async () => {
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    });

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(appBackStack.getDepth()).toBe(0);

    // Re-render closed
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <BottomSheet
            open={false}
            onOpenChange={onOpenChange}
            title="Test sheet"
            data-testid="test-back-sheet"
          >
            <div>Sheet body</div>
          </BottomSheet>
        </I18nProvider>,
      );
    });

    expect(document.querySelector('[data-testid="test-back-sheet"]')).toBeNull();
    pushStateSpy.mockRestore();
  });

  it('Back closes an expanded student card and steps back through Stepper steps in PeopleScreen', async () => {
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <PeopleScreen
            families={[family]}
            students={students}
            grades={grades}
            studentGrades={studentGrades}
            sessions={[]}
            settings={{ ...DEFAULT_SETTINGS, language: 'en' }}
            onSaveFamily={vi.fn().mockResolvedValue(undefined)}
            onToggleFamilyActive={vi.fn().mockResolvedValue(undefined)}
            onSaveStudent={vi.fn().mockResolvedValue(undefined)}
            onToggleStudentActive={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nProvider>,
      );
    });

    // Main tab with nothing open -> stack depth is 0
    expect(appBackStack.getDepth()).toBe(0);

    // Open parent detail -> depth 1
    await act(async () => {
      container
        .querySelector('[data-testid="parent-row-fam-1"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(appBackStack.getDepth()).toBe(1);

    // Expand Student A card -> depth 2
    await act(async () => {
      container
        .querySelector('[data-testid="student-card-stu-a"] > button')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(
      container
        .querySelector('[data-testid="student-card-stu-a"]')
        ?.getAttribute('data-state'),
    ).toBe('open');
    expect(appBackStack.getDepth()).toBe(2);

    // First Back -> collapses student card only, stays on parent detail
    await act(async () => {
      window.dispatchEvent(new PopStateEvent('popstate', { state: { __ttBackDepth: 1 } }));
    });
    expect(
      container
        .querySelector('[data-testid="student-card-stu-a"]')
        ?.getAttribute('data-state'),
    ).toBe('closed');
    expect(appBackStack.getDepth()).toBe(1);

    // Second Back -> returns to People list
    await act(async () => {
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    });
    expect(container.querySelector('[data-testid="parent-row-fam-1"]')).not.toBeNull();
    expect(appBackStack.getDepth()).toBe(0);

    // Open + Add sheet -> Add a student (Stepper Step 1)
    await act(async () => {
      container
        .querySelector('[data-testid="people-add-button"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      document
        .querySelector('[data-testid="add-student-option"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="people-wizard-step1"]')).not.toBeNull();

    // Check inputMode for hours (decimal)
    const hoursInput = container.querySelector('input[type="number"]') as HTMLInputElement;
    expect(hoursInput.getAttribute('inputmode')).toBe('decimal');

    // Fill student name and hours per week and advance to Step 2
    const nameInput = container.querySelector('input[type="text"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(nameInput, 'Student B');
      setInputValue(hoursInput, '3');
    });
    await act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[data-testid="people-wizard-step2"]')).not.toBeNull();

    // Check inputMode for phone (numeric)
    const phoneInput = container.querySelector('input[type="tel"]') as HTMLInputElement;
    expect(phoneInput.getAttribute('inputmode')).toBe('numeric');

    // Back from Step 2 -> returns to Step 1
    await act(async () => {
      window.dispatchEvent(new PopStateEvent('popstate', { state: { __ttBackDepth: 1 } }));
    });
    expect(container.querySelector('[data-testid="people-wizard-step1"]')).not.toBeNull();

    // Back from Step 1 -> returns to People list
    await act(async () => {
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    });
    expect(container.querySelector('[data-testid="parent-row-fam-1"]')).not.toBeNull();
    expect(appBackStack.getDepth()).toBe(0);
  });

  it('Restore without the correct PIN changes nothing and only restores with the right PIN', async () => {
    const salt = generateSalt();
    const pinHash = await hashSecret('2468', salt);
    const onConfirmRestore = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    const backup = createBackupPayload({
      families: [family],
      students,
      grades,
      studentGrades,
      gradePrices,
      subjects,
      sessions: [],
      payments: [],
      monthResults: [],
      settings: DEFAULT_SETTINGS,
    });
    const backupJson = JSON.stringify(backup);
    const file = new File([backupJson], 'tutor-tracker-backup.txt', {
      type: 'text/plain',
    });

    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <RestoreBackupModal
            settings={{ pinHash, pinSalt: salt }}
            onConfirmRestore={onConfirmRestore}
            onClose={onClose}
          />
        </I18nProvider>,
      );
    });

    // Pick backup file
    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    Object.defineProperty(fileInput, 'files', {
      value: [file],
      configurable: true,
    });
    await act(async () => {
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Click Next to go to PIN step
    const continueBtn = document.querySelector(
      '[data-testid="restore-continue-button"]',
    ) as HTMLButtonElement;
    expect(continueBtn.disabled).toBe(false);
    await act(async () => {
      continueBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // PIN input appears with inputMode="numeric"
    const pinInput = document.querySelector(
      '[data-testid="restore-pin-input"]',
    ) as HTMLInputElement;
    expect(pinInput).not.toBeNull();
    expect(pinInput.getAttribute('inputmode')).toBe('numeric');

    // Enter wrong PIN -> does NOT call onConfirmRestore and shows error
    await act(async () => {
      setInputValue(pinInput, '9999');
    });
    await act(async () => {
      pinInput
        .closest('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(
        document.querySelector('[data-testid="restore-pin-error"]'),
      ).not.toBeNull();
    });
    expect(onConfirmRestore).not.toHaveBeenCalled();

    // Enter correct PIN -> calls onConfirmRestore once
    await act(async () => {
      setInputValue(pinInput, '2468');
    });
    await act(async () => {
      pinInput
        .closest('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(onConfirmRestore).toHaveBeenCalledTimes(1);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('History paging shows 30 rows then loads more while summary and filter use all data', async () => {
    const today = getTodayGregorian();
    // 75 sessions: 50 for Student A (1 hr each = 475 Birr), 25 for Student B (1 hr each = 450 Birr)
    const manySessions: Session[] = Array.from({ length: 75 }, (_, i) => {
      const isStudentA = i < 50;
      return {
        id: `ses-${String(i + 1).padStart(3, '0')}`,
        studentId: isStudentA ? 'stu-a' : 'stu-b',
        date: today,
        subjectId: 'subj-math',
        hours: 1,
        pricePerHour: isStudentA ? 47500 : 45000,
        createdAt: `2026-12-10T10:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}Z`,
      };
    });

    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <HistoryScreen
            families={[family]}
            students={students}
            subjects={subjects}
            sessions={manySessions}
            payments={[]}
            monthResults={[]}
            onEditSession={vi.fn()}
            onDeleteSession={vi.fn().mockResolvedValue(undefined)}
            onEditPayment={vi.fn()}
            onDeletePayment={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nProvider>,
      );
    });

    // Initially renders 30 rows only
    expect(container.querySelectorAll('article').length).toBe(30);
    const showMoreBtn = container.querySelector(
      '[data-testid="history-show-more"]',
    ) as HTMLButtonElement;
    expect(showMoreBtn).not.toBeNull();
    expect(showMoreBtn.textContent).toContain('Show more (30)');

    // Month summary uses ALL 75 sessions (75 hrs)
    const monthSummary = container.querySelector(
      '[data-testid="history-month-summary"]',
    );
    expect(monthSummary?.textContent).toContain('75 hrs');

    // Click Show more -> 60 rows
    await act(async () => {
      showMoreBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelectorAll('article').length).toBe(60);
    expect(
      container.querySelector('[data-testid="history-show-more"]')?.textContent,
    ).toContain('Show more (15)');

    // Click Show more again -> all 75 rows, Show more disappears
    await act(async () => {
      container
        .querySelector('[data-testid="history-show-more"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelectorAll('article').length).toBe(75);
    expect(container.querySelector('[data-testid="history-show-more"]')).toBeNull();

    // Filter to Student B -> uses all data (25 rows total, no Show more needed)
    await act(async () => {
      container
        .querySelector('[data-testid="history-filter-chip"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const filterSheet = document.querySelector(
      '[data-testid="history-filter-sheet"]',
    )!;
    const stuBBtn = Array.from(filterSheet.querySelectorAll('button')).find(
      (b) => b.textContent === 'Student B',
    );
    await act(async () => {
      stuBBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelectorAll('article').length).toBe(25);
    expect(container.querySelector('[data-testid="history-show-more"]')).toBeNull();
  });
});
