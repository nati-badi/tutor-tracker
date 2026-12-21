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
  Subject,
} from '../db/types';
import { I18nProvider } from '../i18n';
import { getTodayGregorian } from '../logic/dates';
import { generateSalt, hashSecret } from '../logic/security';
import { SettingsScreen } from './SettingsScreen';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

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

describe('SettingsScreen', () => {
  let container: HTMLDivElement;
  let root: Root;

  const grades: Grade[] = [
    { id: 'grade-10', name: null, nameAm: 'ክፍል 10', nameEn: 'Grade 10', active: true },
    { id: 'grade-11', name: null, nameAm: 'ክፍል 11', nameEn: 'Grade 11', active: true },
  ];

  const gradePrices: GradePrice[] = [
    { id: 'gp-10', gradeId: 'grade-10', fromDate: '2000-01-01', pricePerHour: 45000 },
    { id: 'gp-11', gradeId: 'grade-11', fromDate: '2000-01-01', pricePerHour: 47500 },
  ];

  const subjects: Subject[] = [
    { id: 'subj-math', nameAm: 'ማትስ', nameEn: 'Math', active: true },
    { id: 'subj-phys', nameAm: 'ፊዚክስ', nameEn: 'Physics', active: true },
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

  async function renderSettings(options?: {
    lang?: Language;
    settingsOverride?: Partial<Settings>;
    grades?: Grade[];
    subjects?: Subject[];
    families?: Family[];
    students?: Student[];
    sessions?: Session[];
    payments?: Payment[];
  }) {
    const lang = options?.lang ?? 'en';
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      language: lang,
      ...options?.settingsOverride,
    };

    const spies = {
      onAddGrade: vi.fn().mockResolvedValue(undefined),
      onRenameGrade: vi.fn().mockResolvedValue(undefined),
      onToggleGradeActive: vi.fn().mockResolvedValue(undefined),
      onDeleteGrade: vi.fn().mockResolvedValue(undefined),
      onSetGradePrice: vi.fn().mockResolvedValue(undefined),
      onAddSubject: vi.fn().mockResolvedValue(undefined),
      onRenameSubject: vi.fn().mockResolvedValue(undefined),
      onToggleSubjectActive: vi.fn().mockResolvedValue(undefined),
      onUpdateSettings: vi.fn().mockResolvedValue(undefined),
      onBackupNow: vi.fn().mockResolvedValue('shared' as const),
      onRestoreBackup: vi.fn().mockResolvedValue(undefined),
      onRestoreSession: vi.fn().mockResolvedValue(undefined),
      onRestorePayment: vi.fn().mockResolvedValue(undefined),
      onEraseAllData: vi.fn().mockResolvedValue(undefined),
      onLockNow: vi.fn(),
      onShowTour: vi.fn(),
    };

    await act(async () => {
      root.render(
        <I18nProvider lang={lang}>
          <SettingsScreen
            families={options?.families ?? []}
            students={options?.students ?? []}
            grades={options?.grades ?? grades}
            gradePrices={gradePrices}
            studentGrades={[]}
            sessions={options?.sessions ?? []}
            payments={options?.payments ?? []}
            subjects={options?.subjects ?? subjects}
            settings={settings}
            storageStatus="protected"
            seeding={false}
            {...spies}
          />
        </I18nProvider>,
      );
    });

    return spies;
  }

  it('shows the 7 summary rows and a separate red Danger zone row on the first view', async () => {
    await renderSettings({ lang: 'en' });

    expect(container.querySelector('h2')?.textContent).toBe('Settings');

    const rowIds = [
      'profile',
      'security',
      'prices_and_grades',
      'subjects',
      'backup_and_data',
      'appearance',
      'help',
    ];
    for (const id of rowIds) {
      expect(
        container.querySelector(`[data-testid="settings-row-${id}"]`),
      ).not.toBeNull();
    }

    expect(
      container.querySelector('[data-testid="settings-row-profile"]')?.textContent,
    ).toContain('English');
    expect(
      container.querySelector('[data-testid="settings-row-security"]')?.textContent,
    ).toContain('5 minutes');
    expect(
      container.querySelector('[data-testid="settings-row-appearance"]')?.textContent,
    ).toContain('Auto');

    const dangerRow = container.querySelector(
      '[data-testid="settings-row-danger-erase"]',
    );
    expect(dangerRow).not.toBeNull();
    expect(dangerRow?.textContent).toContain('Erase all data');

    await renderSettings({ lang: 'am' });
    expect(container.querySelector('h2')?.textContent).toBe('ቅንብር');
  });

  it('saves Profile settings (name, language, and payment note shown directly without More)', async () => {
    const spies = await renderSettings({ lang: 'en' });

    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-profile"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const nameInput = container.querySelector('input[type="text"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(nameInput, 'Teacher A');
    });

    const amButton = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'አማርኛ',
    );
    await act(async () => {
      amButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const profileForm = container.querySelector('form');
    await act(async () => {
      profileForm?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(spies.onUpdateSettings).toHaveBeenCalledWith({
      teacherName: 'Teacher A',
      language: 'am',
    });

    // No "More options" expander on Profile — payment note is directly visible
    expect(container.querySelector('[data-more-expander="true"]')).toBeNull();

    const noteArea = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(noteArea).not.toBeNull();
    await act(async () => {
      setInputValue(noteArea, 'Bank transfer');
    });

    const forms = container.querySelectorAll('form');
    await act(async () => {
      forms[1]?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(spies.onUpdateSettings).toHaveBeenCalledWith({
      paymentNote: 'Bank transfer',
    });
  });

  it('organises Security into 3 rows that each open a focused sheet', async () => {
    const salt = generateSalt();
    const pinHash = await hashSecret('1234', salt);
    const spies = await renderSettings({
      lang: 'en',
      settingsOverride: { pinHash, pinSalt: salt },
    });

    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-security"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const pinRow = container.querySelector('[data-testid="security-row-pin"]');
    const lockRow = container.querySelector('[data-testid="security-row-lock-after"]');
    const qRow = container.querySelector('[data-testid="security-row-question"]');

    expect(pinRow?.textContent).toContain('PIN');
    expect(pinRow?.textContent).toContain('Change');
    expect(lockRow?.textContent).toContain('Lock the app');
    expect(lockRow?.textContent).toContain('5 minutes');
    expect(qRow?.textContent).toContain('Security question');
    expect(qRow?.textContent).toContain('Change');

    // 1. Change PIN via sheet (asks for old PIN first, all password inputs)
    await act(async () => {
      pinRow?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const pinSheet = document.querySelector('[data-testid="security-pin-sheet"]')!;
    expect(pinSheet).not.toBeNull();
    const pinInputs = pinSheet.querySelectorAll('input[type="password"]');
    expect(pinInputs.length).toBe(3);
    await act(async () => {
      setInputValue(pinInputs[0] as HTMLInputElement, '1234');
      setInputValue(pinInputs[1] as HTMLInputElement, '5678');
      setInputValue(pinInputs[2] as HTMLInputElement, '5678');
    });
    await act(async () => {
      pinSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await vi.waitFor(() => {
        expect(spies.onUpdateSettings).toHaveBeenCalledWith(
          expect.objectContaining({
            pinHash: expect.any(String),
            pinSalt: expect.any(String),
          }),
        );
      });
    });

    // 2. Lock timing via sheet
    await act(async () => {
      lockRow?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const lockSheet = document.querySelector('[data-testid="security-lock-sheet"]')!;
    const lock15Btn = Array.from(lockSheet.querySelectorAll('button')).find(
      (b) => b.textContent === 'After 15 minutes',
    );
    await act(async () => {
      lock15Btn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      lockSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onUpdateSettings).toHaveBeenCalledWith({ lockAfterMinutes: 15 });

    // 3. Security question via sheet (answer input is password so never shown)
    await act(async () => {
      qRow?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const qSheet = document.querySelector('[data-testid="security-question-sheet"]')!;
    const qPassInputs = qSheet.querySelectorAll('input[type="password"]');
    expect(qPassInputs.length).toBe(2);
    await act(async () => {
      setInputValue(qPassInputs[0] as HTMLInputElement, '1234');
      setInputValue(qPassInputs[1] as HTMLInputElement, 'Sample Answer');
    });
    await act(async () => {
      qSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await vi.waitFor(() => {
        expect(spies.onUpdateSettings).toHaveBeenCalledWith(
          expect.objectContaining({
            securityQuestion: expect.any(String),
            securityAnswerHash: expect.any(String),
            securityAnswerSalt: expect.any(String),
          }),
        );
      });
    });

    // Lock now button works
    const lockNowBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Lock now'),
    );
    await act(async () => {
      lockNowBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(spies.onLockNow).toHaveBeenCalledTimes(1);
  });

  it('uses sheets and Hidden (n) chips for Prices and grades and Subjects', async () => {
    const gradesWithHidden: Grade[] = [
      ...grades,
      { id: 'grade-8', name: null, nameAm: 'ክፍል 8', nameEn: 'Grade 8', active: false },
    ];
    const subjectsWithHidden: Subject[] = [
      ...subjects,
      { id: 'subj-chem', name: null, nameAm: 'ኬሚስትሪ', nameEn: 'Chemistry', active: false },
    ];

    const spies = await renderSettings({
      lang: 'en',
      grades: gradesWithHidden,
      subjects: subjectsWithHidden,
    });

    // 1. Prices and grades
    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-prices_and_grades"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // Visible grade rows show name and price; hidden grade behind Hidden (1) chip
    const grade10Row = container.querySelector('[data-testid="grade-row-grade-10"]');
    expect(grade10Row?.textContent).toContain('Grade 10');
    expect(grade10Row?.textContent).toContain('450 Birr');
    expect(container.querySelector('[data-testid="grade-row-grade-8"]')).toBeNull();
    const hiddenGradesChip = container.querySelector('[data-testid="hidden-grades-chip"]');
    expect(hiddenGradesChip?.textContent).toBe('Hidden (1)');

    // Tapping Grade 10 opens sheet with Name, Price, and a small Hide button (no expander)
    await act(async () => {
      grade10Row?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const editGradeSheet = document.querySelector('[data-testid="edit-grade-sheet"]')!;
    const priceInput = editGradeSheet.querySelector('#settings-edit-grade-price') as HTMLInputElement;
    expect(priceInput.value).toBe('450');
    expect(priceInput.type).toBe('text');
    expect(priceInput.getAttribute('inputmode')).toBe('decimal');
    expect(priceInput.placeholder).toBe('');
    expect(editGradeSheet.querySelector('[data-testid="edit-grade-more"]')).toBeNull();
    expect(editGradeSheet.querySelector('[data-more-expander="true"]')).toBeNull();
    expect(editGradeSheet.querySelector('[data-testid="edit-grade-hide-button"]')?.textContent).toBe('Hide');

    await act(async () => {
      setInputValue(priceInput, '460');
    });
    await act(async () => {
      editGradeSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onSetGradePrice).toHaveBeenCalledWith('grade-10', 46000);

    // Add grade opens sheet with required Name and required Price (no spinner, empty placeholder)
    await act(async () => {
      container
        .querySelector('[data-testid="add-grade-button"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const addGradeSheet = document.querySelector('[data-testid="add-grade-sheet"]')!;
    const addGradeName = addGradeSheet.querySelector('#settings-add-grade-name') as HTMLInputElement;
    const addGradePrice = addGradeSheet.querySelector('#settings-add-grade-price') as HTMLInputElement;
    expect(addGradePrice.type).toBe('text');
    expect(addGradePrice.getAttribute('inputmode')).toBe('decimal');
    expect(addGradePrice.placeholder).toBe('');
    expect(addGradeSheet.textContent).toContain('Example: 450');
    await act(async () => {
      setInputValue(addGradeName, 'Grade 12');
      setInputValue(addGradePrice, '500');
    });
    await act(async () => {
      addGradeSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onAddGrade).toHaveBeenCalledWith({
      name: 'Grade 12',
      initialPriceSantim: 50000,
    });
    expect(spies.onRenameGrade).not.toHaveBeenCalled();

    // Back to main -> Subjects
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Back'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-subjects"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const mathRow = container.querySelector('[data-testid="subject-row-subj-math"]');
    expect(mathRow?.textContent).toBe('Math');
    expect(container.querySelector('[data-testid="subject-row-subj-chem"]')).toBeNull();
    expect(container.querySelector('[data-testid="hidden-subjects-chip"]')?.textContent).toBe(
      'Hidden (1)',
    );

    // Tap Math -> edit sheet with Name + small Hide button directly (no expander)
    await act(async () => {
      mathRow?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const editSubjectSheet = document.querySelector('[data-testid="edit-subject-sheet"]')!;
    expect(editSubjectSheet.querySelector('[data-testid="edit-subject-more"]')).toBeNull();
    expect(editSubjectSheet.querySelector('[data-more-expander="true"]')).toBeNull();
    expect(editSubjectSheet.querySelector('[data-testid="edit-subject-hide-button"]')?.textContent).toBe('Hide');
    expect(editSubjectSheet.querySelectorAll('input[type="text"]').length).toBe(1);
    const subjNameInput = editSubjectSheet.querySelector('input[type="text"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(subjNameInput, 'Mathematics');
    });
    await act(async () => {
      editSubjectSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onRenameSubject).toHaveBeenCalledWith('subj-math', 'Mathematics');

    // Add subject via sheet (single Name field, rejects duplicate active name)
    await act(async () => {
      container
        .querySelector('[data-testid="add-subject-button"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const addSubjSheet = document.querySelector('[data-testid="add-subject-sheet"]')!;
    expect(addSubjSheet.querySelectorAll('input[type="text"]').length).toBe(1);
    const newSubjInput = addSubjSheet.querySelector('input[type="text"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(newSubjInput, '  math  ');
    });
    expect(addSubjSheet.textContent).toContain('This name is already used.');
    await act(async () => {
      setInputValue(newSubjInput, 'Biology');
    });
    await act(async () => {
      addSubjSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onAddSubject).toHaveBeenCalledWith('Biology');
  });

  it('shows Backup and data with big button + rows, Recently deleted grouped by day, Appearance, and Help', async () => {
    const today = getTodayGregorian();
    const deletedSessions: Session[] = [
      {
        id: 'ses-del-1',
        studentId: 'stu-1',
        date: '2026-12-10',
        subjectId: 'subj-math',
        hours: 1,
        pricePerHour: 45000,
        createdAt: '2026-12-10T10:00:00Z',
        deletedAt: '2026-12-15T09:00:00Z',
      },
    ];
    const deletedPayments: Payment[] = [
      {
        id: 'pay-del-1',
        familyId: 'fam-1',
        date: '2026-12-11',
        amount: 100000,
        createdAt: '2026-12-11T10:00:00Z',
        deletedAt: '2026-12-14T09:00:00Z',
      },
    ];

    const spies = await renderSettings({
      lang: 'en',
      settingsOverride: { lastBackupAt: `${today}T08:00:00Z` },
      families: [
        {
          id: 'fam-1',
          name: 'Demo Family',
          parentPhone: '0911000001',
          dueRule: 'all',
          active: true,
        },
      ],
      students: [
        {
          id: 'stu-1',
          familyId: 'fam-1',
          name: 'Student A',
          monthStart: '2026-12-01',
          hoursPerWeek: 3,
          active: true,
        },
      ],
      sessions: deletedSessions,
      payments: deletedPayments,
    });

    // Open Backup and data
    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-backup_and_data"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(
      container.querySelector('[data-testid="last-backup-subtitle"]')?.textContent,
    ).toBe('Last backup: Today');
    expect(container.querySelector('[data-testid="backup-row-restore"]')).not.toBeNull();
    expect(
      container.querySelector('[data-testid="backup-row-protection"]')?.textContent,
    ).toContain('Protected');
    expect(
      container.querySelector('[data-testid="backup-row-deleted"]')?.textContent,
    ).toContain('2 items');

    // Tap Back up now
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Back up now'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(spies.onBackupNow).toHaveBeenCalledTimes(1);

    // Open Recently deleted -> grouped by day, shows only what it was + Restore
    await act(async () => {
      container
        .querySelector('[data-testid="backup-row-deleted"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="deleted-group-2026-12-15"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="deleted-group-2026-12-14"]')).not.toBeNull();
    expect(container.textContent).toContain('Student A · Math');
    expect(container.textContent).toContain('Payment · Demo Family');

    const restoreBtns = Array.from(container.querySelectorAll('button')).filter(
      (b) => b.textContent?.includes('Restore'),
    );
    expect(restoreBtns.length).toBe(2);
    await act(async () => {
      restoreBtns[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(spies.onRestoreSession).toHaveBeenCalledWith('ses-del-1');

    // Back -> Back -> Appearance -> Dark
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Back'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Back'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-appearance"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent === 'Dark')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(spies.onUpdateSettings).toHaveBeenCalledWith({ theme: 'dark' });

    // Back -> Help -> Show tour again
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Back'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-help"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Show the tour again'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(spies.onShowTour).toHaveBeenCalledTimes(1);
  });

  it('requires both name and a price greater than 0 when adding or editing a grade, with no spinner on price inputs', async () => {
    const spies = await renderSettings({ lang: 'en' });

    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-prices_and_grades"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // No More options expander on Prices and grades
    expect(container.querySelector('[data-more-expander="true"]')).toBeNull();

    // 1. Add grade: Save stays disabled until both Name and Price > 0 are valid
    await act(async () => {
      container
        .querySelector('[data-testid="add-grade-button"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const addGradeSheet = document.querySelector('[data-testid="add-grade-sheet"]')!;
    const nameInput = addGradeSheet.querySelector('#settings-add-grade-name') as HTMLInputElement;
    const priceInput = addGradeSheet.querySelector('#settings-add-grade-price') as HTMLInputElement;
    const saveBtn = addGradeSheet.querySelector('button[type="submit"]') as HTMLButtonElement;

    // Price input has no spinner and no grey placeholder value; example is shown below
    expect(priceInput.type).toBe('text');
    expect(priceInput.getAttribute('inputmode')).toBe('decimal');
    expect(priceInput.placeholder).toBe('');
    expect(addGradeSheet.textContent).toContain('Example: 450');

    // Empty name & empty price -> disabled
    expect(saveBtn.disabled).toBe(true);

    // Name only (no price) -> still disabled, cannot save
    await act(async () => {
      setInputValue(nameInput, 'Grade 12');
    });
    expect(saveBtn.disabled).toBe(true);
    await act(async () => {
      addGradeSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onAddGrade).not.toHaveBeenCalled();

    // Price = 0 -> disabled + validation message shown next to the field
    await act(async () => {
      setInputValue(priceInput, '0');
    });
    expect(saveBtn.disabled).toBe(true);
    expect(addGradeSheet.querySelector('[role="alert"]')?.textContent).toContain(
      'Enter a price greater than 0',
    );

    // Negative price -> disabled
    await act(async () => {
      setInputValue(priceInput, '-50');
    });
    expect(saveBtn.disabled).toBe(true);

    // Valid price > 0, but empty name -> disabled
    await act(async () => {
      setInputValue(priceInput, '500');
      setInputValue(nameInput, '   ');
    });
    expect(saveBtn.disabled).toBe(true);

    // Both valid -> Save enabled and calls onAddGrade
    await act(async () => {
      setInputValue(nameInput, 'Grade 12');
    });
    expect(saveBtn.disabled).toBe(false);
    await act(async () => {
      addGradeSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onAddGrade).toHaveBeenCalledWith({
      name: 'Grade 12',
      initialPriceSantim: 50000,
    });

    // 2. Edit grade: clearing price or setting 0 disables Save and blocks saving
    await act(async () => {
      container
        .querySelector('[data-testid="grade-row-grade-10"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const editGradeSheet = document.querySelector('[data-testid="edit-grade-sheet"]')!;
    const editPriceInput = editGradeSheet.querySelector('#settings-edit-grade-price') as HTMLInputElement;
    const editSaveBtn = editGradeSheet.querySelector('button[type="submit"]') as HTMLButtonElement;

    expect(editPriceInput.type).toBe('text');
    expect(editPriceInput.getAttribute('inputmode')).toBe('decimal');
    expect(editPriceInput.placeholder).toBe('');

    await act(async () => {
      setInputValue(editPriceInput, '');
      editPriceInput.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    });
    expect(editSaveBtn.disabled).toBe(true);
    expect(editGradeSheet.querySelector('[role="alert"]')?.textContent).toContain(
      'Enter a price greater than 0',
    );
    await act(async () => {
      editGradeSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onSetGradePrice).not.toHaveBeenCalled();

    await act(async () => {
      setInputValue(editPriceInput, '0');
    });
    expect(editSaveBtn.disabled).toBe(true);

    await act(async () => {
      setInputValue(editPriceInput, '480');
    });
    expect(editSaveBtn.disabled).toBe(false);
    await act(async () => {
      editGradeSheet
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onSetGradePrice).toHaveBeenCalledWith('grade-10', 48000);
  });
});
