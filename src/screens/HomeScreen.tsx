import type {
  Family,
  MonthResult,
  Payment,
  Session,
  Student,
  Subject,
} from '../db/types';
import { getLocalizedName, useI18n } from '../i18n';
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
  const { lang, t } = useI18n();
  const today = getTodayGregorian();
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  const familyLedgers = families
    .filter((f) => f.active)
    .map((family) => ({
      family,
      ledger: calculateFamilyLedger({ family, students, sessions, payments }),
    }));

  const dueFamilies = familyLedgers.filter((item) => item.ledger.isDue);

  function getDueReason(family: Family, ledger: FamilyLedgerSummary): string {
    if (family.dueRule === 'any') {
      return t('home.dueReasonAny');
    }
    if (family.dueRule === 'familyHours') {
      return t('home.dueReasonFamilyHours', {
        hours: family.familyDueHours ?? 0,
      });
    }
    return ledger.countingStudentIds.length === 1
      ? t('home.dueReasonOne')
      : t('home.dueReasonAll');
  }

  const listSeparator = lang === 'am' ? '፣ ' : ', ';

  return (
    <div className="space-y-4 pb-28">
      {/* Red due banners */}
      {dueFamilies.map(({ family, ledger }) => {
        const reason = getDueReason(family, ledger);
        return (
          <div
            key={`due-${family.id}`}
            className="rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] px-4 py-3.5 shadow-sm"
          >
            <div className="text-[17px] font-bold leading-snug">
              {t('home.dueBanner', {
                family: family.name,
                reason,
                amount: formatBirr(ledger.balanceOwed),
              })}
            </div>
          </div>
        );
      })}

      {/* Calm backup reminder banner */}
      {backupReminder.show && (
        <div className="rounded-2xl bg-white border border-[#D1E5E6] px-4 py-3.5 shadow-sm space-y-2.5">
          <div className="text-[16px] font-bold text-[#1F3A3D] leading-snug">
            {backupReminder.neverBackedUp
              ? t('home.backupNever')
              : t('home.backupDaysAgo', { days: backupReminder.daysSinceBackup })}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void onBackupNow()}
              className="flex-1 min-h-[44px] rounded-xl bg-[#1F3A3D] text-white text-sm font-semibold cursor-pointer"
            >
              {t('home.backupNow')}
            </button>
            <button
              type="button"
              onClick={() => void onDismissBackupReminder()}
              className="min-h-[44px] px-4 rounded-xl border border-[#D1E5E6] text-sm font-semibold text-slate-600 cursor-pointer"
            >
              {t('home.later')}
            </button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {familyLedgers.length === 0 ? (
        <section className="rounded-2xl bg-white border border-[#D1E5E6] p-6 text-center space-y-4 shadow-sm">
          <div className="space-y-1">
            <h2 className="text-[18px] font-bold text-[#1F3A3D]">
              {t('home.emptyTitle')}
            </h2>
            <p className="text-[13px] text-slate-500">{t('home.emptySubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onLoadDemoData}
            disabled={seeding}
            className="w-full min-h-[52px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center text-[17px] font-semibold active:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            {seeding ? t('common.loading') : t('common.loadDemoData')}
          </button>
        </section>
      ) : (
        familyLedgers.map(({ family, ledger }) => {
          const familyStudents = students.filter(
            (s) =>
              s.familyId === family.id &&
              (s.active || ledger.countingStudentIds.includes(s.id)),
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
                    <p className="text-[12px] text-slate-500">{t('home.family')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenAddPayment(family.id)}
                    className="min-h-[48px] px-4 rounded-xl bg-[#2C5357] text-white text-[15px] font-semibold text-center shrink-0 active:opacity-90 cursor-pointer"
                  >
                    {t('home.addPayment')}
                  </button>
                </div>

                {/* Money tiles */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#FEF3C7] text-[#92400E] px-3.5 py-2.5">
                    <div className="text-[13px] font-semibold">
                      {t('home.balanceOwed')}
                    </div>
                    <div className="text-[20px] font-bold mt-0.5">
                      {formatBirr(ledger.balanceOwed)} {t('common.birr')}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#D1FAE5] text-[#065F46] px-3.5 py-2.5">
                    <div className="text-[13px] font-semibold">
                      {t('home.moneyReceived')}
                    </div>
                    <div className="text-[20px] font-bold mt-0.5">
                      {formatBirr(ledger.totalPaid)} {t('common.birr')}
                    </div>
                  </div>
                </div>

                {ledger.credit > 0 && (
                  <div className="rounded-xl bg-[#D1FAE5] text-[#065F46] px-3.5 py-2 text-sm flex items-center justify-between">
                    <span>{t('home.credit')}</span>
                    <span className="font-bold">
                      {formatBirr(ledger.credit)} {t('common.birr')}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onOpenParentMessage(family)}
                  className="w-full min-h-[48px] rounded-xl border border-[#2C5357] bg-[#EBF3F3] text-[#1F3A3D] px-4 py-2 text-center text-[16px] font-semibold active:opacity-80 cursor-pointer"
                >
                  {t('home.messageParent')}
                </button>

                {showWaitingLine && (
                  <div className="rounded-xl bg-[#EBF3F3] text-[#1F3A3D] px-3.5 py-2.5 text-sm font-semibold">
                    {t('home.waitingLine', {
                      ready: readyStudents.map((s) => s.name).join(listSeparator),
                      waiting: waitingStudents
                        .map((s) => {
                          const st = summaryByStudentId.get(s.id);
                          return `${s.name} (${formatHours(st?.unpaidHours ?? 0)} / ${s.cycleHours})`;
                        })
                        .join(listSeparator),
                    })}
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
                              ? t('home.cyclePlusHours', {
                                  cycles: completedCycles,
                                  hours: formatHours(remainderHours),
                                })
                              : t('home.cycleProgress', {
                                  unpaid: formatHours(unpaidHours),
                                  cycle: student.cycleHours,
                                })}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[16px] font-bold text-[#92400E]">
                            {formatBirr(owed)} {t('common.birr')}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {t('home.owed')}
                          </div>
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
                      <div className="text-[13px] text-[#2C5357]">
                        {t('home.monthLine', {
                          done: formatHours(currentMonth.doneHours),
                          expected: currentMonth.expectedHours,
                          days: currentMonth.daysLeft,
                        })}
                      </div>

                      {/* Last ended month result */}
                      {undismissedEnded && endedEval && (
                        <div className="rounded-lg bg-[#EBF3F3] px-3 py-2 flex items-center justify-between gap-2 text-sm">
                          <div>
                            {endedEval.status === 'late' && (
                              <div className="font-semibold text-[#991B1B]">
                                {t('home.lastMonthLate', {
                                  hours: formatHours(endedEval.lateHours),
                                })}
                              </div>
                            )}
                            {endedEval.status === 'early' && (
                              <div className="font-semibold text-[#065F46]">
                                {t('home.lastMonthEarly', {
                                  hours: formatHours(endedEval.earlyHours),
                                })}
                              </div>
                            )}
                            {endedEval.status === 'on_track' && (
                              <div className="font-semibold text-[#065F46]">
                                {t('home.lastMonthOnTrack', {
                                  hours: formatHours(endedEval.doneHours),
                                })}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onDismissMonthResult(undismissedEnded.id)
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-white border border-[#D1E5E6] text-xs font-semibold text-[#1F3A3D] cursor-pointer"
                          >
                            {t('common.ok')}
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
                              ? t('home.repeating')
                              : t('home.repeatLast')}
                          </div>
                          <div className="text-[12px] text-slate-600">
                            {lastSession
                              ? t('home.repeatSummary', {
                                  subject: lastSubject
                                    ? getLocalizedName(lastSubject, lang)
                                    : '',
                                  hours: lastSession.hours,
                                })
                              : t('home.repeatNone')}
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
        aria-label={t('logSession.title')}
        className="fixed bottom-20 right-5 w-16 h-16 rounded-full bg-[#1F3A3D] text-white text-3xl font-bold shadow-lg flex items-center justify-center active:scale-95 transition cursor-pointer z-20"
      >
        +
      </button>
    </div>
  );
}
