// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ParentMessageModal } from '../components/ParentMessageModal';
import type {
  Family,
  GradePrice,
  Payment,
  Session,
  Student,
  StudentGrade,
  Subject,
} from '../db/types';
import { I18nProvider } from '../i18n';
import { getTodayGregorian } from '../logic/dates';
import { AddPaymentScreen } from './AddPaymentScreen';
import { HistoryScreen } from './HistoryScreen';
import { HomeScreen } from './HomeScreen';
import { LogSessionScreen } from './LogSessionScreen';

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

describe('Reorganised progressive-disclosure screens', () => {
  let container: HTMLDivElement;
  let root: Root;
  const today = getTodayGregorian();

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
    { id: 'subj-phys', nameAm: 'ፊዚክስ', nameEn: 'Physics', active: true },
  ];

  const sessions: Session[] = [
    {
      id: 'ses-1',
      studentId: 'stu-a',
      date: '2026-12-10',
      subjectId: 'subj-math',
      hours: 1,
      pricePerHour: 47500,
      topic: 'Quadratic equations',
      homework: 'done',
      nextPlan: 'Practice problems',
      createdAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'ses-2',
      studentId: 'stu-b',
      date: '2026-12-12',
      subjectId: 'subj-phys',
      hours: 1.5,
      pricePerHour: 45000,
      createdAt: '2026-12-12T10:00:00Z',
    },
  ];

  const payments: Payment[] = [
    {
      id: 'pay-1',
      familyId: 'fam-1',
      date: '2026-12-13',
      amount: 47500,
      note: 'Bank transfer',
      createdAt: '2026-12-13T10:00:00Z',
    },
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

  it('LogSessionScreen keeps More details closed by default and expands Last time on tap', async () => {
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <LogSessionScreen
            students={students}
            subjects={subjects}
            studentGrades={studentGrades}
            gradePrices={gradePrices}
            sessions={sessions}
            onSave={vi.fn().mockResolvedValue(undefined)}
            onCancel={vi.fn()}
          />
        </I18nProvider>,
      );
    });

    const moreDetails = container.querySelector('[data-testid="log-session-more-details"]');
    expect(moreDetails?.getAttribute('data-state')).toBe('closed');
    expect(Number(moreDetails?.getAttribute('data-item-count'))).toBeGreaterThanOrEqual(3);

    // Last time card starts collapsed (one line, topic hidden)
    const lastTimeCard = container.querySelector('[data-testid="last-time-card"]');
    expect(lastTimeCard?.getAttribute('data-state')).toBe('closed');
    expect(lastTimeCard?.textContent).not.toContain('Quadratic equations');

    // Tap Last time -> expands to show topic
    await act(async () => {
      lastTimeCard
        ?.querySelector('button')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(lastTimeCard?.getAttribute('data-state')).toBe('open');
    expect(lastTimeCard?.textContent).toContain('Quadratic equations');
  });

  it('AddPaymentScreen shows optional Note directly under amount and settlement preview after typing an amount', async () => {
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <AddPaymentScreen
            families={[family]}
            students={students}
            sessions={sessions}
            payments={[]}
            onSave={vi.fn().mockResolvedValue(undefined)}
            onCancel={vi.fn()}
          />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="add-payment-more"]')).toBeNull();
    expect(container.querySelector('[data-more-expander="true"]')).toBeNull();
    expect(container.querySelector('#add-payment-note')).not.toBeNull();
    expect(container.textContent).toContain('Note (optional)');
    expect(
      container.querySelector('[data-testid="payment-settlement-preview"]'),
    ).toBeNull();

    const amountInput = container.querySelector('input[type="number"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(amountInput, '600');
    });

    const preview = container.querySelector(
      '[data-testid="payment-settlement-preview"]',
    );
    expect(preview).not.toBeNull();
    expect(preview?.textContent).toContain('Pays 1 sessions in full and part of the 2nd');
  });

  it('HistoryScreen shows compact rows, collapsed month summary, Filter chip, and expands notes/actions on tap', async () => {
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <HistoryScreen
            families={[family]}
            students={students}
            subjects={subjects}
            sessions={sessions}
            payments={payments}
            monthResults={[]}
            onEditSession={vi.fn()}
            onDeleteSession={vi.fn().mockResolvedValue(undefined)}
            onEditPayment={vi.fn()}
            onDeletePayment={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nProvider>,
      );
    });

    // Month summary is collapsed by default
    expect(
      container
        .querySelector('[data-testid="history-month-summary"]')
        ?.getAttribute('data-state'),
    ).toBe('closed');

    // Compact row hides notes until tapped
    const row1 = container.querySelector('[data-testid="history-row-ses-1"]')!;
    expect(row1.textContent).toContain('Student A');
    expect(row1.textContent).toContain('475 Birr');
    expect(row1.textContent).not.toContain('Quadratic equations');

    await act(async () => {
      row1
        .querySelector('button')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(row1.textContent).toContain('Quadratic equations');
    expect(row1.textContent).toContain('Edit');
    expect(row1.textContent).toContain('Delete');

    // Filter chip opens filter sheet and filters to Student B
    await act(async () => {
      container
        .querySelector('[data-testid="history-filter-chip"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const filterSheet = document.querySelector('[data-testid="history-filter-sheet"]')!;
    const stuBBtn = Array.from(filterSheet.querySelectorAll('button')).find(
      (b) => b.textContent === 'Student B',
    );
    await act(async () => {
      stuBBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="history-row-ses-1"]')).toBeNull();
    expect(container.querySelector('[data-testid="history-row-ses-2"]')).not.toBeNull();
  });

  it('ParentMessageModal shows Show each lesson switch directly under the message (no More expander)', async () => {
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <ParentMessageModal
            family={family}
            students={students}
            subjects={subjects}
            sessions={sessions}
            payments={[]}
            onClose={vi.fn()}
          />
        </I18nProvider>,
      );
    });

    const sheet = document.querySelector('[data-testid="parent-message-sheet"]')!;
    expect(sheet.textContent).toContain('Copy message');
    expect(sheet.textContent).toContain('Open WhatsApp');
    expect(sheet.querySelector('[data-testid="parent-message-more"]')).toBeNull();
    expect(sheet.querySelector('[data-more-expander="true"]')).toBeNull();
    const toggle = sheet.querySelector('button[role="switch"]');
    expect(toggle).not.toBeNull();
    expect(toggle?.getAttribute('aria-checked')).toBe('false');
  });

  it('HomeScreen shows alerts first, collapsible blocks with main numbers, and at most 2 insight lines', async () => {
    await act(async () => {
      root.render(
        <I18nProvider lang="en">
          <HomeScreen
            families={[family]}
            students={students}
            subjects={subjects}
            sessions={sessions}
            payments={[]}
            monthResults={[]}
            repeatingStudentIds={new Set()}
            seeding={false}
            showDemoBanner={false}
            backupReminder={{ show: true, neverBackedUp: true, daysSinceBackup: null }}
            onBackupNow={vi.fn().mockResolvedValue(undefined)}
            onDismissBackupReminder={vi.fn().mockResolvedValue(undefined)}
            onRemoveDemoData={vi.fn().mockResolvedValue(undefined)}
            onOpenLogSession={vi.fn()}
            onOpenAddPayment={vi.fn()}
            onOpenParentMessage={vi.fn()}
            onRepeatLastSession={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nProvider>,
      );
    });

    // Alerts block renders first
    expect(container.querySelector('[data-testid="home-alerts"]')).not.toBeNull();

    // Main blocks start closed with their main numbers visible
    const weekBlock = container.querySelector('[data-testid="home-block-week"]');
    const moneyBlock = container.querySelector('[data-testid="home-block-money"]');
    const trendBlock = container.querySelector('[data-testid="home-block-trend"]');
    expect(weekBlock?.getAttribute('data-state')).toBe('closed');
    expect(moneyBlock?.getAttribute('data-state')).toBe('closed');
    expect(trendBlock?.getAttribute('data-state')).toBe('closed');
    expect(moneyBlock?.textContent).toContain('1,150 Birr');

    // Tapping Money opens details
    await act(async () => {
      moneyBlock
        ?.querySelector('button')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(moneyBlock?.getAttribute('data-state')).toBe('open');
    expect(moneyBlock?.textContent).toContain('Add payment');

    // Insights limited to at most 2 lines
    const insightItems = container.querySelectorAll('[data-testid="home-insights"] li');
    expect(insightItems.length).toBeGreaterThan(0);
    expect(insightItems.length).toBeLessThanOrEqual(2);
    expect(today.length).toBe(10);
  });
});
