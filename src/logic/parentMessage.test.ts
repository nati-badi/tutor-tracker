import { describe, expect, it } from 'vitest';
import { birrToSantim, type MoneyPayment } from './money';
import {
  buildParentMessage,
  type MessageFamily,
  type MessageSession,
  type MessageStudent,
  type MessageSubject,
} from './parentMessage';

const demoFamily: MessageFamily = {
  id: 'fam-1',
  name: 'Demo Family',
  dueRule: 'all',
};

const demoFamilyWithParent: MessageFamily = {
  id: 'fam-1',
  name: 'Demo Family',
  parentName: 'Parent A',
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

const studentC: MessageStudent = {
  id: 'stu-c',
  familyId: 'fam-1',
  name: 'Student C',
  cycleHours: 12,
  active: true,
};

const subjects: MessageSubject[] = [
  { id: 'sub-math', nameAm: 'ሂሳብ' },
  { id: 'sub-chem', nameAm: 'ኬሚስትሪ' },
  { id: 'sub-econ', nameAm: 'ኢኮኖሚክስ' },
  { id: 'sub-phys', nameAm: 'ፊዚክስ' },
];

function makeSession(
  id: string,
  studentId: string,
  subjectId: string,
  date: string,
  hours: number,
  priceBirr: number,
  createdAt: string,
): MessageSession {
  return {
    id,
    studentId,
    subjectId,
    date,
    hours,
    pricePerHour: birrToSantim(priceBirr),
    createdAt,
  };
}

describe('buildParentMessage', () => {
  it('formats partial payment with two students and excludes fully paid sessions on the same date', () => {
    const sessions: MessageSession[] = [
      // Fully paid on 2026-12-16 (ታኅሣሥ 7)
      makeSession(
        's0',
        'stu-a',
        'sub-phys',
        '2026-12-16',
        1,
        475,
        '2026-12-16T08:00:00Z',
      ),
      // Partly paid on 2026-12-16 (ታኅሣሥ 7): 450 earned, 275 paid, 175 owed
      makeSession(
        's1',
        'stu-b',
        'sub-math',
        '2026-12-16',
        1,
        450,
        '2026-12-16T09:00:00Z',
      ),
      // Unpaid sessions
      makeSession(
        's2',
        'stu-a',
        'sub-math',
        '2026-12-18',
        1.5,
        475,
        '2026-12-18T10:00:00Z',
      ),
      makeSession(
        's3',
        'stu-a',
        'sub-chem',
        '2026-12-20',
        1.5,
        475,
        '2026-12-20T10:00:00Z',
      ),
      makeSession(
        's4',
        'stu-b',
        'sub-econ',
        '2026-12-22',
        2,
        450,
        '2026-12-22T10:00:00Z',
      ),
    ];

    const payments: MoneyPayment[] = [
      {
        id: 'p1',
        familyId: 'fam-1',
        date: '2026-12-17',
        amount: birrToSantim(750), // 475 covers s0, 275 covers part of s1
        createdAt: '2026-12-17T10:00:00Z',
      },
    ];

    const message = buildParentMessage({
      family: demoFamilyWithParent,
      students: [studentA, studentB],
      sessions,
      payments,
      subjects,
      today: '2026-12-22', // ታኅሣሥ 13
      paymentNote: 'Demo payment note',
      teacherName: 'Teacher Demo',
    });

    // Owed sessions: s1 (B: 1h, 450, paid 275), s2 (A: 1.5h, 712.5), s3 (A: 1.5h, 712.5), s4 (B: 2h, 900)
    // Student A: 3h, 1,425 | Student B: 3h, 1,350 | Total earned: 2,775 | Paid: 275 | Balance: 2,500
    expect(message).toBe(
      [
        'ሰላም ወ/ሮ Parent A! እንዴት ነዎት?',
        'የStudent A እና የStudent B የትምህርት ማጠቃለያ (ታኅሣሥ 7 – ታኅሣሥ 13)፦',
        'Student A፦ 3 ሰዓት — 1,425 ብር\nትምህርቶች፦ ሂሳብ፣ ኬሚስትሪ',
        'Student B፦ 3 ሰዓት — 1,350 ብር\nትምህርቶች፦ ሂሳብ፣ ኢኮኖሚክስ',
        'ጠቅላላ ዋጋ፦ 2,775 ብር\nየተከፈለ፦ 275 ብር\nቀሪ ሂሳብ፦ 2,500 ብር',
        'Demo payment note',
        'እናመሰግናለን!\nTeacher Demo',
      ].join('\n\n'),
    );
  });

  it('removes period and money lines when balance is zero', () => {
    const sessions: MessageSession[] = [
      makeSession(
        's1',
        'stu-a',
        'sub-math',
        '2026-12-16',
        1,
        475,
        '2026-12-16T10:00:00Z',
      ),
    ];
    const payments: MoneyPayment[] = [
      {
        id: 'p1',
        familyId: 'fam-1',
        date: '2026-12-17',
        amount: birrToSantim(475),
        createdAt: '2026-12-17T10:00:00Z',
      },
    ];

    const message = buildParentMessage({
      family: demoFamily,
      students: [studentA, studentB],
      sessions,
      payments,
      subjects,
      today: '2026-12-22',
    });

    expect(message).toBe(
      'ሰላም የDemo Family ቤተሰብ! እንዴት ነዎት?\n\nምንም ቀሪ ሂሳብ የለም። ስለ ክፍያዎ እናመሰግናለን!',
    );
    expect(message).not.toContain('ጠቅላላ ዋጋ');
    expect(message).not.toContain('የተከፈለ');
    expect(message).not.toContain('ቀሪ ሂሳብ፦');
    expect(message).not.toContain('ታኅሣሥ');
  });

  it('shows credit politely without negative numbers when overpaid', () => {
    const sessions: MessageSession[] = [
      makeSession(
        's1',
        'stu-a',
        'sub-math',
        '2026-12-16',
        1,
        475,
        '2026-12-16T10:00:00Z',
      ),
    ];
    const payments: MoneyPayment[] = [
      {
        id: 'p1',
        familyId: 'fam-1',
        date: '2026-12-17',
        amount: birrToSantim(1500),
        createdAt: '2026-12-17T10:00:00Z',
      },
    ];

    const message = buildParentMessage({
      family: demoFamilyWithParent,
      students: [studentA, studentB],
      sessions,
      payments,
      subjects,
      today: '2026-12-22',
    });

    expect(message).toBe(
      [
        'ሰላም ወ/ሮ Parent A! እንዴት ነዎት?',
        'ምንም ቀሪ ሂሳብ የለም።\nተጨማሪ የተከፈለ፦ 1,025 ብር — ለቀጣይ ትምህርቶች ይቆጠራል።',
        'እናመሰግናለን!',
      ].join('\n\n'),
    );
    expect(message).not.toMatch(/-\d/);
  });

  it('formats message for one student and omits students with no owed sessions', () => {
    const sessions: MessageSession[] = [
      makeSession(
        's1',
        'stu-a',
        'sub-math',
        '2026-12-16',
        2.5,
        475,
        '2026-12-16T10:00:00Z',
      ),
    ];

    const message = buildParentMessage({
      family: demoFamily,
      students: [studentA, studentB],
      sessions,
      payments: [],
      subjects,
      today: '2026-12-22',
    });

    expect(message).toBe(
      [
        'ሰላም የDemo Family ቤተሰብ! እንዴት ነዎት?',
        'የStudent A የትምህርት ማጠቃለያ (ታኅሣሥ 7 – ታኅሣሥ 13)፦',
        'Student A፦ 2.5 ሰዓት — 1,187.5 ብር\nትምህርቶች፦ ሂሳብ',
        'ጠቅላላ ዋጋ፦ 1,187.5 ብር\nየተከፈለ፦ 0 ብር\nቀሪ ሂሳብ፦ 1,187.5 ብር',
        'እናመሰግናለን!',
      ].join('\n\n'),
    );
    expect(message).not.toContain('Student B');
  });

  it('formats message for three students joined with ፣ and እና', () => {
    const sessions: MessageSession[] = [
      makeSession(
        's1',
        'stu-a',
        'sub-math',
        '2026-12-16',
        1,
        475,
        '2026-12-16T10:00:00Z',
      ),
      makeSession(
        's2',
        'stu-b',
        'sub-chem',
        '2026-12-18',
        1,
        450,
        '2026-12-18T10:00:00Z',
      ),
      makeSession(
        's3',
        'stu-c',
        'sub-phys',
        '2026-12-20',
        1,
        425,
        '2026-12-20T10:00:00Z',
      ),
    ];

    const message = buildParentMessage({
      family: demoFamily,
      students: [studentA, studentB, studentC],
      sessions,
      payments: [],
      subjects,
      today: '2026-12-22',
    });

    expect(message).toContain(
      'የStudent A፣ የStudent B እና የStudent C የትምህርት ማጠቃለያ (ታኅሣሥ 7 – ታኅሣሥ 13)፦',
    );
    expect(message).toContain('Student A፦ 1 ሰዓት — 475 ብር');
    expect(message).toContain('Student B፦ 1 ሰዓት — 450 ብር');
    expect(message).toContain('Student C፦ 1 ሰዓት — 425 ብር');
    expect(message).toContain('ጠቅላላ ዋጋ፦ 1,350 ብር');
  });

  it('ensures per-student amounts always add up to ጠቅላላ ዋጋ', () => {
    const sessions: MessageSession[] = [
      makeSession(
        's1',
        'stu-a',
        'sub-math',
        '2026-12-16',
        1,
        475,
        '2026-12-16T09:00:00Z',
      ),
      makeSession(
        's2',
        'stu-b',
        'sub-chem',
        '2026-12-16',
        1.5,
        450,
        '2026-12-16T10:00:00Z',
      ),
      makeSession(
        's3',
        'stu-a',
        'sub-chem',
        '2026-12-19',
        2,
        475,
        '2026-12-19T10:00:00Z',
      ),
      makeSession(
        's4',
        'stu-b',
        'sub-econ',
        '2026-12-21',
        1,
        450,
        '2026-12-21T10:00:00Z',
      ),
    ];
    const payments: MoneyPayment[] = [
      {
        id: 'p1',
        familyId: 'fam-1',
        date: '2026-12-17',
        amount: birrToSantim(600), // Pays s1 (475) in full, 125 of s2
        createdAt: '2026-12-17T10:00:00Z',
      },
    ];

    const message = buildParentMessage({
      family: demoFamily,
      students: [studentA, studentB],
      sessions,
      payments,
      subjects,
      today: '2026-12-22',
    });

    const studentAmountMatches = [
      ...message.matchAll(/ሰዓት — ([\d,]+(?:\.\d+)?) ብር/g),
    ];
    expect(studentAmountMatches.length).toBe(2);

    const sumOfStudentAmounts = studentAmountMatches.reduce(
      (sum, m) => sum + Number(m[1].replace(/,/g, '')),
      0,
    );

    const totalEarnedMatch = message.match(/ጠቅላላ ዋጋ፦ ([\d,]+(?:\.\d+)?) ብር/);
    expect(totalEarnedMatch).not.toBeNull();
    const totalEarned = Number(totalEarnedMatch![1].replace(/,/g, ''));

    expect(sumOfStudentAmounts).toBe(totalEarned);
    expect(totalEarned).toBe(2075); // s2 (675) + s3 (950) + s4 (450)
  });

  it('never shows negative numbers in any balance or credit state', () => {
    const sessions: MessageSession[] = [
      makeSession(
        's1',
        'stu-a',
        'sub-math',
        '2026-12-16',
        1,
        475,
        '2026-12-16T10:00:00Z',
      ),
    ];

    const scenarios: MoneyPayment[][] = [
      [],
      [
        {
          id: 'p1',
          familyId: 'fam-1',
          date: '2026-12-17',
          amount: birrToSantim(200),
          createdAt: '2026-12-17T10:00:00Z',
        },
      ],
      [
        {
          id: 'p1',
          familyId: 'fam-1',
          date: '2026-12-17',
          amount: birrToSantim(475),
          createdAt: '2026-12-17T10:00:00Z',
        },
      ],
      [
        {
          id: 'p1',
          familyId: 'fam-1',
          date: '2026-12-17',
          amount: birrToSantim(5000),
          createdAt: '2026-12-17T10:00:00Z',
        },
      ],
    ];

    for (const payments of scenarios) {
      const msg = buildParentMessage({
        family: demoFamily,
        students: [studentA, studentB],
        sessions,
        payments,
        subjects,
        today: '2026-12-22',
      });
      expect(msg).not.toMatch(/-\d/);
    }
  });

  it('adds one line per lesson under each student when showEachLesson is enabled', () => {
    const sessions: MessageSession[] = [
      makeSession(
        's1',
        'stu-a',
        'sub-math',
        '2026-12-16', // ታኅሣሥ 7
        1,
        475,
        '2026-12-16T10:00:00Z',
      ),
      makeSession(
        's2',
        'stu-a',
        'sub-chem',
        '2026-12-18', // ታኅሣሥ 9
        1.5,
        475,
        '2026-12-18T10:00:00Z',
      ),
      makeSession(
        's3',
        'stu-b',
        'sub-econ',
        '2026-12-22', // ታኅሣሥ 13
        1,
        450,
        '2026-12-22T10:00:00Z',
      ),
    ];

    const withoutLessons = buildParentMessage({
      family: demoFamily,
      students: [studentA, studentB],
      sessions,
      payments: [],
      subjects,
      today: '2026-12-22',
    });

    expect(withoutLessons).not.toContain('ታኅሣሥ 7 · ሂሳብ · 1 ሰዓት · 475 ብር');

    const withLessons = buildParentMessage({
      family: demoFamily,
      students: [studentA, studentB],
      sessions,
      payments: [],
      subjects,
      today: '2026-12-22',
      showEachLesson: true,
    });

    expect(withLessons).toContain(
      [
        'Student A፦ 2.5 ሰዓት — 1,187.5 ብር',
        'ትምህርቶች፦ ሂሳብ፣ ኬሚስትሪ',
        'ታኅሣሥ 7 · ሂሳብ · 1 ሰዓት · 475 ብር',
        'ታኅሣሥ 9 · ኬሚስትሪ · 1.5 ሰዓት · 712.5 ብር',
      ].join('\n'),
    );
    expect(withLessons).toContain(
      [
        'Student B፦ 1 ሰዓት — 450 ብር',
        'ትምህርቶች፦ ኢኮኖሚክስ',
        'ታኅሣሥ 13 · ኢኮኖሚክስ · 1 ሰዓት · 450 ብር',
      ].join('\n'),
    );
  });
});
