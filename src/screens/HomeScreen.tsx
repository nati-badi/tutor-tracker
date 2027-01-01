import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  CloudUpload,
  FlaskConical,
  Lightbulb,
  MessageSquare,
  Plus,
  RotateCcw,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Expander } from '@/components/ui/expander';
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
import {
  buildDashboardData,
  formatDashboardHours,
  type DashboardInsight,
  type WeeklyTrendSummary,
} from '../logic/dashboard';
import {
  formatEthiopianMonthDay,
  getEthiopianMonths,
  getTodayGregorian,
  gregorianToEthiopian,
} from '../logic/dates';
import { formatBirr } from '../logic/money';

export interface HomeScreenProps {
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
  onGoToPeople?: () => void;
  onOpenAddPayment: (familyId: string) => void;
  onOpenParentMessage: (family: Family) => void;
  onRepeatLastSession: (student: Student) => Promise<void>;
}

function WeeklyTrendChart({
  trend,
  nowLabel,
  ariaLabel,
}: {
  trend: WeeklyTrendSummary;
  nowLabel: string;
  ariaLabel: string;
}) {
  const width = 320;
  const height = 128;
  const colWidth = width / Math.max(1, trend.weeks.length);
  const barWidth = 24;
  const chartBottom = 96;
  const maxBarHeight = 70;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto block select-none"
      role="img"
      aria-label={ariaLabel}
    >
      <line
        x1={8}
        y1={chartBottom}
        x2={width - 8}
        y2={chartBottom}
        stroke="currentColor"
        strokeWidth={1}
        className="text-border"
      />
      {trend.weeks.map((week, idx) => {
        const centerX = idx * colWidth + colWidth / 2;
        const barX = centerX - barWidth / 2;
        const hasHours = week.hours > 0;
        const barHeight =
          hasHours && trend.maxHours > 0
            ? Math.max(8, Math.round((week.hours / trend.maxHours) * maxBarHeight))
            : 4;
        const barY = chartBottom - barHeight;
        const ethStart = gregorianToEthiopian(week.weekStart);

        const barClass = !hasHours
          ? 'fill-secondary'
          : week.isCurrentWeek
            ? 'fill-primary'
            : 'fill-accent/65 dark:fill-primary/55';

        return (
          <g key={week.weekStart}>
            {hasHours && (
              <text
                x={centerX}
                y={barY - 6}
                textAnchor="middle"
                className="fill-foreground text-[0.6875rem] font-bold"
              >
                {formatDashboardHours(week.hours)}
              </text>
            )}
            <rect
              x={barX}
              y={barY}
              width={barWidth}
              height={barHeight}
              rx={6}
              className={barClass}
            />
            <text
              x={centerX}
              y={114}
              textAnchor="middle"
              className={
                week.isCurrentWeek
                  ? 'fill-foreground text-[0.6875rem] font-bold'
                  : 'fill-muted-foreground text-[0.625rem] font-medium'
              }
            >
              {week.isCurrentWeek ? nowLabel : String(ethStart.day)}
            </text>
          </g>
        );
      })}
    </svg>
  );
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
  onGoToPeople,
  onOpenAddPayment,
  onOpenParentMessage,
  onRepeatLastSession,
}: HomeScreenProps) {
  const { lang, t } = useI18n();
  const [confirmRemoveDemo, setConfirmRemoveDemo] = useState(false);
  const [removingDemo, setRemovingDemo] = useState(false);
  const removingDemoRef = useRef(false);
  const today = getTodayGregorian();

  const familyById = useMemo(
    () => new Map(families.map((f) => [f.id, f])),
    [families],
  );
  const studentById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students],
  );
  const subjectById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );

  const dashboard = useMemo(
    () =>
      buildDashboardData({
        families,
        students,
        sessions,
        payments,
        monthResults,
        backupReminder,
        today,
      }),
    [families, students, sessions, payments, monthResults, backupReminder, today],
  );

  const activeFamiliesCount = dashboard.money.parents.length;
  const ethMonthName =
    getEthiopianMonths(lang)[dashboard.money.ethiopianMonth - 1] ?? '';

  const weekTotals = useMemo(() => {
    const done = dashboard.weeklyProgress.reduce(
      (sum, item) => sum + item.doneHours,
      0,
    );
    const target = dashboard.weeklyProgress.reduce(
      (sum, item) => sum + item.targetHours,
      0,
    );
    return { done, target };
  }, [dashboard.weeklyProgress]);

  const monthTotals = useMemo(() => {
    const done = dashboard.monthlyProgress.reduce(
      (sum, item) => sum + item.doneHours,
      0,
    );
    const target = dashboard.monthlyProgress.reduce(
      (sum, item) => sum + item.expectedHours,
      0,
    );
    return { done, target };
  }, [dashboard.monthlyProgress]);

  const visibleInsights = dashboard.insights.slice(0, 2);

  function renderInsightText(insight: DashboardInsight): string {
    switch (insight.type) {
      case 'student_behind_month':
        return t('home.insightStudentBehind', {
          student: insight.studentName,
          hours: formatDashboardHours(insight.behindHours),
        });
      case 'parent_owes':
        return t('home.insightParentOwes', {
          parent: insight.parentLabel,
          amount: formatBirr(insight.balanceOwedSantim),
        });
      case 'no_lesson_recently':
        return t('home.insightNoLesson', {
          student: insight.studentName,
          days: insight.days,
        });
      case 'all_on_track':
        return t('home.insightAllOnTrack');
    }
  }

  return (
    <div className="space-y-4 pb-20">
      {/* Demo data banner */}
      {showDemoBanner && (
        <div className="rounded-[20px] bg-money-bg text-money-fg px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="text-[0.8125rem] font-semibold leading-snug break-words">
                {t('home.demoBanner')}
              </span>
            </div>
            {!confirmRemoveDemo && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmRemoveDemo(true)}
                className="shrink-0 bg-surface text-foreground"
              >
                {t('home.removeDemoData')}
              </Button>
            )}
          </div>
          {confirmRemoveDemo && (
            <div className="pt-2 border-t border-current/15 space-y-2">
              <p className="text-[0.8125rem] font-medium leading-snug">
                {t('home.confirmRemoveDemo')}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={removingDemo}
                  onClick={() => setConfirmRemoveDemo(false)}
                  className="bg-surface text-foreground"
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={removingDemo}
                  onClick={async () => {
                    if (removingDemoRef.current) return;
                    removingDemoRef.current = true;
                    setRemovingDemo(true);
                    try {
                      await onRemoveDemoData();
                      setConfirmRemoveDemo(false);
                    } finally {
                      removingDemoRef.current = false;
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

      {/* Empty state */}
      {activeFamiliesCount === 0 ? (
        <Card data-testid="home-empty-state" className="p-6 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-[16px] bg-secondary flex items-center justify-center text-primary dark:text-foreground">
            <UserPlus className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[1.1875rem] font-bold text-foreground break-words">
              {t('home.emptyTitle')}
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed break-words">
              {import.meta.env.DEV
                ? t('home.emptySubtitle')
                : t('home.emptySubtitleNoDemo')}
            </p>
          </div>
          <div className="space-y-2.5">
            {onGoToPeople && (
              <Button
                type="button"
                size="lg"
                onClick={onGoToPeople}
                className="w-full"
              >
                <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('home.emptyGoToStudents')}</span>
              </Button>
            )}
            {import.meta.env.DEV && onLoadDemoData && (
              <Button
                type="button"
                variant={onGoToPeople ? 'secondary' : 'default'}
                size="lg"
                onClick={onLoadDemoData}
                disabled={seeding}
                className="w-full"
              >
                {seeding ? t('common.loading') : t('common.loadDemoData')}
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <>
          {/* Friendly prompt when students exist but no lessons logged yet */}
          {sessions.length === 0 && (
            <Card data-testid="home-no-lessons-state" className="p-5 text-center space-y-3">
              <div className="mx-auto w-11 h-11 rounded-[16px] bg-secondary flex items-center justify-center text-primary dark:text-foreground">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-foreground break-words">
                  {t('home.noLessonsTitle')}
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed break-words">
                  {t('home.noLessonsBody')}
                </p>
              </div>
              <Button
                type="button"
                size="default"
                onClick={onOpenLogSession}
                className="w-full"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('logSession.title')}</span>
              </Button>
            </Card>
          )}

          {/* 1) Alerts first — show only what applies */}
          {dashboard.alerts.length > 0 && (
            <section
              aria-label={t('home.alertsTitle')}
              data-testid="home-alerts"
              className="space-y-2.5"
            >
              {dashboard.alerts.map((alert) => {
                if (alert.type === 'payment_due') {
                  const reason =
                    alert.countingStudentCount === 1
                      ? t('home.dueReasonOne')
                      : t('home.dueReasonAll');
                  return (
                    <div
                      key={`due-${alert.familyId}`}
                      role="alert"
                      className="glass-due-banner rounded-[20px] text-due-fg px-4 py-3.5 flex items-start gap-3"
                    >
                      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="min-w-0 space-y-1">
                        <Badge variant="due">
                          {t('status.due')}
                        </Badge>
                        <div className="text-[0.9375rem] font-bold leading-snug break-words">
                          {t('home.dueBanner', {
                            family: alert.familyName,
                            reason,
                            amount: formatBirr(alert.balanceOwedSantim),
                          })}
                        </div>
                      </div>
                    </div>
                  );
                }

                if (alert.type === 'student_late') {
                  return (
                    <div
                      key={`late-${alert.studentId}`}
                      role="status"
                      className="rounded-[20px] bg-money-bg text-money-fg px-4 py-3 flex items-start gap-3"
                    >
                      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="min-w-0 space-y-1">
                        <Badge variant="money">
                          {t('status.late')}
                        </Badge>
                        <div className="text-sm font-semibold leading-snug break-words">
                          {t('home.alertStudentLate', {
                            student: alert.studentName,
                            hours: formatDashboardHours(alert.lateHours),
                          })}
                        </div>
                      </div>
                    </div>
                  );
                }

                if (alert.type === 'no_lesson_logged') {
                  return (
                    <div
                      key={`inactive-${alert.studentId}`}
                      role="status"
                      className="rounded-[20px] bg-money-bg text-money-fg px-4 py-3 flex items-start gap-3"
                    >
                      <CalendarClock className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="text-sm font-semibold leading-snug break-words">
                        {t('home.alertNoLesson', {
                          student: alert.studentName,
                          days: alert.days,
                        })}
                      </div>
                    </div>
                  );
                }

                return (
                  <Card key="backup-overdue" className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <CloudUpload className="w-5 h-5 text-accent dark:text-primary shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="text-sm font-semibold text-foreground leading-snug break-words">
                        {alert.neverBackedUp
                          ? t('home.backupNever')
                          : t('home.backupDaysAgo', {
                              days: alert.daysSinceBackup ?? 0,
                            })}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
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
                );
              })}
            </section>
          )}

          {/* 2) This week — shows main number, details open on tap */}
          <Expander
            data-testid="home-block-week"
            icon={<Clock className="w-4 h-4" />}
            title={t('home.thisWeekTitle')}
            value={t('home.weeklyHoursProgress', {
              done: formatDashboardHours(weekTotals.done),
              target: formatDashboardHours(weekTotals.target),
            })}
          >
            <div className="space-y-4 pt-1">
              <div className="text-xs font-medium text-muted-foreground">
                {t('home.thisWeekRange', {
                  from: formatEthiopianMonthDay(
                    dashboard.weekRange.weekStart,
                    lang,
                  ),
                  to: formatEthiopianMonthDay(
                    dashboard.weekRange.weekEnd,
                    lang,
                  ),
                })}
              </div>

              {dashboard.weeklyProgress.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t('home.noStudentsYet')}
                </p>
              ) : (
                <div className="space-y-4">
                  {dashboard.weeklyProgress.map((item) => {
                    const student = studentById.get(item.studentId);
                    const lastSubject = item.lastSession
                      ? subjectById.get(item.lastSession.subjectId)
                      : null;
                    const isRepeating = repeatingStudentIds.has(item.studentId);

                    return (
                      <div key={item.studentId} className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="text-[0.9375rem] font-bold text-foreground break-words min-w-0">
                              {item.studentName}
                            </span>
                            {item.isComplete && (
                              <Badge variant="paid">
                                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{t('status.onTrack')}</span>
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[0.9375rem] font-bold tabular-nums text-foreground">
                              {t('home.weeklyHoursProgress', {
                                done: formatDashboardHours(item.doneHours),
                                target: formatDashboardHours(item.targetHours),
                              })}
                            </span>
                            {student && item.lastSession && (
                              <button
                                type="button"
                                disabled={isRepeating}
                                onClick={() => void onRepeatLastSession(student)}
                                aria-label={`${t('home.repeatLast')}: ${item.studentName}${lastSubject ? ` · ${getLocalizedName(lastSubject, lang)}` : ''}`}
                                title={t('home.repeatLast')}
                                className="min-h-[36px] px-2.5 py-1 rounded-full bg-surface-subtle hover-surface-subtle text-accent-text inline-flex items-center justify-center gap-1 text-xs font-semibold shrink-0 press-feedback disabled:opacity-45 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>{t('home.repeatShort')}</span>
                              </button>
                            )}
                          </div>
                        </div>
                        <Progress
                          value={item.progressPct}
                          className="h-3"
                          indicatorClassName={
                            item.isComplete ? 'bg-paid-fg' : 'bg-primary'
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Expander>

          {/* 2b) Monthly assessment — current month only, no carryover */}
          <Expander
            data-testid="home-block-month"
            icon={<CalendarClock className="w-4 h-4" />}
            title={t('home.monthlyAssessmentTitle')}
            value={t('home.weeklyHoursProgress', {
              done: formatDashboardHours(monthTotals.done),
              target: formatDashboardHours(monthTotals.target),
            })}
          >
            <div className="space-y-4 pt-1">
              {dashboard.monthlyProgress.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t('home.noStudentsYet')}
                </p>
              ) : (
                <div className="space-y-4">
                  {dashboard.monthlyProgress.map((item) => {
                    const isComplete =
                      item.expectedHours > 0 &&
                      item.doneHours >= item.expectedHours;
                    return (
                      <div key={item.studentId} className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="text-[0.9375rem] font-bold text-foreground break-words min-w-0">
                              {item.studentName}
                            </span>
                            {item.status === 'on_track' && (
                              <Badge variant="paid">
                                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{t('history.monthOnTrack')}</span>
                              </Badge>
                            )}
                            {item.status === 'early' && (
                              <Badge variant="paid">
                                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>
                                  {t('history.monthEarly', {
                                    hours: formatDashboardHours(item.earlyHours),
                                  })}
                                </span>
                              </Badge>
                            )}
                            {item.status === 'late' && (
                              <Badge variant="money">
                                <span>
                                  {t('history.monthLate', {
                                    hours: formatDashboardHours(item.lateHours),
                                  })}
                                </span>
                              </Badge>
                            )}
                          </div>
                          <span className="text-[0.9375rem] font-bold tabular-nums text-foreground shrink-0">
                            {t('home.weeklyHoursProgress', {
                              done: formatDashboardHours(item.doneHours),
                              target: formatDashboardHours(item.expectedHours),
                            })}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-muted-foreground">
                          {t('home.thisWeekRange', {
                            from: formatEthiopianMonthDay(item.monthStart, lang),
                            to: formatEthiopianMonthDay(item.monthEnd, lang),
                          })}{' '}
                          ·{' '}
                          {t('home.monthlyDaysLeft', { days: item.daysLeft })}
                        </div>
                        <Progress
                          value={item.progressPct}
                          className="h-3"
                          indicatorClassName={
                            isComplete ? 'bg-paid-fg' : 'bg-primary'
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Expander>

          {/* 3) Money — shows main total owed, details open on tap */}
          <Expander
            data-testid="home-block-money"
            icon={<Wallet className="w-4 h-4" />}
            title={t('home.moneyTitle')}
            value={`${formatBirr(dashboard.money.totalOwedSantim)} ${t('common.birr')}`}
          >
            <div className="space-y-4 pt-1">
              {dashboard.money.parents.map((parent, idx) => {
                const family = familyById.get(parent.familyId);
                return (
                  <div key={parent.familyId} className="space-y-3">
                    {idx > 0 && <Separator />}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-muted-foreground break-words">
                          {parent.parentLabel}
                        </div>
                        <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                          <span className="text-[1.75rem] font-bold tracking-tight text-foreground tabular-nums leading-none">
                            {formatBirr(parent.balanceOwedSantim)}
                          </span>
                          <span className="text-[0.9375rem] font-semibold text-muted-foreground">
                            {t('common.birr')}
                          </span>
                        </div>
                      </div>
                      {parent.creditSantim > 0 && (
                        <Badge
                          variant="paid"
                          className="px-2.5 py-1 text-xs shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {t('home.credit')}: {formatBirr(parent.creditSantim)}
                          </span>
                        </Badge>
                      )}
                    </div>

                    {parent.students.length > 0 && (
                      <div className="space-y-1.5">
                        {parent.students.map((st) => (
                          <div
                            key={st.studentId}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-semibold text-foreground break-words min-w-0">
                              {st.studentName} ·{' '}
                              <span className="tabular-nums text-muted-foreground">
                                {t('home.weeklyHoursProgress', {
                                  done: formatDashboardHours(st.unpaidHours),
                                  target: formatDashboardHours(st.expectedHours),
                                })}
                              </span>
                            </span>
                            {st.hasFinishedCycle ? (
                              <Badge variant="due" className="text-[0.6875rem] px-2 py-0.5 shrink-0">
                                {t('home.paycheckDue')}
                              </Badge>
                            ) : (
                              <span className="font-medium text-muted-foreground tabular-nums shrink-0">
                                {t('home.paycheckHoursLeft', {
                                  hours: formatDashboardHours(st.hoursLeft),
                                })}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {family && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => onOpenAddPayment(family.id)}
                          className="w-full px-3 text-[0.8125rem] whitespace-normal text-center leading-tight gap-1.5"
                        >
                          <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{t('home.addPayment')}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => onOpenParentMessage(family)}
                          className="w-full px-3 text-[0.8125rem] whitespace-normal text-center leading-tight gap-1.5"
                        >
                          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{t('home.messageParent')}</span>
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}

              <Separator />

              <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
                <span className="text-sm font-semibold text-muted-foreground break-words">
                  {t('home.collectedThisMonth', { month: ethMonthName })}
                </span>
                <div className="flex items-baseline gap-1.5 shrink-0">
                  <span className="text-[1.375rem] font-bold text-paid-fg tabular-nums leading-none">
                    {formatBirr(
                      dashboard.money.collectedThisEthiopianMonthSantim,
                    )}
                  </span>
                  <span className="text-[0.8125rem] font-semibold text-muted-foreground">
                    {t('common.birr')}
                  </span>
                </div>
              </div>
            </div>
          </Expander>

          {/* 4) Trend — shows total hours, 8-week chart opens on tap */}
          <Expander
            data-testid="home-block-trend"
            icon={<BarChart3 className="w-4 h-4" />}
            title={t('home.trendTitle')}
            value={t('home.trendTotalHours', {
              hours: formatDashboardHours(dashboard.trend.totalHours),
            })}
          >
            <div className="pt-1">
              <WeeklyTrendChart
                trend={dashboard.trend}
                nowLabel={t('home.trendNow')}
                ariaLabel={t('home.trendAriaLabel')}
              />
            </div>
          </Expander>

          {/* 5) Insights — limited to two lines */}
          {visibleInsights.length > 0 && (
            <Card data-testid="home-insights" className="p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-money-fg shrink-0" aria-hidden="true" />
                <h2 className="text-[0.9375rem] font-bold text-foreground leading-tight">
                  {t('home.insightsTitle')}
                </h2>
              </div>
              <ul className="space-y-2">
                {visibleInsights.map((insight, index) => {
                  const InsightIcon =
                    insight.type === 'all_on_track'
                      ? CheckCircle2
                      : insight.type === 'student_behind_month'
                        ? AlertTriangle
                        : insight.type === 'parent_owes'
                          ? AlertCircle
                          : CalendarClock;
                  const iconColor =
                    insight.type === 'all_on_track'
                      ? 'text-paid-fg'
                      : insight.type === 'parent_owes'
                        ? 'text-due-fg'
                        : 'text-money-fg';
                  return (
                    <li
                      key={`${insight.type}-${index}`}
                      className="flex items-start gap-2 text-sm font-medium text-foreground leading-snug break-words"
                    >
                      <InsightIcon
                        className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`}
                        aria-hidden="true"
                      />
                      <span>{renderInsightText(insight)}</span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </>
      )}

      {/* Floating + button */}
      <button
        type="button"
        onClick={onOpenLogSession}
        aria-label={t('logSession.title')}
        title={t('logSession.title')}
        className="fixed safe-bottom-fab right-4 w-14 h-14 rounded-full btn-frosted-primary flex items-center justify-center press-feedback cursor-pointer z-20"
      >
        <Plus className="w-7 h-7" strokeWidth={2.5} aria-hidden="true" />
      </button>
    </div>
  );
}
