export type DueRule = 'all' | 'any' | 'familyHours';

export type SessionPaymentStatus = 'paid' | 'partly_paid' | 'unpaid';

export interface MoneyFamily {
  id: string;
  dueRule: DueRule;
  familyDueHours?: number;
}

export interface MoneyStudent {
  id: string;
  familyId: string;
  cycleHours: number;
  priceOverride?: number; // whole santim
  active: boolean;
}

export interface MoneyStudentGrade {
  id: string;
  studentId: string;
  gradeId: string;
  fromDate: string; // YYYY-MM-DD
}

export interface MoneyGradePrice {
  id: string;
  gradeId: string;
  fromDate: string; // YYYY-MM-DD
  pricePerHour: number; // whole santim
}

export interface MoneySession {
  id: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  hours: number;
  pricePerHour: number; // whole santim
  createdAt: string | number;
  deletedAt?: string;
}

export interface MoneyPayment {
  id: string;
  familyId: string;
  date: string; // YYYY-MM-DD
  amount: number; // whole santim
  createdAt: string | number;
  deletedAt?: string;
}

export interface SettledSession {
  session: MoneySession;
  earned: number; // whole santim
  paid: number; // whole santim
  owed: number; // whole santim
  status: SessionPaymentStatus;
  unpaidHours: number;
}

export interface StudentLedgerSummary {
  studentId: string;
  active: boolean;
  cycleHours: number;
  earned: number; // whole santim
  paid: number; // whole santim
  owed: number; // whole santim
  unpaidHours: number;
  completedCycles: number;
  remainderHours: number;
  hasFinishedCycle: boolean;
}

export interface FamilyLedgerSummary {
  familyId: string;
  totalEarned: number; // whole santim
  totalPaid: number; // whole santim
  balanceOwed: number; // whole santim
  credit: number; // whole santim
  totalUnpaidHours: number;
  isDue: boolean;
  countingStudentIds: string[];
  sessions: SettledSession[];
  students: StudentLedgerSummary[];
}

export const UNPAID_HOURS_EPSILON = 1e-6;

export function birrToSantim(birr: number): number {
  return Math.round(birr * 100);
}

export function santimToBirr(santim: number): number {
  return santim / 100;
}

export function formatBirr(santim: number): string {
  const birr = santim / 100;
  const isWhole = santim % 100 === 0;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(birr);
}

export function computeSessionEarned(hours: number, pricePerHourSantim: number): number {
  return Math.round(hours * pricePerHourSantim);
}

export function getGradeOnDate(
  studentGrades: readonly MoneyStudentGrade[],
  studentId: string,
  date: string,
): string | null {
  const matching = studentGrades
    .filter((row) => row.studentId === studentId && row.fromDate <= date)
    .sort((a, b) => a.fromDate.localeCompare(b.fromDate) || a.id.localeCompare(b.id));

  if (matching.length === 0) {
    return null;
  }

  return matching[matching.length - 1].gradeId;
}

export function getGradePriceOnDate(
  gradePrices: readonly MoneyGradePrice[],
  gradeId: string,
  date: string,
): number | null {
  const matching = gradePrices
    .filter((row) => row.gradeId === gradeId && row.fromDate <= date)
    .sort((a, b) => a.fromDate.localeCompare(b.fromDate) || a.id.localeCompare(b.id));

  if (matching.length === 0) {
    return null;
  }

  return matching[matching.length - 1].pricePerHour;
}

export function resolveSessionPrice(params: {
  student: MoneyStudent;
  studentGrades: readonly MoneyStudentGrade[];
  gradePrices: readonly MoneyGradePrice[];
  date: string;
}): number | null {
  const { student, studentGrades, gradePrices, date } = params;

  if (student.priceOverride != null) {
    return student.priceOverride;
  }

  const gradeId = getGradeOnDate(studentGrades, student.id, date);
  if (gradeId == null) {
    return null;
  }

  return getGradePriceOnDate(gradePrices, gradeId, date);
}

function compareCreatedAt(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  return String(a).localeCompare(String(b));
}

export function sortSessionsFifo<T extends MoneySession>(sessions: readonly T[]): T[] {
  return [...sessions].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      compareCreatedAt(a.createdAt, b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

export function calculateFamilyLedger(params: {
  family: MoneyFamily;
  students: readonly MoneyStudent[];
  sessions: readonly MoneySession[];
  payments: readonly MoneyPayment[];
}): FamilyLedgerSummary {
  const { family, students, sessions, payments } = params;

  const familyStudents = students.filter((s) => s.familyId === family.id);
  const studentIdSet = new Set(familyStudents.map((s) => s.id));

  const familySessions = sortSessionsFifo(
    sessions.filter((s) => !s.deletedAt && studentIdSet.has(s.studentId)),
  );

  const familyPayments = payments.filter(
    (p) => !p.deletedAt && p.familyId === family.id,
  );
  const totalPaid = familyPayments.reduce((sum, p) => sum + p.amount, 0);

  let remainingPayment = totalPaid;
  let totalEarned = 0;
  let balanceOwed = 0;

  const settledSessions: SettledSession[] = familySessions.map((session) => {
    const earned = computeSessionEarned(session.hours, session.pricePerHour);
    const paid = Math.min(earned, Math.max(0, remainingPayment));
    remainingPayment -= paid;
    const owed = earned - paid;

    totalEarned += earned;
    balanceOwed += owed;

    let status: SessionPaymentStatus;
    if (owed === 0) {
      status = 'paid';
    } else if (paid === 0) {
      status = 'unpaid';
    } else {
      status = 'partly_paid';
    }

    const unpaidHours = earned === 0 ? 0 : session.hours * (owed / earned);

    return {
      session,
      earned,
      paid,
      owed,
      status,
      unpaidHours,
    };
  });

  const credit = Math.max(0, remainingPayment);

  const studentSummaries: StudentLedgerSummary[] = familyStudents.map((student) => {
    const studentSessions = settledSessions.filter(
      (s) => s.session.studentId === student.id,
    );
    const earned = studentSessions.reduce((sum, s) => sum + s.earned, 0);
    const paid = studentSessions.reduce((sum, s) => sum + s.paid, 0);
    const owed = studentSessions.reduce((sum, s) => sum + s.owed, 0);
    const unpaidHours = studentSessions.reduce((sum, s) => sum + s.unpaidHours, 0);

    const cycleHours = student.cycleHours;
    const completedCycles =
      cycleHours > 0 ? Math.floor((unpaidHours + UNPAID_HOURS_EPSILON) / cycleHours) : 0;
    const rawRemainder = unpaidHours - completedCycles * cycleHours;
    const remainderHours = rawRemainder < UNPAID_HOURS_EPSILON ? 0 : rawRemainder;
    const hasFinishedCycle =
      cycleHours > 0 && unpaidHours + UNPAID_HOURS_EPSILON >= cycleHours;

    return {
      studentId: student.id,
      active: student.active,
      cycleHours,
      earned,
      paid,
      owed,
      unpaidHours,
      completedCycles,
      remainderHours,
      hasFinishedCycle,
    };
  });

  const totalUnpaidHours = studentSummaries.reduce((sum, s) => sum + s.unpaidHours, 0);

  const countingStudents = studentSummaries.filter(
    (s) => s.active || s.unpaidHours > UNPAID_HOURS_EPSILON,
  );

  let isDue = false;
  if (countingStudents.length > 0) {
    if (family.dueRule === 'all') {
      isDue = countingStudents.every((s) => s.hasFinishedCycle);
    } else if (family.dueRule === 'any') {
      isDue = countingStudents.some((s) => s.hasFinishedCycle);
    } else if (family.dueRule === 'familyHours') {
      const targetHours = family.familyDueHours ?? 0;
      isDue = targetHours > 0 && totalUnpaidHours + UNPAID_HOURS_EPSILON >= targetHours;
    }
  }

  return {
    familyId: family.id,
    totalEarned,
    totalPaid,
    balanceOwed,
    credit,
    totalUnpaidHours,
    isDue,
    countingStudentIds: countingStudents.map((s) => s.studentId),
    sessions: settledSessions,
    students: studentSummaries,
  };
}

export interface PaymentSettlementPreview {
  newlyPaidFullCount: number;
  hasPartlyPaidSession: boolean;
  partlyPaidSessionNumber: number | null; // 1-based index among unpaid/partly-paid sessions settled
  creditAdded: number; // whole santim
  newBalanceOwed: number; // whole santim
  newCredit: number; // whole santim
}

export function previewPaymentSettlement(params: {
  family: MoneyFamily;
  students: readonly MoneyStudent[];
  sessions: readonly MoneySession[];
  payments: readonly MoneyPayment[];
  amountSantim: number;
}): PaymentSettlementPreview {
  const { family, students, sessions, payments, amountSantim } = params;

  const before = calculateFamilyLedger({ family, students, sessions, payments });
  if (amountSantim <= 0) {
    return {
      newlyPaidFullCount: 0,
      hasPartlyPaidSession: false,
      partlyPaidSessionNumber: null,
      creditAdded: 0,
      newBalanceOwed: before.balanceOwed,
      newCredit: before.credit,
    };
  }

  const after = calculateFamilyLedger({
    family,
    students,
    sessions,
    payments: [
      ...payments,
      {
        id: '__preview__',
        familyId: family.id,
        date: '9999-12-31',
        amount: amountSantim,
        createdAt: '9999-12-31T23:59:59.999Z',
      },
    ],
  });

  let newlyPaidFullCount = 0;
  let hasPartlyPaidSession = false;

  for (let i = 0; i < after.sessions.length; i += 1) {
    const prev = before.sessions[i];
    const next = after.sessions[i];
    if (prev.owed > 0 && next.owed === 0) {
      newlyPaidFullCount += 1;
    } else if (next.paid > prev.paid && next.owed > 0) {
      hasPartlyPaidSession = true;
    }
  }

  const partlyPaidSessionNumber = hasPartlyPaidSession ? newlyPaidFullCount + 1 : null;
  const creditAdded = Math.max(0, after.credit - before.credit);

  return {
    newlyPaidFullCount,
    hasPartlyPaidSession,
    partlyPaidSessionNumber,
    creditAdded,
    newBalanceOwed: after.balanceOwed,
    newCredit: after.credit,
  };
}

export function getLastSessionForStudent<T extends MoneySession>(
  sessions: readonly T[],
  studentId: string,
): T | null {
  const studentSessions = sortSessionsFifo(
    sessions.filter((s) => !s.deletedAt && s.studentId === studentId),
  );
  if (studentSessions.length === 0) {
    return null;
  }
  return studentSessions[studentSessions.length - 1];
}
