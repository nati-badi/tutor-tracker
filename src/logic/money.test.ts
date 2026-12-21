import { describe, expect, it } from 'vitest';
import {
  birrToSantim,
  calculateFamilyLedger,
  computeSessionEarned,
  formatBirr,
  getLastSessionForStudent,
  previewPaymentSettlement,
  resolveSessionPrice,
  type MoneyFamily,
  type MoneyGradePrice,
  type MoneyPayment,
  type MoneySession,
  type MoneyStudent,
  type MoneyStudentGrade,
} from './money';

const DEMO_FAMILY: MoneyFamily = {
  id: 'family-1',
  dueRule: 'all',
};

const STUDENT_A: MoneyStudent = {
  id: 'student-a',
  familyId: 'family-1',
  hoursPerWeek: 3,
  active: true,
};

const STUDENT_B: MoneyStudent = {
  id: 'student-b',
  familyId: 'family-1',
  hoursPerWeek: 3,
  active: true,
};

// The 13 worked-example sessions from section 5 (using Student A and Student B).
const WORKED_EXAMPLE_SESSIONS: MoneySession[] = [
  { id: 's01', studentId: 'student-a', date: '2026-11-26', hours: 1, pricePerHour: 47500, createdAt: 1 },
  { id: 's02', studentId: 'student-a', date: '2026-11-28', hours: 1, pricePerHour: 47500, createdAt: 2 },
  { id: 's03', studentId: 'student-b', date: '2026-11-28', hours: 1, pricePerHour: 45000, createdAt: 3 },
  { id: 's04', studentId: 'student-a', date: '2026-11-29', hours: 1, pricePerHour: 47500, createdAt: 4 },
  { id: 's05', studentId: 'student-b', date: '2026-11-29', hours: 1, pricePerHour: 45000, createdAt: 5 },
  { id: 's06', studentId: 'student-b', date: '2026-12-05', hours: 1, pricePerHour: 45000, createdAt: 6 },
  { id: 's07', studentId: 'student-a', date: '2026-12-05', hours: 1, pricePerHour: 47500, createdAt: 7 },
  { id: 's08', studentId: 'student-a', date: '2026-12-07', hours: 1, pricePerHour: 47500, createdAt: 8 },
  { id: 's09', studentId: 'student-b', date: '2026-12-07', hours: 1, pricePerHour: 45000, createdAt: 9 },
  { id: 's10', studentId: 'student-a', date: '2026-12-11', hours: 1, pricePerHour: 47500, createdAt: 10 },
  { id: 's11', studentId: 'student-b', date: '2026-12-11', hours: 1, pricePerHour: 45000, createdAt: 11 },
  { id: 's12', studentId: 'student-a', date: '2026-12-13', hours: 1, pricePerHour: 47500, createdAt: 12 },
  { id: 's13', studentId: 'student-b', date: '2026-12-13', hours: 1, pricePerHour: 45000, createdAt: 13 },
];

describe('money helpers', () => {
  it('converts Birr to whole santim and formats Birr', () => {
    expect(birrToSantim(475)).toBe(47500);
    expect(birrToSantim(237.5)).toBe(23750);
    expect(formatBirr(602500)).toBe('6,025');
    expect(formatBirr(23750)).toBe('237.5');
  });

  it('computes 0.5 hour session earned in whole santim', () => {
    expect(computeSessionEarned(0.5, 47500)).toBe(23750);
  });
});

describe('worked example from section 5', () => {
  it('calculates 6,025 Birr owed before any payment', () => {
    const ledger = calculateFamilyLedger({
      family: DEMO_FAMILY,
      students: [STUDENT_A, STUDENT_B],
      sessions: WORKED_EXAMPLE_SESSIONS,
      payments: [],
    });

    expect(ledger.totalEarned).toBe(602500);
    expect(ledger.totalPaid).toBe(0);
    expect(ledger.balanceOwed).toBe(602500);
    expect(ledger.credit).toBe(0);
    expect(ledger.isDue).toBe(false);

    const a = ledger.students.find((s) => s.studentId === 'student-a')!;
    const b = ledger.students.find((s) => s.studentId === 'student-b')!;

    expect(a.unpaidHours).toBe(7);
    expect(a.owed).toBe(332500);
    expect(b.unpaidHours).toBe(6);
    expect(b.owed).toBe(270000);
  });

  it('calculates 2,025 Birr owed after a 4,000 Birr payment and marks session 9 partly paid', () => {
    const payment: MoneyPayment = {
      id: 'p1',
      familyId: 'family-1',
      date: '2026-12-14',
      amount: birrToSantim(4000),
      createdAt: 100,
    };

    const ledger = calculateFamilyLedger({
      family: DEMO_FAMILY,
      students: [STUDENT_A, STUDENT_B],
      sessions: WORKED_EXAMPLE_SESSIONS,
      payments: [payment],
    });

    expect(ledger.totalPaid).toBe(400000);
    expect(ledger.balanceOwed).toBe(202500);
    expect(ledger.credit).toBe(0);

    // Sessions 1..8 paid in full, session 9 partly paid (275 paid, 175 owed), sessions 10..13 unpaid
    for (let i = 0; i < 8; i++) {
      expect(ledger.sessions[i].status).toBe('paid');
      expect(ledger.sessions[i].owed).toBe(0);
    }

    const session9 = ledger.sessions[8];
    expect(session9.session.id).toBe('s09');
    expect(session9.status).toBe('partly_paid');
    expect(session9.paid).toBe(27500);
    expect(session9.owed).toBe(17500);

    for (let i = 9; i < 13; i++) {
      expect(ledger.sessions[i].status).toBe('unpaid');
    }

    const a = ledger.students.find((s) => s.studentId === 'student-a')!;
    const b = ledger.students.find((s) => s.studentId === 'student-b')!;

    expect(a.unpaidHours).toBe(2);
    expect(a.owed).toBe(95000);
    expect(b.unpaidHours).toBeCloseTo(2 + 175 / 450, 6);
    expect(b.owed).toBe(107500);
    expect(ledger.totalUnpaidHours).toBeCloseTo(4 + 175 / 450, 6);
  });
});

describe('credit and advance payments', () => {
  it('tracks credit when payment exceeds earned and applies it to new sessions', () => {
    const advancePayment: MoneyPayment = {
      id: 'p-adv',
      familyId: 'family-1',
      date: '2026-11-01', // dated before the session
      amount: birrToSantim(1000),
      createdAt: 1,
    };

    const session1: MoneySession = {
      id: 's1',
      studentId: 'student-a',
      date: '2026-11-26',
      hours: 1,
      pricePerHour: 47500,
      createdAt: 2,
    };

    const beforeNewSession = calculateFamilyLedger({
      family: DEMO_FAMILY,
      students: [STUDENT_A],
      sessions: [session1],
      payments: [advancePayment],
    });

    expect(beforeNewSession.balanceOwed).toBe(0);
    expect(beforeNewSession.credit).toBe(52500);

    const session2: MoneySession = {
      id: 's2',
      studentId: 'student-a',
      date: '2026-11-28',
      hours: 1,
      pricePerHour: 47500,
      createdAt: 3,
    };

    const afterNewSession = calculateFamilyLedger({
      family: DEMO_FAMILY,
      students: [STUDENT_A],
      sessions: [session1, session2],
      payments: [advancePayment],
    });

    expect(afterNewSession.balanceOwed).toBe(0);
    expect(afterNewSession.credit).toBe(5000);
  });
});

describe('price resolution', () => {
  const gradePrices: MoneyGradePrice[] = [
    { id: 'gp1', gradeId: 'grade-10', fromDate: '2000-01-01', pricePerHour: 45000 },
    { id: 'gp2', gradeId: 'grade-11', fromDate: '2000-01-01', pricePerHour: 47500 },
    { id: 'gp3', gradeId: 'grade-11', fromDate: '2026-12-14', pricePerHour: 50000 },
  ];

  const studentGrades: MoneyStudentGrade[] = [
    { id: 'sg1', studentId: 'student-a', gradeId: 'grade-11', fromDate: '2000-01-01' },
    { id: 'sg2', studentId: 'student-b', gradeId: 'grade-10', fromDate: '2000-01-01' },
    { id: 'sg3', studentId: 'student-b', gradeId: 'grade-11', fromDate: '2026-12-10' },
  ];

  it('uses grade price effective on the session date', () => {
    expect(
      resolveSessionPrice({
        student: STUDENT_A,
        studentGrades,
        gradePrices,
        date: '2026-12-13',
      }),
    ).toBe(47500);

    expect(
      resolveSessionPrice({
        student: STUDENT_A,
        studentGrades,
        gradePrices,
        date: '2026-12-14',
      }),
    ).toBe(50000);
  });

  it('uses student grade effective on the session date', () => {
    expect(
      resolveSessionPrice({
        student: STUDENT_B,
        studentGrades,
        gradePrices,
        date: '2026-12-09',
      }),
    ).toBe(45000);

    expect(
      resolveSessionPrice({
        student: STUDENT_B,
        studentGrades,
        gradePrices,
        date: '2026-12-10',
      }),
    ).toBe(47500);
  });

  it('prefers student priceOverride over grade price', () => {
    const customStudent: MoneyStudent = {
      ...STUDENT_A,
      priceOverride: 60000,
    };

    expect(
      resolveSessionPrice({
        student: customStudent,
        studentGrades,
        gradePrices,
        date: '2026-12-14',
      }),
    ).toBe(60000);
  });
});

describe('cycle and family due rules', () => {
  it('marks family due when every active student reaches their hoursPerWeek * 4', () => {
    const student25: MoneyStudent = {
      id: 'student-a',
      familyId: 'family-1',
      hoursPerWeek: 2.5, // expectedHours = 10
      active: true,
    };
    const student4: MoneyStudent = {
      id: 'student-b',
      familyId: 'family-1',
      hoursPerWeek: 4, // expectedHours = 16
      active: true,
    };

    const notYetDue = calculateFamilyLedger({
      family: { id: 'family-1', dueRule: 'all' },
      students: [student25, student4],
      sessions: [
        { id: 's1', studentId: 'student-a', date: '2026-12-01', hours: 10, pricePerHour: 47500, createdAt: 1 },
        { id: 's2', studentId: 'student-b', date: '2026-12-01', hours: 15.5, pricePerHour: 45000, createdAt: 2 },
      ],
      payments: [],
    });
    expect(notYetDue.isDue).toBe(false);
    expect(notYetDue.students[0].expectedHours).toBe(10);
    expect(notYetDue.students[0].hasFinishedCycle).toBe(true);
    expect(notYetDue.students[1].expectedHours).toBe(16);
    expect(notYetDue.students[1].hasFinishedCycle).toBe(false);

    const nowDue = calculateFamilyLedger({
      family: { id: 'family-1', dueRule: 'all' },
      students: [student25, student4],
      sessions: [
        { id: 's1', studentId: 'student-a', date: '2026-12-01', hours: 10, pricePerHour: 47500, createdAt: 1 },
        { id: 's2', studentId: 'student-b', date: '2026-12-01', hours: 16, pricePerHour: 45000, createdAt: 2 },
      ],
      payments: [],
    });
    expect(nowDue.isDue).toBe(true);
  });

  it('marks family due under "all" only when every counting student reaches 12 hours', () => {
    const sessions: MoneySession[] = [
      { id: 's1', studentId: 'student-a', date: '2026-12-01', hours: 12, pricePerHour: 47500, createdAt: 1 },
      { id: 's2', studentId: 'student-b', date: '2026-12-01', hours: 6, pricePerHour: 45000, createdAt: 2 },
    ];

    const onlyOneDone = calculateFamilyLedger({
      family: { id: 'family-1', dueRule: 'all' },
      students: [STUDENT_A, STUDENT_B],
      sessions,
      payments: [],
    });
    expect(onlyOneDone.isDue).toBe(false);

    const bothDone = calculateFamilyLedger({
      family: { id: 'family-1', dueRule: 'all' },
      students: [STUDENT_A, STUDENT_B],
      sessions: [
        ...sessions,
        { id: 's3', studentId: 'student-b', date: '2026-12-02', hours: 6, pricePerHour: 45000, createdAt: 3 },
      ],
      payments: [],
    });
    expect(bothDone.isDue).toBe(true);
  });

  it('ignores non-"all" due rules and never marks empty family due', () => {
    const sessions: MoneySession[] = [
      { id: 's1', studentId: 'student-a', date: '2026-12-01', hours: 12, pricePerHour: 47500, createdAt: 1 },
      { id: 's2', studentId: 'student-b', date: '2026-12-01', hours: 6, pricePerHour: 45000, createdAt: 2 },
    ];

    const anyRule = calculateFamilyLedger({
      family: { id: 'family-1', dueRule: 'any' },
      students: [STUDENT_A, STUDENT_B],
      sessions,
      payments: [],
    });
    expect(anyRule.isDue).toBe(false);

    const familyHoursRule = calculateFamilyLedger({
      family: { id: 'family-1', dueRule: 'familyHours', familyDueHours: 18 },
      students: [STUDENT_A, STUDENT_B],
      sessions,
      payments: [],
    });
    expect(familyHoursRule.isDue).toBe(false);

    const emptyFamily = calculateFamilyLedger({
      family: { id: 'family-1', dueRule: 'all' },
      students: [{ ...STUDENT_A, active: false }],
      sessions: [],
      payments: [],
    });
    expect(emptyFamily.isDue).toBe(false);
  });

  it('previews payment settlement for 4,000 Birr on the worked example', () => {
    const preview = previewPaymentSettlement({
      family: DEMO_FAMILY,
      students: [STUDENT_A, STUDENT_B],
      sessions: WORKED_EXAMPLE_SESSIONS,
      payments: [],
      amountSantim: birrToSantim(4000),
    });

    expect(preview.newlyPaidFullCount).toBe(8);
    expect(preview.hasPartlyPaidSession).toBe(true);
    expect(preview.partlyPaidSessionNumber).toBe(9);
    expect(preview.creditAdded).toBe(0);
    expect(preview.newBalanceOwed).toBe(birrToSantim(2025));
    expect(preview.newCredit).toBe(0);
  });

  it('previews credit when payment exceeds total owed', () => {
    const preview = previewPaymentSettlement({
      family: DEMO_FAMILY,
      students: [STUDENT_A, STUDENT_B],
      sessions: WORKED_EXAMPLE_SESSIONS,
      payments: [],
      amountSantim: birrToSantim(7000),
    });

    expect(preview.newlyPaidFullCount).toBe(13);
    expect(preview.hasPartlyPaidSession).toBe(false);
    expect(preview.partlyPaidSessionNumber).toBeNull();
    expect(preview.creditAdded).toBe(birrToSantim(975));
    expect(preview.newBalanceOwed).toBe(0);
    expect(preview.newCredit).toBe(birrToSantim(975));
  });

  it('returns the last session for a student or null when none exist', () => {
    const lastA = getLastSessionForStudent(WORKED_EXAMPLE_SESSIONS, 'student-a');
    expect(lastA?.id).toBe('s12');
    expect(getLastSessionForStudent(WORKED_EXAMPLE_SESSIONS, 'student-c')).toBeNull();
  });
});
