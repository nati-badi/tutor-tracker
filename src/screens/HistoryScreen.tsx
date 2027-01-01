import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Filter,
  Pencil,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { Expander } from '@/components/ui/expander';
import { Separator } from '@/components/ui/separator';
import { hapticSelection } from '@/lib/haptics';
import { getDateSectionHeader } from '../logic/scrollIndex';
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
import { HISTORY_PAGE_SIZE, paginateHistory } from '../logic/historyPaging';
import {
  calculateFamilyLedger,
  computeSessionEarned,
  formatBirr,
  type SessionPaymentStatus,
} from '../logic/money';
import { getCurrentMonthSummaries } from '../logic/monthSummary';

export interface HistoryScreenProps {
  families: Family[];
  students: Student[];
  subjects: Subject[];
  sessions: Session[];
  payments: Payment[];
  monthResults: MonthResult[];
  onOpenLogSession?: () => void;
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
  onOpenLogSession,
  onEditSession,
  onDeleteSession,
  onEditPayment,
  onDeletePayment,
}: HistoryScreenProps) {
  const { lang, t } = useI18n();
  const today = getTodayGregorian();
  const [selectedStudentId, setSelectedStudentId] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState<number>(HISTORY_PAGE_SIZE);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);

  const monthSummaries = useMemo(
    () => getCurrentMonthSummaries({ students, sessions, today, monthResults }),
    [students, sessions, today, monthResults],
  );

  const monthTotals = useMemo(() => {
    const totalHours = monthSummaries.reduce((sum, s) => sum + s.doneHours, 0);
    const totalEarned = monthSummaries.reduce(
      (sum, s) => sum + s.earnedSantim,
      0,
    );
    return { totalHours, totalEarned };
  }, [monthSummaries]);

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

  const { visibleItems, hasMore, nextPageSize } = useMemo(
    () => paginateHistory(entries, visibleCount, HISTORY_PAGE_SIZE),
    [entries, visibleCount],
  );

  const selectedStudentName =
    selectedStudentId !== 'all'
      ? studentById.get(selectedStudentId)?.name ?? null
      : null;

  function selectStudentFilter(nextStudentId: string) {
    setSelectedStudentId(nextStudentId);
    setVisibleCount(HISTORY_PAGE_SIZE);
    setExpandedKey(null);
    setConfirmDeleteKey(null);
    setFilterSheetOpen(false);
  }

  function toggleExpanded(key: string) {
    setConfirmDeleteKey(null);
    setExpandedKey((prev) => (prev === key ? null : key));
  }

  async function handleConfirmDelete(entry: HistoryEntry) {
    if (deletingRef.current) return;
    deletingRef.current = true;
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
      deletingRef.current = false;
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-foreground leading-tight break-words">
          {t('history.title')}
        </h2>

        {/* Filters behind one "Filter" chip */}
        {students.length > 0 && (
          <button
            type="button"
            data-testid="history-filter-chip"
            onClick={() => setFilterSheetOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 min-h-[38px] text-[0.8125rem] font-semibold transition-colors motion-reduce:transition-none cursor-pointer shrink-0 max-w-full ${
              selectedStudentId !== 'all'
                ? 'pill-frosted-active font-bold'
                : 'bg-surface-subtle text-foreground hover-surface-subtle'
            }`}
          >
            <Filter className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[11rem]">
              {selectedStudentName
                ? `${t('history.filter')} · ${selectedStudentName}`
                : t('history.filter')}
            </span>
          </button>
        )}
      </div>

      {/* Month summary as one collapsed line */}
      {monthSummaries.length > 0 && (
        <Expander
          data-testid="history-month-summary"
          title={t('history.thisMonthSummary')}
          value={t('history.monthSummaryCompact', {
            hours: formatCompactHours(monthTotals.totalHours),
            amount: formatBirr(monthTotals.totalEarned),
          })}
        >
          <div className="space-y-3 pt-1">
            {monthSummaries.map((item) => (
              <div
                key={item.studentId}
                className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-[0.8125rem] leading-snug"
              >
                <span className="font-bold text-foreground break-words min-w-0">
                  {item.studentName}
                </span>
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span className="text-muted-foreground">
                    {formatCompactHours(item.doneHours)}/{item.expectedHours}{' '}
                    {t('common.hoursShort')}
                  </span>
                  <span className="font-semibold text-money-fg">
                    {formatBirr(item.earnedSantim)} {t('common.birr')}
                  </span>
                  {item.status === 'late' && (
                    <Badge variant="due">
                      <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>
                        {t('history.monthLate', {
                          hours: formatCompactHours(item.lateHours),
                        })}
                      </span>
                    </Badge>
                  )}
                  {item.status === 'early' && (
                    <Badge variant="paid">
                      <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>
                        {t('history.monthEarly', {
                          hours: formatCompactHours(item.earlyHours),
                        })}
                      </span>
                    </Badge>
                  )}
                  {item.status === 'on_track' && (
                    <Badge variant="paid">
                      <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{t('history.monthOnTrack')}</span>
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Expander>
      )}

      {/* Filter BottomSheet */}
      <BottomSheet
        open={filterSheetOpen}
        onOpenChange={setFilterSheetOpen}
        title={t('history.filterByStudent')}
        data-testid="history-filter-sheet"
      >
        <div className="bg-transparent">
          <ListRow
            title={t('history.all')}
            selected={selectedStudentId === 'all'}
            showChevron={false}
            onClick={() => {
              hapticSelection();
              selectStudentFilter('all');
            }}
          />
          {students.map((student) => (
            <div key={student.id}>
              <Separator />
              <ListRow
                title={student.name}
                selected={selectedStudentId === student.id}
                showChevron={false}
                onClick={() => {
                  hapticSelection();
                  selectStudentFilter(student.id);
                }}
              />
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* Compact history list */}
      {entries.length === 0 ? (
        <Card data-testid="history-empty-state" className="p-6 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-[16px] bg-secondary flex items-center justify-center text-primary dark:text-foreground">
            <BookOpen className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <p className="text-lg font-bold text-foreground break-words">
              {t('history.emptyTitle')}
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed break-words">
              {selectedStudentId !== 'all'
                ? t('history.emptyFilteredBody')
                : t('history.emptyBody')}
            </p>
          </div>
          {selectedStudentId === 'all' && onOpenLogSession && students.length > 0 && (
            <Button
              type="button"
              size="default"
              onClick={onOpenLogSession}
              className="w-full"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('logSession.title')}</span>
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          <div className="bg-transparent">
            {visibleItems.map((entry, idx) => {
            const key = `${entry.kind}:${entry.id}`;
            const isExpanded = expandedKey === key;
            const isConfirmingDelete = confirmDeleteKey === key;
            const entryDate =
              entry.kind === 'session' ? entry.session.date : entry.payment.date;
            const section = getDateSectionHeader(entryDate, lang);
            const prevEntry = idx > 0 ? visibleItems[idx - 1] : null;
            const prevSectionKey = prevEntry
              ? getDateSectionHeader(
                  prevEntry.kind === 'session'
                    ? prevEntry.session.date
                    : prevEntry.payment.date,
                  lang,
                ).key
              : null;
            const showSectionHeader = section.key !== prevSectionKey;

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
              const StatusIcon =
                status === 'paid'
                  ? CheckCircle2
                  : status === 'partly_paid'
                    ? Clock
                    : AlertCircle;
              const hasNotes = Boolean(
                session.topic ||
                  session.understanding ||
                  session.homework ||
                  session.nextPlan,
              );

              return (
                <article
                  key={key}
                  data-testid={`history-row-${session.id}`}
                >
                  {showSectionHeader ? (
                    <div
                      className={`pb-1.5 text-[0.9375rem] font-bold text-accent-text ${
                        idx === 0 ? 'pt-1' : 'pt-5'
                      }`}
                    >
                      {section.label}
                    </div>
                  ) : (
                    <Separator />
                  )}
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpanded(key)}
                    className="w-full py-3.5 text-left flex items-center justify-between gap-3 cursor-pointer press-feedback"
                  >
                    <div className="min-w-0">
                      <div className="text-[0.9375rem] font-bold text-foreground leading-snug break-words">
                        {student?.name ?? t('history.studentFallback')}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 break-words">
                        {formatEthiopianDate(session.date, lang)} ·{' '}
                        {formatCompactHours(session.hours)}{' '}
                        {t('common.hoursShort')}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[0.9375rem] font-bold text-money-fg tabular-nums">
                        {formatBirr(earned)} {t('common.birr')}
                      </div>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="pb-4 pt-2 space-y-3 border-t border-border/60">
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[0.8125rem]">
                        <span className="font-semibold text-foreground break-words">
                          {subject
                            ? getLocalizedName(subject, lang)
                            : t('history.subjectFallback')}
                        </span>
                        <Badge variant={badge.variant}>
                          <StatusIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{t(badge.labelKey)}</span>
                        </Badge>
                      </div>

                      {hasNotes && (
                        <div className="rounded-[14px] bg-secondary/65 px-3.5 py-2.5 text-[0.8125rem] text-foreground space-y-1">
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

                      {isConfirmingDelete ? (
                        <div className="rounded-[16px] bg-due-bg p-3.5 space-y-3">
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
              <article
                key={key}
                data-testid={`history-row-${payment.id}`}
              >
                {showSectionHeader ? (
                  <div
                    className={`pb-1.5 text-[0.9375rem] font-bold text-accent-text ${
                      idx === 0 ? 'pt-1' : 'pt-5'
                    }`}
                  >
                    {section.label}
                  </div>
                ) : (
                  <Separator />
                )}
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleExpanded(key)}
                  className="w-full py-3.5 text-left flex items-center justify-between gap-3 cursor-pointer press-feedback"
                >
                  <div className="min-w-0">
                    <div className="text-[0.9375rem] font-bold text-paid-fg leading-snug break-words">
                      {t('history.paymentLabel')} ·{' '}
                      {family?.name ?? t('history.familyFallback')}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5 break-words">
                      {formatEthiopianDate(payment.date, lang)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[0.9375rem] font-bold text-paid-fg tabular-nums">
                      +{formatBirr(payment.amount)} {t('common.birr')}
                    </div>
                  </div>
                </button>

                {isExpanded && (
                  <div className="pb-4 pt-2 space-y-3 border-t border-border/60">
                    {payment.note && (
                      <div className="rounded-[14px] bg-secondary/65 px-3.5 py-2 text-[0.8125rem] text-foreground break-words">
                        {payment.note}
                      </div>
                    )}

                    {isConfirmingDelete ? (
                      <div className="rounded-[16px] bg-due-bg p-3.5 space-y-3">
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
          </div>

          {hasMore && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              data-testid="history-show-more"
              onClick={() =>
                setVisibleCount((prev) => prev + HISTORY_PAGE_SIZE)
              }
              className="w-full"
            >
              {t('history.showMore', { count: nextPageSize })}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
