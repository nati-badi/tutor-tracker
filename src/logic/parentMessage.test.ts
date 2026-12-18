import { describe, expect, it } from 'vitest';
import { birrToSantim, type MoneyPayment, type MoneySession } from './money';
import {
  buildParentMessage,
  type MessageFamily,
  type MessageStudent,
} from './parentMessage';

const demoFamily: MessageFamily = {
  id: 'fam-1',
  name: 'Demo Family',
  dueRule: 'all',
};

const studentA: MessageStudent = {
  id: 'stu-a',
  familyId: 'fam-1',
  name: 'Student A',
  cycleHours: 12,
  active: true,
};

const studentB: MessageStudent = {
  id: 'stu-b',
  familyId: 'fam-1',
  name: 'Student B',
  cycleHours: 12,
  active: true,
};

function makeSession(
  id: string,
  studentId: string,
  date: string,
  hours: number,
  priceBirr: number,
  createdAt: string,
): MoneySession {
  return {
    id,
    studentId,
    date,
    hours,
    pricePerHour: birrToSantim(priceBirr),
    createdAt,
  };
}

describe('buildParentMessage', () => {
  it('matches section 6 format for unpaid sessions across two students', () => {
    const sessions: MoneySession[] = [
      makeSession('s1', 'stu-a', '2026-11-26', 1, 475, '2026-11-26T10:00:00Z'),
      makeSession('s2', 'stu-b', '2026-11-28', 1.5, 450, '2026-11-28T10:00:00Z'),
    ];

    const message = buildParentMessage({
      family: demoFamily,
      students: [studentA, studentB],
      sessions,
      payments: [],
      today: '2026-12-13',
    });

    expect(message).toBe(
      'ሰላም! የDemo Family ቤተሰብ የትምህርት ማጠቃለያ (17 ኅዳር 2019 – 4 ታኅሣሥ 2019)፦ Student A: 1 ሰዓት፣ Student B: 1.5 ሰዓት። ጠቅላላ ዋጋ፦ 1,150 ብር። የተከፈለ፦ 0 ብር። ቀሪ ሂሳብ፦ 1,150 ብር። እናመሰግናለን!',
    );
  });

  it('includes only unpaid and partly paid sessions, excluding fully paid sessions on the same date', () => {
    const sessions: MoneySession[] = [
      // Fully paid on 2026-12-07
      makeSession('s1', 'stu-a', '2026-12-07', 1, 475, '2026-12-07T09:00:00Z'),
      // Partly paid on 2026-12-07 (275 paid, 175 owed)
      makeSession('s2', 'stu-b', '2026-12-07', 1, 450, '2026-12-07T10:00:00Z'),
      // Unpaid on 2026-12-11
      makeSession('s3', 'stu-a', '2026-12-11', 1, 475, '2026-12-11T10:00:00Z'),
    ];
    const payments: MoneyPayment[] = [
      {
        id: 'p1',
        familyId: 'fam-1',
        date: '2026-12-08',
        amount: birrToSantim(750), // 475 covers s1, 275 covers part of s2
        createdAt: '2026-12-08T10:00:00Z',
      },
    ];

    const message = buildParentMessage({
      family: demoFamily,
      students: [studentA, studentB],
      sessions,
      payments,
      today: '2026-12-13',
    });

    // Only s2 (450, paid 275) and s3 (475, paid 0) are included:
    // earned = 925, paid = 275, balance = 650
    expect(message).toBe(
      'ሰላም! የDemo Family ቤተሰብ የትምህርት ማጠቃለያ (28 ኅዳር 2019 – 4 ታኅሣሥ 2019)፦ Student A: 1 ሰዓት፣ Student B: 1 ሰዓት። ጠቅላላ ዋጋ፦ 925 ብር። የተከፈለ፦ 275 ብር። ቀሪ ሂሳብ፦ 650 ብር። እናመሰግናለን!',
    );
  });

  it('omits dates and hours when nothing is owed and has no credit', () => {
    const sessions: MoneySession[] = [
      makeSession('s1', 'stu-a', '2026-11-26', 1, 475, '2026-11-26T10:00:00Z'),
    ];
    const payments: MoneyPayment[] = [
      {
        id: 'p1',
        familyId: 'fam-1',
        date: '2026-11-27',
        amount: birrToSantim(475),
        createdAt: '2026-11-27T10:00:00Z',
      },
    ];

    const message = buildParentMessage({
      family: demoFamily,
      students: [studentA, studentB],
      sessions,
      payments,
      today: '2026-12-13',
    });

    expect(message).toBe(
      'ሰላም! የDemo Family ቤተሰብ የትምህርት ማጠቃለያ፦ ምንም ቀሪ ሂሳብ የለም። እናመሰግናለን!',
    );
  });

  it('shows credit without negative numbers when overpaid', () => {
    const sessions: MoneySession[] = [
      makeSession('s1', 'stu-a', '2026-11-26', 1, 475, '2026-11-26T10:00:00Z'),
    ];
    const payments: MoneyPayment[] = [
      {
        id: 'p1',
        familyId: 'fam-1',
        date: '2026-11-27',
        amount: birrToSantim(1000),
        createdAt: '2026-11-27T10:00:00Z',
      },
    ];

    const message = buildParentMessage({
      family: demoFamily,
      students: [studentA, studentB],
      sessions,
      payments,
      today: '2026-12-13',
    });

    expect(message).toBe(
      'ሰላም! የDemo Family ቤተሰብ የትምህርት ማጠቃለያ፦ ምንም ቀሪ ሂሳብ የለም። ተጨማሪ የተከፈለ፦ 525 ብር። እናመሰግናለን!',
    );
  });

  it('works for a single student with owed sessions', () => {
    const sessions: MoneySession[] = [
      makeSession('s1', 'stu-a', '2026-12-13', 2, 475, '2026-12-13T10:00:00Z'),
    ];

    const message = buildParentMessage({
      family: demoFamily,
      students: [studentA],
      sessions,
      payments: [],
      today: '2026-12-15',
    });

    expect(message).toBe(
      'ሰላም! የDemo Family ቤተሰብ የትምህርት ማጠቃለያ (4 ታኅሣሥ 2019 – 6 ታኅሣሥ 2019)፦ Student A: 2 ሰዓት። ጠቅላላ ዋጋ፦ 950 ብር። የተከፈለ፦ 0 ብር። ቀሪ ሂሳብ፦ 950 ብር። እናመሰግናለን!',
    );
  });
});
