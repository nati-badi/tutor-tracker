import { formatEthiopianDate } from './dates';
import {
  calculateFamilyLedger,
  formatBirr,
  type MoneyFamily,
  type MoneyPayment,
  type MoneySession,
  type MoneyStudent,
} from './money';

export interface MessageFamily extends MoneyFamily {
  name: string;
}

export interface MessageStudent extends MoneyStudent {
  name: string;
}

function formatMessageHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/**
 * Builds the Amharic parent summary message according to section 6 of docs/BRD.md.
 *
 * - Period starts at the first session that still has money owed (unpaid or partly paid)
 *   and ends today.
 * - Earned, paid, balance, and student hours include only sessions that still have
 *   money owed, even if a fully paid session shares the same date as the first owed one.
 * - If nothing is owed, no dates or hours are included; shows credit if any.
 */
export function buildParentMessage(params: {
  family: MessageFamily;
  students: readonly MessageStudent[];
  sessions: readonly MoneySession[];
  payments: readonly MoneyPayment[];
  today: string; // Gregorian YYYY-MM-DD
}): string {
  const { family, students, sessions, payments, today } = params;

  const ledger = calculateFamilyLedger({
    family,
    students,
    sessions,
    payments,
  });

  const owedSessions = ledger.sessions.filter((s) => s.owed > 0);

  if (owedSessions.length === 0) {
    if (ledger.credit > 0) {
      return `ሰላም! የ${family.name} ቤተሰብ የትምህርት ማጠቃለያ፦ ምንም ቀሪ ሂሳብ የለም። ተጨማሪ የተከፈለ፦ ${formatBirr(ledger.credit)} ብር። እናመሰግናለን!`;
    }
    return `ሰላም! የ${family.name} ቤተሰብ የትምህርት ማጠቃለያ፦ ምንም ቀሪ ሂሳብ የለም። እናመሰግናለን!`;
  }

  const fromDate = formatEthiopianDate(owedSessions[0].session.date, 'am');
  const toDate = formatEthiopianDate(today, 'am');

  const earned = owedSessions.reduce((sum, s) => sum + s.earned, 0);
  const paid = owedSessions.reduce((sum, s) => sum + s.paid, 0);
  const balance = Math.max(0, earned - paid);

  const familyStudents = students.filter((s) => s.familyId === family.id);
  const studentParts: string[] = [];

  for (const student of familyStudents) {
    const studentOwedSessions = owedSessions.filter(
      (s) => s.session.studentId === student.id,
    );
    if (studentOwedSessions.length === 0) {
      continue;
    }
    const hours = studentOwedSessions.reduce((sum, s) => sum + s.session.hours, 0);
    studentParts.push(`${student.name}: ${formatMessageHours(hours)} ሰዓት`);
  }

  const studentList = studentParts.join('፣ ');

  return `ሰላም! የ${family.name} ቤተሰብ የትምህርት ማጠቃለያ (${fromDate} – ${toDate})፦ ${studentList}። ጠቅላላ ዋጋ፦ ${formatBirr(earned)} ብር። የተከፈለ፦ ${formatBirr(paid)} ብር። ቀሪ ሂሳብ፦ ${formatBirr(balance)} ብር። እናመሰግናለን!`;
}
