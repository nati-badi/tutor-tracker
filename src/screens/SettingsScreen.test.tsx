// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../db/database';
import type {
  Grade,
  GradePrice,
  Language,
  Settings,
  Subject,
} from '../db/types';
import { I18nProvider } from '../i18n';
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
    { id: 'grade-10', nameAm: 'ክፍል 10', nameEn: 'Grade 10', sortOrder: 1, active: true },
    { id: 'grade-11', nameAm: 'ክፍል 11', nameEn: 'Grade 11', sortOrder: 2, active: true },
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
      onReorderGrade: vi.fn().mockResolvedValue(undefined),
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
            families={[]}
            students={[]}
            grades={grades}
            gradePrices={gradePrices}
            studentGrades={[]}
            sessions={[]}
            payments={[]}
            subjects={subjects}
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

    // Check right-side values on key rows
    expect(
      container.querySelector('[data-testid="settings-row-profile"]')?.textContent,
    ).toContain('English');
    expect(
      container.querySelector('[data-testid="settings-row-security"]')?.textContent,
    ).toContain('5 minutes');
    expect(
      container.querySelector('[data-testid="settings-row-appearance"]')?.textContent,
    ).toContain('Auto');

    // Danger zone row exists at bottom
    const dangerRow = container.querySelector(
      '[data-testid="settings-row-danger-erase"]',
    );
    expect(dangerRow).not.toBeNull();
    expect(dangerRow?.textContent).toContain('Erase all data');
    expect(container.textContent).toContain('Danger zone');

    // Amharic screen title comes from i18n
    await renderSettings({ lang: 'am' });
    expect(container.querySelector('h2')?.textContent).toBe('ቅንብር');
  });

  it('saves Profile settings (name, language, and payment note under More options)', async () => {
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

    // More options expander is closed by default
    const moreBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('More options'),
    );
    expect(moreBtn?.getAttribute('aria-expanded')).toBe('false');

    await act(async () => {
      moreBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(moreBtn?.getAttribute('aria-expanded')).toBe('true');

    const noteArea = container.querySelector('textarea') as HTMLTextAreaElement;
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

  it('saves Security settings (lock timing, PIN, lock now, and security question under More options)', async () => {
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

    // Update lock timing to 15 minutes
    const lock15Btn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'After 15 minutes',
    );
    await act(async () => {
      lock15Btn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(spies.onUpdateSettings).toHaveBeenCalledWith({ lockAfterMinutes: 15 });

    // Lock now button works
    const lockNowBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Lock now'),
    );
    await act(async () => {
      lockNowBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(spies.onLockNow).toHaveBeenCalledTimes(1);

    // Change PIN works
    const pinInputs = container.querySelectorAll('input[type="password"]');
    await act(async () => {
      setInputValue(pinInputs[0] as HTMLInputElement, '1234');
      setInputValue(pinInputs[1] as HTMLInputElement, '5678');
      setInputValue(pinInputs[2] as HTMLInputElement, '5678');
    });
    const pinForm = container.querySelector('form');
    await act(async () => {
      pinForm?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await vi.waitFor(() => {
        expect(spies.onUpdateSettings).toHaveBeenCalledWith(
          expect.objectContaining({
            pinHash: expect.any(String),
            pinSalt: expect.any(String),
          }),
        );
      });
    });

    // Open More options -> save security question
    const moreBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('More options'),
    );
    expect(moreBtn?.getAttribute('aria-expanded')).toBe('false');
    await act(async () => {
      moreBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const forms = container.querySelectorAll('form');
    const qForm = forms[1];
    const qPinInput = qForm.querySelector('input[type="password"]') as HTMLInputElement;
    const qAnsInput = qForm.querySelector('input[type="text"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(qPinInput, '1234');
      setInputValue(qAnsInput, 'Sample Answer');
    });
    await act(async () => {
      qForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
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
  });

  it('saves Prices and grades, Subjects, Backup and data, Appearance, and Help settings', async () => {
    const spies = await renderSettings({ lang: 'en' });

    // 1. Prices and grades -> add grade + defaultHoursPerWeek under More options
    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-prices_and_grades"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const addGradeForm = container.querySelector('form')!;
    const gradeTextInputs = addGradeForm.querySelectorAll('input[type="text"]');
    const gradePriceInput = addGradeForm.querySelector('input[type="number"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(gradeTextInputs[0] as HTMLInputElement, 'ክፍል 12');
      setInputValue(gradeTextInputs[1] as HTMLInputElement, 'Grade 12');
      setInputValue(gradePriceInput, '500');
    });
    await act(async () => {
      addGradeForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onAddGrade).toHaveBeenCalledWith({
      nameAm: 'ክፍል 12',
      nameEn: 'Grade 12',
      initialPriceSantim: 50000,
    });

    // Default hours per week under More options
    const morePricesBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('More options'),
    );
    await act(async () => {
      morePricesBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const defaultHoursForm = container.querySelectorAll('form')[1];
    const hoursInput = defaultHoursForm.querySelector('input[type="number"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(hoursInput, '4');
    });
    await act(async () => {
      defaultHoursForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onUpdateSettings).toHaveBeenCalledWith({
      defaultHoursPerWeek: 4,
      defaultDueRule: 'all',
    });

    // Back to main
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Back'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // 2. Subjects -> add subject
    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-subjects"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const subjForm = container.querySelector('form')!;
    const subjInputs = subjForm.querySelectorAll('input[type="text"]');
    await act(async () => {
      setInputValue(subjInputs[0] as HTMLInputElement, 'ባዮሎጂ');
      setInputValue(subjInputs[1] as HTMLInputElement, 'Biology');
    });
    await act(async () => {
      subjForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onAddSubject).toHaveBeenCalledWith('ባዮሎጂ', 'Biology');

    // Back to main
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Back'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // 3. Backup and data -> backup now + backupEveryDays under More options
    await act(async () => {
      container
        .querySelector('[data-testid="settings-row-backup_and_data"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Back up now'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(spies.onBackupNow).toHaveBeenCalledTimes(1);

    const moreBackupBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('More options'),
    );
    await act(async () => {
      moreBackupBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const backupDaysForm = container.querySelector('form')!;
    const daysInput = backupDaysForm.querySelector('input[type="number"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(daysInput, '14');
    });
    await act(async () => {
      backupDaysForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(spies.onUpdateSettings).toHaveBeenCalledWith({ backupEveryDays: 14 });
    expect(container.textContent).toContain('Protected');

    // Back to main
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Back'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // 4. Appearance -> switch theme to dark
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

    // Back to main
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Back'))
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // 5. Help -> show tour again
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
});
