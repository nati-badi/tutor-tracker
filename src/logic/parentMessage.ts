import { formatEthiopianMonthDay } from './dates';
import { getItemDisplayName } from './settingsRules';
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
  parentName?: string;
}

export interface MessageStudent extends MoneyStudent {
  name: string;
}

export interface MessageSession extends MoneySession {
  subjectId?: string;
}

export interface MessageSubject {
  id: string;
  name?: string | null;
  nameAm?: string;
  nameEn?: string;
}

function formatMessageHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatStudentNamesPossessive(names: readonly string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return `የ${names[0]}`;
  if (names.length === 2) return `የ${names[0]} እና የ${names[1]}`;
  const leading = names
    .slice(0, -1)
    .map((name) => `የ${name}`)
    .join('፣ ');
  return `${leading} እና የ${names[names.length - 1]}`;
}

/**
 * Builds the Amharic parent summary message according to section 6 of docs/BRD.md.
 *
 * - Always in Amharic regardless of app language.
 * - Period starts at the first session that still has money owed (unpaid or partly paid)
 *   and ends today.
 * - Earned, paid, balance, and per-student blocks include only sessions that still have
 *   money owed, even if a fully paid session shares the same date as the first owed one.
 * - If nothing is owed, no dates, student blocks, or money lines are included; shows credit if any.
 */
export function buildParentMessage(params: {
  family: MessageFamily;
  students: readonly MessageStudent[];
  sessions: readonly MessageSession[];
  payments: readonly MoneyPayment[];
  subjects?: readonly MessageSubject[];
  today: string; // Gregorian YYYY-MM-DD
  paymentNote?: string;
  teacherName?: string;
  showEachLesson?: boolean;
}): string {
  const {
    family,
    students,
    sessions,
    payments,
    subjects = [],
    today,
    paymentNote,
    teacherName,
    showEachLesson = false,
  } = params;

  const ledger = calculateFamilyLedger({
    family,
    students,
    sessions,
    payments,
  });

  const trimmedParentName = family.parentName?.trim();
  const parentGreeting = trimmedParentName
    ? trimmedParentName
    : `የ${family.name} ቤተሰብ`;
  const greetingLine = `ሰላም ${parentGreeting}! እንዴት ነዎት?`;

  const trimmedPaymentNote = paymentNote?.trim() ?? '';
  const trimmedTeacherName = teacherName?.trim() ?? '';

  const owedSessions = ledger.sessions.filter((s) => s.owed > 0);

  if (owedSessions.length === 0) {
    if (ledger.credit > 0) {
      const creditLines = [
        'ምንም ቀሪ ሂሳብ የለም።',
        `ተጨማሪ የተከፈለ፦ ${formatBirr(ledger.credit)} ብር — ለቀጣይ ትምህርቶች ይቆጠራል።`,
      ].join('\n');
      const signOff = trimmedTeacherName
        ? `እናመሰግናለን!\n${trimmedTeacherName}`
        : 'እናመሰግናለን!';
      return [greetingLine, creditLines, signOff].join('\n\n');
    }

    const zeroBalanceBlock = trimmedTeacherName
      ? `ምንም ቀሪ ሂሳብ የለም። ስለ ክፍያዎ እናመሰግናለን!\n${trimmedTeacherName}`
      : 'ምንም ቀሪ ሂሳብ የለም። ስለ ክፍያዎ እናመሰግናለን!';
    return [greetingLine, zeroBalanceBlock].join('\n\n');
  }

  const fromDate = formatEthiopianMonthDay(owedSessions[0].session.date, 'am');
  const toDate = formatEthiopianMonthDay(today, 'am');

  const earned = owedSessions.reduce((sum, s) => sum + s.earned, 0);
  const paid = owedSessions.reduce((sum, s) => sum + s.paid, 0);
  const balance = Math.max(0, earned - paid);

  const subjectNameById = new Map(
    subjects.map((sub) => [sub.id, getItemDisplayName(sub, 'am')]),
  );
  const sessionById = new Map(sessions.map((s) => [s.id, s]));

  const familyStudents = students.filter((s) => s.familyId === family.id);
  const shownStudentNames: string[] = [];
  const studentBlocks: string[] = [];

  for (const student of familyStudents) {
    const studentOwedSessions = owedSessions.filter(
      (s) => s.session.studentId === student.id,
    );
    if (studentOwedSessions.length === 0) {
      continue;
    }

    shownStudentNames.push(student.name);

    const hours = studentOwedSessions.reduce((sum, s) => sum + s.session.hours, 0);
    const studentEarned = studentOwedSessions.reduce((sum, s) => sum + s.earned, 0);

    const subjectNames: string[] = [];
    for (const item of studentOwedSessions) {
      const orig = sessionById.get(item.session.id);
      const subName = orig?.subjectId ? subjectNameById.get(orig.subjectId) : undefined;
      if (subName && !subjectNames.includes(subName)) {
        subjectNames.push(subName);
      }
    }

    const lines: string[] = [
      `${student.name}፦ ${formatMessageHours(hours)} ሰዓት — ${formatBirr(studentEarned)} ብር`,
    ];

    if (subjectNames.length > 0) {
      lines.push(`ትምህርቶች፦ ${subjectNames.join('፣ ')}`);
    }

    if (showEachLesson) {
      for (const item of studentOwedSessions) {
        const orig = sessionById.get(item.session.id);
        const subName = orig?.subjectId ? subjectNameById.get(orig.subjectId) : undefined;
        const lessonDate = formatEthiopianMonthDay(item.session.date, 'am');
        const lessonParts = [
          lessonDate,
          ...(subName ? [subName] : []),
          `${formatMessageHours(item.session.hours)} ሰዓት`,
          `${formatBirr(item.earned)} ብር`,
        ];
        lines.push(lessonParts.join(' · '));
      }
    }

    studentBlocks.push(lines.join('\n'));
  }

  const headerLine = `${formatStudentNamesPossessive(shownStudentNames)} የትምህርት ማጠቃለያ (${fromDate} – ${toDate})፦`;

  const moneyBlock = [
    `ጠቅላላ ዋጋ፦ ${formatBirr(earned)} ብር`,
    `የተከፈለ፦ ${formatBirr(paid)} ብር`,
    `ቀሪ ሂሳብ፦ ${formatBirr(balance)} ብር`,
  ].join('\n');

  const parts: string[] = [greetingLine, headerLine, ...studentBlocks, moneyBlock];

  if (trimmedPaymentNote) {
    parts.push(trimmedPaymentNote);
  }

  parts.push(
    trimmedTeacherName ? `እናመሰግናለን!\n${trimmedTeacherName}` : 'እናመሰግናለን!',
  );

  return parts.join('\n\n');
}
