import { useState } from 'react';
import {
  AlertCircle,
  CloudUpload,
  FlaskConical,
  MessageSquare,
  Plus,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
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
  getExpectedHoursForMonth,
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
  showDemoBanner: boolean;
  backupReminder: BackupReminderState;
  onBackupNow: () => Promise<void>;
  onDismissBackupReminder: () => Promise<void>;
  onLoadDemoData?: () => Promise<void>;
  onRemoveDemoData: () => Promise<void>;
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
  showDemoBanner,
  backupReminder,
  onBackupNow,
  onDismissBackupReminder,
  onLoadDemoData,
  onRemoveDemoData,
  onOpenLogSession,
  onOpenAddPayment,
  onOpenParentMessage,
  onRepeatLastSession,
  onDismissMonthResult,
}: HomeScreenProps) {
  const { lang, t } = useI18n();
  const [confirmRemoveDemo, setConfirmRemoveDemo] = useState(false);
  const [removingDemo, setRemovingDemo] = useState(false);
  const today = getTodayGregorian();
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  const familyLedgers = families
    .filter((f) => f.active)
    .map((family) => ({
      family,
      ledger: calculateFamilyLedger({ family, students, sessions, payments }),
    }));

  const dueFamilies = familyLedgers.filter((item) => item.ledger.isDue);

  function getDueReason(ledger: FamilyLedgerSummary): string {
    return ledger.countingStudentIds.length === 1
      ? t('home.dueReasonOne')
      : t('home.dueReasonAll');
  }

  const listSeparator = lang === 'am' ? '፣ ' : ', ';

  return (
    <div className="space-y-5 pb-20">
      {/* Demo data banner */}
      {showDemoBanner && (
        <div className="rounded-[20px] bg-money-bg text-money-fg px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <FlaskConical className="w-4 h-4 shrink-0" />
              <span className="text-[13px] font-semibold leading-snug">
                {t('home.demoBanner')}
              </span>
            </div>
            {!confirmRemoveDemo && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmRemoveDemo(true)}
                className="shrink-0 bg-white/80 dark:bg-card text-foreground border-current/20"
              >
                {t('home.removeDemoData')}
              </Button>
            )}
          </div>
          {confirmRemoveDemo && (
            <div className="pt-2 border-t border-current/15 space-y-2">
              <p className="text-[13px] font-medium leading-snug">
                {t('home.confirmRemoveDemo')}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={removingDemo}
                  onClick={() => setConfirmRemoveDemo(false)}
                  className="bg-white/80 dark:bg-card text-foreground"
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={removingDemo}
                  onClick={async () => {
                    setRemovingDemo(true);
                    try {
                      await onRemoveDemoData();
                      setConfirmRemoveDemo(false);
                    } finally {
                      setRemovingDemo(false);
                    }
                  }}
                >
                  {removingDemo
                    ? t('common.deleting')
                    : t('home.confirmRemoveDemoYes')}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Liquid Glass Due Banner */}
      {dueFamilies.map(({ family, ledger }) => {
        const reason = getDueReason(ledger);
        return (
          <div
            key={`due-${family.id}`}
            role="alert"
            className="glass-due-banner rounded-[22px] text-due-fg px-4 py-4 flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-[16px] font-bold leading-snug">
              {t('home.dueBanner', {
                family: family.name,
                reason,
                amount: formatBirr(ledger.balanceOwed),
              })}
            </div>
          </div>
        );
      })}

      {/* Calm backup reminder card */}
      {backupReminder.show && (
        <Card className="p-5 space-y-3.5">
          <div className="flex items-start gap-3">
            <CloudUpload className="w-5 h-5 text-accent dark:text-primary shrink-0 mt-0.5" />
            <div className="text-[15px] font-semibold text-foreground leading-snug">
              {backupReminder.neverBackedUp
                ? t('home.backupNever')
                : t('home.backupDaysAgo', { days: backupReminder.daysSinceBackup })}
            </div>
          </div>
          <div className="flex gap-2.5">
            <Button
              type="button"
              onClick={() => void onBackupNow()}
              className="flex-1"
            >
              {t('home.backupNow')}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void onDismissBackupReminder()}
              className="px-4"
            >
              {t('home.later')}
            </Button>
          </div>
        </Card>
      )}

      {/* Empty state */}
      {familyLedgers.length === 0 ? (
        <Card className="p-7 text-center space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-[19px] font-bold text-foreground">
              {t('home.emptyTitle')}
            </h2>
            <p className="text-[14px] text-muted-foreground">
              {import.meta.env.DEV
                ? t('home.emptySubtitle')
                : t('home.emptySubtitleNoDemo')}
            </p>
          </div>
          {import.meta.env.DEV && onLoadDemoData && (
            <Button
              type="button"
              size="lg"
              onClick={onLoadDemoData}
              disabled={seeding}
              className="w-full"
            >
              {seeding ? t('common.loading') : t('common.loadDemoData')}
            </Button>
          )}
        </Card>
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

          const readyStudents = familyStudents.filter(
            (s) => summaryByStudentId.get(s.id)?.hasFinishedCycle,
          );
          const waitingStudents = familyStudents.filter(
            (s) => !summaryByStudentId.get(s.id)?.hasFinishedCycle,
          );
          const showWaitingLine =
            !ledger.isDue &&
            readyStudents.length > 0 &&
            waitingStudents.length > 0;

          return (
            <Card key={family.id} className="overflow-hidden">
              {/* Family Overview: One big hero balance */}
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[18px] font-bold text-foreground leading-tight">
                      {family.name}
                    </h2>
                    <p className="text-[12px] text-muted-foreground mt-0.5">
                      {t('home.family')}
                    </p>
                  </div>
                  {ledger.credit > 0 && (
                    <Badge variant="paid" className="px-3 py-1 text-[12px]">
                      {t('home.credit')}: {formatBirr(ledger.credit)}{' '}
                      {t('common.birr')}
                    </Badge>
                  )}
                </div>

                {/* Hero Balance */}
                <div className="pt-1">
                  <div className="text-[12px] font-medium text-muted-foreground">
                    {t('home.balanceOwed')}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-[36px] font-bold tracking-tight text-foreground tabular-nums leading-none">
                      {formatBirr(ledger.balanceOwed)}
                    </span>
                    <span className="text-[16px] font-semibold text-muted-foreground">
                      {t('common.birr')}
                    </span>
                  </div>
                  <div className="mt-2 text-[13px] text-muted-foreground">
                    {t('home.moneyReceived')}:{' '}
                    <span className="font-semibold text-paid-fg tabular-nums">
                      {formatBirr(ledger.totalPaid)} {t('common.birr')}
                    </span>
                  </div>
                </div>

                {/* Secondary actions */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => onOpenAddPayment(family.id)}
                    className="w-full px-3 text-[13px] whitespace-normal text-center leading-tight gap-1.5"
                  >
                    <Wallet className="w-4 h-4 shrink-0" />
                    <span>{t('home.addPayment')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onOpenParentMessage(family)}
                    className="w-full px-3 text-[13px] whitespace-normal text-center leading-tight gap-1.5"
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    <span>{t('home.messageParent')}</span>
                  </Button>
                </div>

                {showWaitingLine && (
                  <div className="rounded-[18px] bg-secondary/80 text-secondary-foreground px-4 py-3 text-[13px] font-semibold leading-snug">
                    {t('home.waitingLine', {
                      ready: readyStudents.map((s) => s.name).join(listSeparator),
                      waiting: waitingStudents
                        .map((s) => {
                          const st = summaryByStudentId.get(s.id);
                          const expected =
                            st?.expectedHours ??
                            getExpectedHoursForMonth(s.hoursPerWeek);
                          return `${s.name} (${formatHours(st?.unpaidHours ?? 0)} / ${formatHours(expected)})`;
                        })
                        .join(listSeparator),
                    })}
                  </div>
                )}
              </div>

              {/* Student Progress Rows */}
              <div>
                {familyStudents.map((student) => {
                  const summary = summaryByStudentId.get(student.id);
                  const unpaidHours = summary?.unpaidHours ?? 0;
                  const owed = summary?.owed ?? 0;
                  const completedCycles = summary?.completedCycles ?? 0;
                  const remainderHours = summary?.remainderHours ?? 0;
                  const expectedHours =
                    summary?.expectedHours ??
                    getExpectedHoursForMonth(student.hoursPerWeek);
                  const progressPct =
                    expectedHours > 0
                      ? Math.min(100, (unpaidHours / expectedHours) * 100)
                      : 0;

                  const studentMonthResults = monthResults.filter(
                    (mr) => mr.studentId === student.id,
                  );
                  const currentMonth = getCurrentTeachingMonth(
                    student,
                    sessions,
                    today,
                    studentMonthResults,
                  );

                  const undismissedEnded = studentMonthResults
                    .filter((mr) => !mr.dismissed)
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
                    <div key={student.id}>
                      <Separator />
                      <div className="p-5 space-y-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[17px] font-bold text-foreground leading-tight">
                              {student.name}
                            </div>
                            <div className="text-[13px] font-medium text-muted-foreground mt-0.5">
                              {completedCycles >= 1
                                ? t('home.cyclePlusHours', {
                                    cycles: completedCycles,
                                    hours: formatHours(remainderHours),
                                  })
                                : t('home.cycleProgress', {
                                    unpaid: formatHours(unpaidHours),
                                    cycle: formatHours(expectedHours),
                                  })}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-[15px] font-bold text-money-fg tabular-nums">
                              {formatBirr(owed)} {t('common.birr')}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {t('home.owed')}
                            </div>
                          </div>
                        </div>

                        {/* Cycle progress bar */}
                        <Progress
                          value={progressPct}
                          indicatorClassName={
                            summary?.hasFinishedCycle
                              ? 'bg-destructive'
                              : 'bg-primary'
                          }
                        />

                        {/* Teaching month line (secondary) */}
                        <div className="text-[13px] text-muted-foreground">
                          {t('home.monthLine', {
                            done: formatHours(currentMonth.doneHours),
                            expected: currentMonth.expectedHours,
                            days: currentMonth.daysLeft,
                          })}
                        </div>

                        {/* Last ended month result */}
                        {undismissedEnded && endedEval && (
                          <div className="rounded-[18px] bg-secondary/75 px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm">
                            <div>
                              {endedEval.status === 'late' && (
                                <div className="font-semibold text-due-fg">
                                  {t('home.lastMonthLate', {
                                    hours: formatHours(endedEval.lateHours),
                                  })}
                                </div>
                              )}
                              {endedEval.status === 'early' && (
                                <div className="font-semibold text-paid-fg">
                                  {t('home.lastMonthEarly', {
                                    hours: formatHours(endedEval.earlyHours),
                                  })}
                                </div>
                              )}
                              {endedEval.status === 'on_track' && (
                                <div className="font-semibold text-paid-fg">
                                  {t('home.lastMonthOnTrack', {
                                    hours: formatHours(endedEval.doneHours),
                                  })}
                                </div>
                              )}
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                onDismissMonthResult(undismissedEnded.id)
                              }
                              className="shrink-0 px-3.5"
                            >
                              {t('common.ok')}
                            </Button>
                          </div>
                        )}

                        {/* Repeat last session */}
                        <button
                          type="button"
                          disabled={!lastSession || isRepeating}
                          onClick={() => onRepeatLastSession(student)}
                          className="w-full min-h-[52px] rounded-[18px] bg-secondary/70 hover:bg-secondary text-foreground px-4 py-2.5 text-left flex items-center justify-between gap-3 active:opacity-85 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold leading-tight">
                              {isRepeating
                                ? t('home.repeating')
                                : t('home.repeatLast')}
                            </div>
                            <div className="text-[12px] text-muted-foreground mt-0.5 truncate">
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
                          <RotateCcw className="w-4 h-4 text-primary dark:text-foreground shrink-0" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          );
        })
      )}

      {/* Floating + button */}
      <button
        type="button"
        onClick={onOpenLogSession}
        aria-label={t('logSession.title')}
        className="fixed bottom-24 right-4 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center active:scale-95 transition-transform cursor-pointer z-20"
      >
        <Plus className="w-7 h-7" strokeWidth={2.5} />
      </button>
    </div>
  );
}
