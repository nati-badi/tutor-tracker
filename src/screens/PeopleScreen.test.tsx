// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../db/database';
import type { Family, Grade, Language, Student, StudentGrade } from '../db/types';
import { I18nProvider } from '../i18n';
import { PeopleScreen } from './PeopleScreen';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

describe('PeopleScreen (My students)', () => {
  let container: HTMLDivElement;
  let root: Root;

  const grades: Grade[] = [
    { id: 'grade-10', name: null, nameAm: 'ክፍል 10', nameEn: 'Grade 10', active: true },
    { id: 'grade-11', name: null, nameAm: 'ክፍል 11', nameEn: 'Grade 11', active: true },
  ];

  const baseFamilies: Family[] = [
    {
      id: 'fam-1',
      name: 'Demo Family',
      parentName: 'Parent A',
      parentPhone: '0911000001',
      dueRule: 'all',
      active: true,
    },
    {
      id: 'fam-2',
      name: 'Student C',
      parentName: 'Parent B',
      parentPhone: '0911000002',
      dueRule: 'all',
      active: true,
    },
  ];

  const baseStudents: Student[] = [
    {
      id: 'stu-a',
      familyId: 'fam-1',
      name: 'Student A',
      phone: '0922000001',
      monthStart: '2026-11-26',
      hoursPerWeek: 3,
      active: true,
    },
    {
      id: 'stu-b',
      familyId: 'fam-1',
      name: 'Student B',
      phone: '0922000002',
      monthStart: '2026-11-28',
      hoursPerWeek: 2.5,
      active: true,
    },
    {
      id: 'stu-c',
      familyId: 'fam-2',
      name: 'Student C',
      monthStart: '2026-12-01',
      hoursPerWeek: 3,
      active: true,
    },
  ];

  const baseStudentGrades: StudentGrade[] = [
    { id: 'sg-a', studentId: 'stu-a', gradeId: 'grade-11', fromDate: '2000-01-01' },
    { id: 'sg-b', studentId: 'stu-b', gradeId: 'grade-10', fromDate: '2000-01-01' },
    { id: 'sg-c', studentId: 'stu-c', gradeId: 'grade-10', fromDate: '2000-01-01' },
  ];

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

  async function renderPeople(options?: {
    lang?: Language;
    families?: Family[];
    students?: Student[];
  }) {
    const lang = options?.lang ?? 'en';
    const onSaveFamily = vi.fn().mockResolvedValue(undefined);
    const onToggleFamilyActive = vi.fn().mockResolvedValue(undefined);
    const onSaveStudent = vi.fn().mockResolvedValue(undefined);
    const onToggleStudentActive = vi.fn().mockResolvedValue(undefined);

    await act(async () => {
      root.render(
        <I18nProvider lang={lang}>
          <PeopleScreen
            families={options?.families ?? baseFamilies}
            students={options?.students ?? baseStudents}
            grades={grades}
            studentGrades={baseStudentGrades}
            sessions={[]}
            settings={{ ...DEFAULT_SETTINGS, language: lang }}
            onSaveFamily={onSaveFamily}
            onToggleFamilyActive={onToggleFamilyActive}
            onSaveStudent={onSaveStudent}
            onToggleStudentActive={onToggleStudentActive}
          />
        </I18nProvider>,
      );
    });

    return {
      onSaveFamily,
      onToggleFamilyActive,
      onSaveStudent,
      onToggleStudentActive,
    };
  }

  it('uses i18n screen title in both English and Amharic', async () => {
    await renderPeople({ lang: 'en' });
    expect(container.querySelector('h2')?.textContent).toBe('My students');

    await renderPeople({ lang: 'am' });
    expect(container.querySelector('h2')?.textContent).toBe('የእኔ ተማሪዎች');
  });

  it('shows student names only on the first view until a parent row is opened', async () => {
    await renderPeople({ lang: 'en' });

    const row1 = container.querySelector('[data-testid="parent-row-fam-1"]');
    const row2 = container.querySelector('[data-testid="parent-row-fam-2"]');
    expect(row1?.textContent).toBe('Student A, Student B');
    expect(row2?.textContent).toBe('Student C');

    // No parent phones, grades, contact buttons, or hours on first view
    expect(container.textContent).not.toContain('0911000001');
    expect(container.textContent).not.toContain('Grade 11');
    expect(container.textContent).not.toContain('WhatsApp');
    expect(container.textContent).not.toContain('hrs/week');

    // Tap parent row -> opens parent page with contact buttons and collapsed student cards
    await act(async () => {
      row1?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('Parent A');
    expect(container.textContent).toContain('0911000001');
    expect(container.textContent).toContain('Call');
    expect(container.textContent).toContain('WhatsApp');
    expect(container.textContent).toContain('Telegram');

    const cardA = container.querySelector('[data-testid="student-card-stu-a"]');
    const cardB = container.querySelector('[data-testid="student-card-stu-b"]');
    expect(cardA?.getAttribute('data-state')).toBe('closed');
    expect(cardB?.getAttribute('data-state')).toBe('closed');
    expect(cardA?.querySelector('button')?.textContent).toContain('Student A');
    expect(cardA?.querySelector('button')?.textContent).toContain('Grade 11');
  });

  it('allows only one student card to be open at a time', async () => {
    await renderPeople({ lang: 'en' });

    await act(async () => {
      container
        .querySelector('[data-testid="parent-row-fam-1"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const triggerA = container.querySelector(
      '[data-testid="student-card-stu-a"] > button',
    );
    const triggerB = container.querySelector(
      '[data-testid="student-card-stu-b"] > button',
    );

    // Open Student A
    await act(async () => {
      triggerA?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(triggerA?.getAttribute('aria-expanded')).toBe('true');
    expect(triggerB?.getAttribute('aria-expanded')).toBe('false');
    expect(
      container
        .querySelector('[data-testid="student-card-stu-a"]')
        ?.getAttribute('data-state'),
    ).toBe('open');
    expect(
      container
        .querySelector('[data-testid="student-card-stu-b"]')
        ?.getAttribute('data-state'),
    ).toBe('closed');

    // Open Student B -> Student A collapses automatically
    await act(async () => {
      triggerB?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(triggerA?.getAttribute('aria-expanded')).toBe('false');
    expect(triggerB?.getAttribute('aria-expanded')).toBe('true');
  });

  it('shows the Hidden chip only when there is at least one hidden student or family', async () => {
    // Nothing hidden -> chip is not rendered
    await renderPeople({ lang: 'en' });
    expect(
      container.querySelector('[data-testid="hidden-students-chip"]'),
    ).toBeNull();

    // One hidden student -> chip appears with count 1
    const withHiddenStudent = baseStudents.map((s) =>
      s.id === 'stu-b' ? { ...s, active: false } : s,
    );
    await renderPeople({ lang: 'en', students: withHiddenStudent });

    const chip = container.querySelector('[data-testid="hidden-students-chip"]');
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toBe('Hidden (1)');
    expect(
      container.querySelector('[data-testid="parent-row-fam-1"]')?.textContent,
    ).toBe('Student A');

    // Tapping Hidden (1) reveals the hidden student in the list
    await act(async () => {
      chip?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(
      container.querySelector('[data-testid="parent-row-fam-1"]')?.textContent,
    ).toBe('Student A, Student B');
  });

  it('uses Stepper for Add a student with optional fields under More and Add another student on final step', async () => {
    const spies = await renderPeople({ lang: 'en' });

    // Open + Add bottom sheet -> Add a student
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

    // Step 1: Student (name, grade, hours per week; optional fields under More closed by default)
    const step1 = container.querySelector('[data-testid="people-wizard-step1"]');
    expect(step1).not.toBeNull();
    const studentMore = container.querySelector('[data-testid="student-more-fields"]');
    expect(studentMore?.getAttribute('data-state')).toBe('closed');
    expect(Number(studentMore?.getAttribute('data-item-count'))).toBeGreaterThanOrEqual(3);
    const priceOverrideInput = container.querySelector('#people-student-price') as HTMLInputElement;
    expect(priceOverrideInput.type).toBe('text');
    expect(priceOverrideInput.getAttribute('inputmode')).toBe('decimal');
    expect(priceOverrideInput.placeholder).toBe('');

    const stuNameInput = container.querySelector('input[type="text"]') as HTMLInputElement;
    const stuHoursInput = container.querySelector('#people-student-hours') as HTMLInputElement;
    expect(stuHoursInput.value).toBe('');
    expect(stuHoursInput.getAttribute('inputmode')).toBe('decimal');
    expect(stuHoursInput.getAttribute('placeholder')).toBe('3');

    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    )?.set;
    await act(async () => {
      setter?.call(stuNameInput, 'Student A');
      stuNameInput.dispatchEvent(new Event('input', { bubbles: true }));
      stuNameInput.dispatchEvent(new Event('change', { bubbles: true }));
      setter?.call(stuHoursInput, '3');
      stuHoursInput.dispatchEvent(new Event('input', { bubbles: true }));
      stuHoursInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Next -> Step 2: Parent or guardian (optional Telegram shown directly, no More expander)
    await act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    const step2 = container.querySelector('[data-testid="people-wizard-step2"]');
    expect(step2).not.toBeNull();
    expect(container.querySelector('[data-testid="parent-more-fields"]')).toBeNull();
    expect(container.querySelector('[data-more-expander="true"]')).toBeNull();
    expect(container.querySelector('#people-wizard-parent-tg')).not.toBeNull();
    expect(step2?.textContent).toContain('(optional)');

    const phoneInput = container.querySelector('input[type="tel"]') as HTMLInputElement;
    await act(async () => {
      setter?.call(phoneInput, '0911000099');
      phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
      phoneInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Next -> saves family + student and advances to Step 3 offering "Add another student"
    await act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(spies.onSaveFamily).toHaveBeenCalledTimes(1);
    expect(spies.onSaveStudent).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="people-wizard-step3"]')).not.toBeNull();
    expect(
      container.querySelector('[data-testid="wizard-add-another-student"]')?.textContent,
    ).toContain('Add another student');
  });

  it('cannot save a student without hours per week', async () => {
    const spies = await renderPeople({ lang: 'en' });

    // Open Add menu -> Add a student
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

    const stuNameInput = container.querySelector('#people-student-name') as HTMLInputElement;
    const stuHoursInput = container.querySelector('#people-student-hours') as HTMLInputElement;
    expect(stuHoursInput.value).toBe('');

    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    )?.set;
    await act(async () => {
      setter?.call(stuNameInput, 'Student B');
      stuNameInput.dispatchEvent(new Event('input', { bubbles: true }));
      stuNameInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Attempting to submit without hours per week stays on Step 1 and never saves
    await act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[data-testid="people-wizard-step1"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="people-wizard-step2"]')).toBeNull();
    expect(spies.onSaveStudent).not.toHaveBeenCalled();
  });
});
