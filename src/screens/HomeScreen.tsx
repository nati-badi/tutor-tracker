import type {
  Family,
  MonthResult,
  Payment,
  Session,
  Student,
  Subject,
} from '../db/types';
import type { BackupReminderState } from '../logic/backup';
import { getTodayGregorian } from '../logic/dates';
import {
  calculateFamilyLedger,
  formatBirr,
  getLastSessionForStudent,
  type FamilyLedgerSummary,
} from '../logic/money';
import {
  evaluateTeachingMonth,
  getCurrentTeachingMonth,
} from '../logic/teachingMonth';

interface HomeScreenProps {
  families: Family[];
  students: Student[];
  subjects: Subject[];
  sessions: Session[];
  payments: Payment[];
  monthResults: MonthResult[];
  repeatingStudentIds: ReadonlySet<string>;
  seeding: boolean;
  backupReminder: BackupReminderState;
  onBackupNow: () => Promise<void>;
  onDismissBackupReminder: () => Promise<void>;
  onLoadDemoData: () => Promise<void>;
  onOpenLogSession: () => void;
  onOpenAddPayment: (familyId: string) => void;
  onOpenParentMessage: (family: Family) => void;
  onRepeatLastSession: (student: Student) => Promise<void>;
  onDismissMonthResult: (monthResultId: string) => Promise<void>;
}

function formatHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function getDueBannerReason(
  family: Family,
  ledger: FamilyLedgerSummary,
): { am: string; en: string } {
  if (family.dueRule === 'any') {
    return {
      am: 'አንድ ተማሪ ዙሩን ጨርሷል',
      en: 'A student finished their cycle',
    };
  }
  if (family.dueRule === 'familyHours') {
    const target = family.familyDueHours ?? 0;
    return {
      am: `ቤተሰቡ ${target} ሰዓት ደርሷል`,
      en: `Family reached ${target} hours`,
    };
  }
  const count = ledger.countingStudentIds.length;
  return {
    am: count === 1 ? 'ተማሪው ዙሩን ጨርሷል' : 'ሁሉም ተማሪዎች ዙራቸውን ጨርሰዋል',
    en: count === 1 ? 'Student finished cycle' : 'All students finished their cycle',
  };
}

export function HomeScreen({
  families,
  students,
  subjects,
  sessions,
  payments,
  monthResults,
  repeatingStudentIds,
  seeding,
  backupReminder,
  onBackupNow,
  onDismissBackupReminder,
  onLoadDemoData,
  onOpenLogSession,
  onOpenAddPayment,
  onOpenParentMessage,
  onRepeatLastSession,
  onDismissMonthResult,
}: HomeScreenProps) {
  const today = getTodayGregorian();
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  const familyLedgers = families
    .filter((f) => f.active)
    .map((family) => ({
      family,
      ledger: calculateFamilyLedger({ family, students, sessions, payments }),
    }));

  const dueFamilies = familyLedgers.filter((item) => item.ledger.isDue);

  return (
    <div className="space-y-4 pb-28">
      {/* Red due banners */}
      {dueFamilies.map(({ family, ledger }) => {
        const reason = getDueBannerReason(family, ledger);
        return (
          <div
            key={`due-${family.id}`}
            className="rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] px-4 py-3.5 shadow-sm"
          >
            <div className="text-[18px] font-bold leading-snug">
              ክፍያ ደርሷል! የ{family.name} ቤተሰብ፦ {reason.am}
            </div>
            <div className="text-[12px] opacity-90 mt-0.5">
              Payment due! {family.name}: {reason.en} ({formatBirr(ledger.balanceOwed)} Birr)
            </div>
          </div>
        );
      })}

      {/* Calm backup reminder banner */}
      {backupReminder.show && (
        <div className="rounded-2xl bg-white border border-[#D1E5E6] px-4 py-3.5 shadow-sm space-y-2.5">
          <div>
            <div className="text-[16px] font-bold text-[#1F3A3D] leading-snug">
              {backupReminder.neverBackedUp
                ? 'እስካሁን ምትኬ አልያዙም። አሁን ይያዙ?'
                : `የመጨረሻው ምትኬ ከ${backupReminder.daysSinceBackup} ቀናት በፊት ነበር። አሁን ይያዙ?`}
            </div>
            <div className="text-[12px] text-slate-500 mt-0.5">
              {backupReminder.neverBackedUp
                ? "You haven't backed up yet. Back up now?"
                : `The last backup was ${backupReminder.daysSinceBackup} days ago. Back up now?`}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void onBackupNow()}
              className="flex-1 min-h-[44px] rounded-xl bg-[#1F3A3D] text-white text-sm font-semibold cursor-pointer"
            >
              አሁን ምትኬ ያዝ · Back up now
            </button>
            <button
              type="button"
              onClick={() => void onDismissBackupReminder()}
              className="min-h-[44px] px-4 rounded-xl border border-[#D1E5E6] text-sm font-semibold text-slate-600 cursor-pointer"
            >
              በኋላ · Later
            </button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {familyLedgers.length === 0 ? (
        <section className="rounded-2xl bg-white border border-[#D1E5E6] p-6 text-center space-y-4 shadow-sm">
          <div className="space-y-1">
            <h2 className="text-[18px] font-bold text-[#1F3A3D]">ምንም መረጃ የለም</h2>
            <p className="text-[12px] text-slate-500">
              No families yet. Tap below to load sample demo data.
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadDemoData}
            disabled={seeding}
            className="w-full min-h-[52px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center active:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            <span className="block text-[18px] font-semibold leading-tight">
              {seeding ? 'በመጫን ላይ...' : 'የሙከራ መረጃ ጫን'}
            </span>
            <span className="block text-[12px] text-[#D1E5E6] mt-0.5">
              {seeding ? 'Loading...' : 'Load demo data'}
            </span>
          </button>
        </section>
      ) : (
        familyLedgers.map(({ family, ledger }) => {
          const familyStudents = students.filter(
            (s) => s.familyId === family.id && (s.active || ledger.countingStudentIds.includes(s.id)),
          );
          const summaryByStudentId = new Map(
            ledger.students.map((s) => [s.studentId, s]),
          );

          // Calm waiting line when dueRule === 'all', not due yet, and at least one student finished
          const readyStudents = familyStudents.filter(
            (s) => summaryByStudentId.get(s.id)?.hasFinishedCycle,
          );
          const waitingStudents = familyStudents.filter(
            (s) => !summaryByStudentId.get(s.id)?.hasFinishedCycle,
          );
          const showWaitingLine =
            !ledger.isDue &&
            family.dueRule === 'all' &&
            readyStudents.length > 0 &&
            waitingStudents.length > 0;

          return (
            <section
              key={family.id}
              className="rounded-2xl bg-white border border-[#D1E5E6] shadow-sm overflow-hidden"
            >
              {/* Family Header */}
              <div className="p-4 border-b border-[#D1E5E6] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[19px] font-bold text-[#1F3A3D] leading-tight">
                      {family.name}
                    </h2>
                    <p className="text-[12px] text-slate-500">ቤተሰብ · Family</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenAddPayment(family.id)}
                    className="min-h-[48px] px-4 rounded-xl bg-[#2C5357] text-white text-center shrink-0 active:opacity-90 cursor-pointer"
                  >
                    <span className="block text-[15px] font-semibold leading-tight">
                      ክፍያ ጨምር
                    </span>
                    <span className="block text-[11px] text-[#D1E5E6]">
                      Add payment
                    </span>
                  </button>
                </div>

                {/* Money tiles */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#FEF3C7] text-[#92400E] px-3.5 py-2.5">
                    <div className="text-[13px] font-semibold">ቀሪ ሂሳብ</div>
                    <div className="text-[11px] opacity-80">Balance owed</div>
                    <div className="text-[20px] font-bold mt-0.5">
                      {formatBirr(ledger.balanceOwed)} ብር
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#D1FAE5] text-[#065F46] px-3.5 py-2.5">
                    <div className="text-[13px] font-semibold">የተከፈለ</div>
                    <div className="text-[11px] opacity-80">Money received</div>
                    <div className="text-[20px] font-bold mt-0.5">
                      {formatBirr(ledger.totalPaid)} ብር
                    </div>
                  </div>
                </div>

                {ledger.credit > 0 && (
                  <div className="rounded-xl bg-[#D1FAE5] text-[#065F46] px-3.5 py-2 text-sm flex items-center justify-between">
                    <span>ቅድመ ክፍያ · Credit</span>
                    <span className="font-bold">{formatBirr(ledger.credit)} ብር</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onOpenParentMessage(family)}
                  className="w-full min-h-[48px] rounded-xl border border-[#2C5357] bg-[#EBF3F3] text-[#1F3A3D] px-4 py-2 text-center active:opacity-80 cursor-pointer"
                >
                  <span className="block text-[16px] font-semibold leading-tight">
                    ለወላጅ መልእክት
                  </span>
                  <span className="block text-[11px] text-slate-600">
                    Message parent
                  </span>
                </button>

                {showWaitingLine && (
                  <div className="rounded-xl bg-[#EBF3F3] text-[#1F3A3D] px-3.5 py-2.5 text-sm">
                    <div className="font-semibold">
                      {readyStudents.map((s) => s.name).join('፣ ')} ዝግጁ ነው፣{' '}
                      {waitingStudents
                        .map((s) => {
                          const st = summaryByStudentId.get(s.id);
                          return `${s.name} (${formatHours(st?.unpaidHours ?? 0)} / ${s.cycleHours})`;
                        })
                        .join('፣ ')}{' '}
                      በመጠበቅ ላይ
                    </div>
                    <div className="text-[12px] text-slate-600 mt-0.5">
                      {readyStudents.map((s) => s.name).join(', ')} ready, waiting for{' '}
                      {waitingStudents
                        .map((s) => {
                          const st = summaryByStudentId.get(s.id);
                          return `${s.name} (${formatHours(st?.unpaidHours ?? 0)} / ${s.cycleHours} hrs)`;
                        })
                        .join(', ')}
                    </div>
                  </div>
                )}
              </div>

              {/* Student rows */}
              <div className="divide-y divide-[#D1E5E6]">
                {familyStudents.map((student) => {
                  const summary = summaryByStudentId.get(student.id);
                  const unpaidHours = summary?.unpaidHours ?? 0;
                  const owed = summary?.owed ?? 0;
                  const completedCycles = summary?.completedCycles ?? 0;
                  const remainderHours = summary?.remainderHours ?? 0;
                  const progressPct =
                    student.cycleHours > 0
                      ? Math.min(100, (unpaidHours / student.cycleHours) * 100)
                      : 0;

                  const currentMonth = getCurrentTeachingMonth(
                    student,
                    sessions,
                    today,
                  );

                  const undismissedEnded = monthResults
                    .filter((mr) => mr.studentId === student.id && !mr.dismissed)
                    .sort((a, b) => b.monthStart.localeCompare(a.monthStart))[0];

                  const endedEval = undismissedEnded
                    ? evaluateTeachingMonth({
                        monthStart: undismissedEnded.monthStart,
                        monthEnd: undismissedEnded.monthEnd,
                        expectedHours: undismissedEnded.expectedHours,
                        doneHours: undismissedEnded.doneHours,
                      })
                    : null;

                  const lastSession = getLastSessionForStudent(sessions, student.id);
                  const lastSubject = lastSession
                    ? subjectById.get(lastSession.subjectId)
                    : null;
                  const isRepeating = repeatingStudentIds.has(student.id);

                  return (
                    <div key={student.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[18px] font-bold text-[#1E293B] leading-tight">
                            {student.name}
                          </div>
                          <div className="text-[12px] text-slate-500">
                            {completedCycles >= 1
                              ? `${completedCycles} ዙር + ${formatHours(remainderHours)} ሰዓት · ${completedCycles} cycle + ${formatHours(remainderHours)} hrs`
                              : `${formatHours(unpaidHours)} / ${student.cycleHours} ሰዓት · ${formatHours(unpaidHours)} / ${student.cycleHours} hrs`}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[16px] font-bold text-[#92400E]">
                            {formatBirr(owed)} ብር
                          </div>
                          <div className="text-[11px] text-slate-500">ያልተከፈለ / owed</div>
                        </div>
                      </div>

                      {/* Cycle progress bar */}
                      <div className="h-2.5 w-full rounded-full bg-[#EBF3F3] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            summary?.hasFinishedCycle
                              ? 'bg-[#991B1B]'
                              : 'bg-[#2C5357]'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      {/* Teaching month line */}
                      <div className="text-[13px] text-[#2C5357] flex items-center justify-between gap-2">
                        <span>
                          የወሩ ትምህርት፦ {formatHours(currentMonth.doneHours)} /{' '}
                          {currentMonth.expectedHours} ሰዓት · {currentMonth.daysLeft} ቀን ቀረ
                        </span>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {currentMonth.daysLeft}d left
                        </span>
                      </div>

                      {/* Last ended month result */}
                      {undismissedEnded && endedEval && (
                        <div className="rounded-lg bg-[#EBF3F3] px-3 py-2 flex items-center justify-between gap-2 text-sm">
                          <div>
                            {endedEval.status === 'late' && (
                              <>
                                <div className="font-semibold text-[#991B1B]">
                                  ያለፈው ወር፦ {formatHours(endedEval.lateHours)} ሰዓት ዘግይቷል
                                </div>
                                <div className="text-[11px] text-slate-600">
                                  Last month: {formatHours(endedEval.lateHours)} hours late
                                </div>
                              </>
                            )}
                            {endedEval.status === 'early' && (
                              <>
                                <div className="font-semibold text-[#065F46]">
                                  ያለፈው ወር፦ {formatHours(endedEval.earlyHours)} ሰዓት ቀድሟል
                                </div>
                                <div className="text-[11px] text-slate-600">
                                  Last month: {formatHours(endedEval.earlyHours)} hours early
                                </div>
                              </>
                            )}
                            {endedEval.status === 'on_track' && (
                              <>
                                <div className="font-semibold text-[#065F46]">
                                  ያለፈው ወር፦ በሰዓቱ ({formatHours(endedEval.doneHours)} ሰዓት)
                                </div>
                                <div className="text-[11px] text-slate-600">
                                  Last month: On track
                                </div>
                              </>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDismissMonthResult(undismissedEnded.id)}
                            className="min-h-[36px] px-3 rounded-lg bg-white border border-[#D1E5E6] text-xs font-semibold text-[#1F3A3D] cursor-pointer"
                          >
                            እሺ · OK
                          </button>
                        </div>
                      )}

                      {/* Repeat last session button */}
                      <button
                        type="button"
                        disabled={!lastSession || isRepeating}
                        onClick={() => onRepeatLastSession(student)}
                        className="w-full min-h-[48px] rounded-xl border border-[#2C5357] bg-[#EBF3F3] text-[#1F3A3D] px-4 py-2.5 text-left flex items-center justify-between gap-2 active:opacity-80 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <div>
                          <div className="text-[15px] font-semibold leading-tight">
                            {isRepeating
                              ? 'በመመዝገብ ላይ...'
                              : 'የመጨረሻውን ክፍለ ጊዜ ድገም'}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {lastSession
                              ? `Repeat last: ${lastSubject?.nameAm ?? ''} · ${lastSession.hours} ሰዓት`
                              : 'Repeat last session (no sessions yet)'}
                          </div>
                        </div>
                        <span className="text-lg font-bold text-[#2C5357]">↻</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}

      {/* Big round + button */}
      <button
        type="button"
        onClick={onOpenLogSession}
        aria-label="Log a session"
        className="fixed bottom-20 right-5 w-16 h-16 rounded-full bg-[#1F3A3D] text-white text-3xl font-bold shadow-lg flex items-center justify-center active:scale-95 transition cursor-pointer z-20"
      >
        +
      </button>
    </div>
  );
}
