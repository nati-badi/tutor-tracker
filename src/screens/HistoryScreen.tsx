import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type {
  Family,
  HomeworkStatus,
  MonthResult,
  Payment,
  Session,
  Student,
  Subject,
} from '../db/types';
import { getLocalizedName, useI18n, type TranslationKey } from '../i18n';
import { formatEthiopianDate, getTodayGregorian } from '../logic/dates';
import {
  calculateFamilyLedger,
  computeSessionEarned,
  formatBirr,
  type SessionPaymentStatus,
} from '../logic/money';
import { getCurrentMonthSummaries } from '../logic/monthSummary';

interface HistoryScreenProps {
  families: Family[];
  students: Student[];
  subjects: Subject[];
  sessions: Session[];
  payments: Payment[];
  monthResults: MonthResult[];
  onEditSession: (session: Session) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onEditPayment: (payment: Payment) => void;
  onDeletePayment: (paymentId: string) => Promise<void>;
}

type HistoryEntry =
  | { kind: 'session'; id: string; date: string; createdAt: string; session: Session }
  | { kind: 'payment'; id: string; date: string; createdAt: string; payment: Payment };

function getStatusBadge(status: SessionPaymentStatus): {
  labelKey: TranslationKey;
  variant: 'paid' | 'money' | 'due';
} {
  if (status === 'paid') {
    return {
      labelKey: 'history.statusPaid',
      variant: 'paid',
    };
  }
  if (status === 'partly_paid') {
    return {
      labelKey: 'history.statusPartlyPaid',
      variant: 'money',
    };
  }
  return {
    labelKey: 'history.statusUnpaid',
    variant: 'due',
  };
}

function getHomeworkKey(status: HomeworkStatus): TranslationKey {
  if (status === 'done') return 'logSession.homeworkDone';
  if (status === 'partly') return 'logSession.homeworkPartly';
  return 'logSession.homeworkNotDone';
}

function formatCompactHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function HistoryScreen({
  families,
  students,
  subjects,
  sessions,
  payments,
  monthResults,
  onEditSession,
  onDeleteSession,
  onEditPayment,
  onDeletePayment,
}: HistoryScreenProps) {
  const { lang, t } = useI18n();
  const today = getTodayGregorian();
  const [selectedStudentId, setSelectedStudentId] = useState<string>('all');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const monthSummaries = useMemo(
    () => getCurrentMonthSummaries({ students, sessions, today, monthResults }),
    [students, sessions, today, monthResults],
  );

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

  // Compute each session's payment status from src/logic/money.ts
  const sessionStatusById = useMemo(() => {
    const map = new Map<string, SessionPaymentStatus>();
    for (const family of families) {
      const ledger = calculateFamilyLedger({
        family,
        students,
        sessions,
        payments,
      });
      for (const settled of ledger.sessions) {
        map.set(settled.session.id, settled.status);
      }
    }
    return map;
  }, [families, students, sessions, payments]);

  const entries = useMemo<HistoryEntry[]>(() => {
    const list: HistoryEntry[] = [];

    for (const session of sessions) {
      if (selectedStudentId !== 'all' && session.studentId !== selectedStudentId) {
        continue;
      }
      list.push({
        kind: 'session',
        id: session.id,
        date: session.date,
        createdAt: session.createdAt,
        session,
      });
    }

    if (selectedStudentId === 'all') {
      for (const payment of payments) {
        list.push({
          kind: 'payment',
          id: payment.id,
          date: payment.date,
          createdAt: payment.createdAt,
          payment,
        });
      }
    }

    // Newest first
    list.sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.createdAt.localeCompare(a.createdAt) ||
        b.id.localeCompare(a.id),
    );

    return list;
  }, [sessions, payments, selectedStudentId]);

  function toggleExpanded(key: string) {
    setConfirmDeleteKey(null);
    setExpandedKey((prev) => (prev === key ? null : key));
  }

  async function handleConfirmDelete(entry: HistoryEntry) {
    setDeleting(true);
    try {
      if (entry.kind === 'session') {
        await onDeleteSession(entry.session.id);
      } else {
        await onDeletePayment(entry.payment.id);
      }
      setConfirmDeleteKey(null);
      setExpandedKey(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5 pb-12">
      <h2 className="text-[20px] font-bold text-foreground leading-tight">
        {t('history.title')}
      </h2>

      {/* Current teaching month summary (one compact line per student) */}
      {monthSummaries.length > 0 && (
        <Card className="p-3.5 space-y-2">
          <div className="text-[12px] font-semibold text-muted-foreground">
            {t('history.thisMonthSummary')}
          </div>
          <div className="space-y-1.5">
            {monthSummaries.map((item) => (
              <div
                key={item.studentId}
                className="flex items-center justify-between gap-2 text-[13px] leading-tight"
              >
                <span className="font-bold text-foreground truncate min-w-0">
                  {item.studentName}
                </span>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <span className="text-muted-foreground">
                    {formatCompactHours(item.doneHours)}/{item.expectedHours}{' '}
                    {t('common.hoursShort')}
                  </span>
                  <span className="font-semibold text-money-fg">
                    {formatBirr(item.earnedSantim)} {t('common.birr')}
                  </span>
                  {item.status === 'late' && (
                    <span className="font-semibold text-due-fg">
                      {t('history.monthLate', {
                        hours: formatCompactHours(item.lateHours),
                      })}
                    </span>
                  )}
                  {item.status === 'early' && (
                    <span className="font-semibold text-paid-fg">
                      {t('history.monthEarly', {
                        hours: formatCompactHours(item.earlyHours),
                      })}
                    </span>
                  )}
                  {item.status === 'on_track' && (
                    <span className="font-semibold text-paid-fg">
                      {t('history.monthOnTrack')}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Filter by student */}
      {students.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedStudentId('all')}
            className={`min-h-[48px] rounded-[20px] px-4 py-2 text-[14px] font-semibold transition-colors cursor-pointer ${
              selectedStudentId === 'all'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'bg-white/65 dark:bg-white/[0.07] text-foreground hover:bg-white/85 dark:hover:bg-white/[0.12]'
            }`}
          >
            {t('history.all')}
          </button>
          {students.map((student) => {
            const active = selectedStudentId === student.id;
            return (
              <button
                key={student.id}
                type="button"
                onClick={() => setSelectedStudentId(student.id)}
                className={`min-h-[48px] rounded-[20px] px-4 py-2 text-[14px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-white/65 dark:bg-white/[0.07] text-foreground hover:bg-white/85 dark:hover:bg-white/[0.12]'
                }`}
              >
                {student.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Entries list inside a single liquid-glass card to keep blurred layers minimal */}
      {entries.length === 0 ? (
        <Card className="p-7 text-center space-y-1.5">
          <p className="text-[18px] font-bold text-foreground">
            {t('history.emptyTitle')}
          </p>
          <p className="text-[14px] text-muted-foreground">
            {t('history.emptyBody')}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {entries.map((entry, idx) => {
            const key = `${entry.kind}:${entry.id}`;
            const isExpanded = expandedKey === key;
            const isConfirmingDelete = confirmDeleteKey === key;

            if (entry.kind === 'session') {
              const { session } = entry;
              const student = studentById.get(session.studentId);
              const subject = subjectById.get(session.subjectId);
              const earned = computeSessionEarned(
                session.hours,
                session.pricePerHour,
              );
              const status = sessionStatusById.get(session.id) ?? 'unpaid';
              const badge = getStatusBadge(status);
              const hasNotes = Boolean(
                session.topic ||
                  session.understanding ||
                  session.homework ||
                  session.nextPlan,
              );

              return (
                <article key={key}>
                  {idx > 0 && <Separator />}
                  <button
                    type="button"
                    onClick={() => toggleExpanded(key)}
                    className="w-full p-5 text-left space-y-2.5 cursor-pointer hover:bg-secondary/35 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[16px] font-bold text-foreground leading-snug">
                          {student?.name ?? t('history.studentFallback')} ·{' '}
                          {subject
                            ? getLocalizedName(subject, lang)
                            : t('history.subjectFallback')}
                        </div>
                        <div className="text-[13px] text-muted-foreground mt-0.5">
                          {formatEthiopianDate(session.date, lang)} ·{' '}
                          {session.hours} {t('common.hoursShort')}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <div className="text-[16px] font-bold text-money-fg tabular-nums">
                          {formatBirr(earned)} {t('common.birr')}
                        </div>
                        <Badge variant={badge.variant}>
                          {t(badge.labelKey)}
                        </Badge>
                      </div>
                    </div>

                    {hasNotes && (
                      <div className="rounded-[16px] bg-secondary/70 px-3.5 py-2.5 text-[13px] text-foreground space-y-1">
                        {session.topic && (
                          <div>
                            <span className="font-semibold text-primary dark:text-foreground">
                              {t('history.topicLabel')}
                            </span>{' '}
                            {session.topic}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                          {session.understanding != null && (
                            <span>
                              <span className="font-semibold text-primary dark:text-foreground">
                                {t('history.understandingLabel')}
                              </span>{' '}
                              {session.understanding}/5
                            </span>
                          )}
                          {session.homework && (
                            <span>
                              <span className="font-semibold text-primary dark:text-foreground">
                                {t('history.homeworkLabel')}
                              </span>{' '}
                              {t(getHomeworkKey(session.homework))}
                            </span>
                          )}
                        </div>
                        {session.nextPlan && (
                          <div>
                            <span className="font-semibold text-primary dark:text-foreground">
                              {t('history.nextPlanLabel')}
                            </span>{' '}
                            {session.nextPlan}
                          </div>
                        )}
                      </div>
                    )}
                  </button>

                  {isExpanded && (
                    <div className="px-5 pb-5 pt-1 space-y-2.5">
                      {isConfirmingDelete ? (
                        <div className="rounded-[18px] bg-due-bg p-4 space-y-3">
                          <div className="text-sm font-bold text-due-fg">
                            {t('history.confirmDeleteSession')}
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={deleting}
                              onClick={() => setConfirmDeleteKey(null)}
                            >
                              {t('common.cancel')}
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              disabled={deleting}
                              onClick={() => handleConfirmDelete(entry)}
                            >
                              {deleting
                                ? t('common.deleting')
                                : t('history.confirmDeleteYes')}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2.5">
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onEditSession(session)}
                          >
                            <Pencil className="w-4 h-4" />
                            <span>{t('common.edit')}</span>
                          </Button>
                          <Button
                            type="button"
                            variant="destructiveSoft"
                            onClick={() => setConfirmDeleteKey(key)}
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>{t('common.delete')}</span>
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            }

            // Payment row
            const { payment } = entry;
            const family = familyById.get(payment.familyId);

            return (
              <article key={key}>
                {idx > 0 && <Separator />}
                <button
                  type="button"
                  onClick={() => toggleExpanded(key)}
                  className="w-full p-5 text-left space-y-2 cursor-pointer hover:bg-secondary/35 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[16px] font-bold text-paid-fg leading-snug">
                        {t('history.paymentLabel')} ·{' '}
                        {family?.name ?? t('history.familyFallback')}
                      </div>
                      <div className="text-[13px] text-muted-foreground mt-0.5">
                        {formatEthiopianDate(payment.date, lang)}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <div className="text-[16px] font-bold text-paid-fg tabular-nums">
                        +{formatBirr(payment.amount)} {t('common.birr')}
                      </div>
                      <Badge variant="paid">{t('history.paymentLabel')}</Badge>
                    </div>
                  </div>

                  {payment.note && (
                    <div className="rounded-[16px] bg-secondary/70 px-3.5 py-2 text-[13px] text-foreground">
                      {payment.note}
                    </div>
                  )}
                </button>

                {isExpanded && (
                  <div className="px-5 pb-5 pt-1 space-y-2.5">
                    {isConfirmingDelete ? (
                      <div className="rounded-[18px] bg-due-bg p-4 space-y-3">
                        <div className="text-sm font-bold text-due-fg">
                          {t('history.confirmDeletePayment')}
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={deleting}
                            onClick={() => setConfirmDeleteKey(null)}
                          >
                            {t('common.cancel')}
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={deleting}
                            onClick={() => handleConfirmDelete(entry)}
                          >
                            {deleting
                              ? t('common.deleting')
                              : t('history.confirmDeleteYes')}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => onEditPayment(payment)}
                        >
                          <Pencil className="w-4 h-4" />
                          <span>{t('common.edit')}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="destructiveSoft"
                          onClick={() => setConfirmDeleteKey(key)}
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>{t('common.delete')}</span>
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </Card>
      )}
    </div>
  );
}
