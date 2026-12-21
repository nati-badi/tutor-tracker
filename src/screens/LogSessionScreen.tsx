import { useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MoreExpander } from '@/components/ui/more-expander';
import { Textarea } from '@/components/ui/textarea';
import { EthiopianDatePicker } from '../components/EthiopianDatePicker';
import { HelpButton } from '../components/HelpButton';
import type {
  GradePrice,
  HomeworkStatus,
  Session,
  Student,
  StudentGrade,
  Subject,
} from '../db/types';
import { getLocalizedName, useI18n, type TranslationKey } from '../i18n';
import { formatEthiopianDate, getTodayGregorian } from '../logic/dates';
import { getLastTimeSummary } from '../logic/lastTime';
import {
  computeSessionEarned,
  formatBirr,
  resolveSessionPrice,
} from '../logic/money';

export interface LogSessionScreenProps {
  students: Student[];
  subjects: Subject[];
  studentGrades: StudentGrade[];
  gradePrices: GradePrice[];
  sessions: Session[];
  initialSession?: Session;
  onSave: (session: Session) => Promise<void>;
  onCancel: () => void;
}

const MIN_HOURS = 0.5;
const MAX_HOURS = 8;
const HOUR_STEP = 0.5;

const HOMEWORK_OPTIONS: ReadonlyArray<{
  value: HomeworkStatus;
  labelKey: TranslationKey;
}> = [
  { value: 'done', labelKey: 'logSession.homeworkDone' },
  { value: 'partly', labelKey: 'logSession.homeworkPartly' },
  { value: 'not_done', labelKey: 'logSession.homeworkNotDone' },
];

export function LogSessionScreen({
  students,
  subjects,
  studentGrades,
  gradePrices,
  sessions,
  initialSession,
  onSave,
  onCancel,
}: LogSessionScreenProps) {
  const { lang, t } = useI18n();
  const isEditing = initialSession != null;

  const selectableStudents = students.filter(
    (s) => s.active || s.id === initialSession?.studentId,
  );
  const selectableSubjects = subjects.filter(
    (s) => s.active || s.id === initialSession?.subjectId,
  );

  const today = getTodayGregorian();
  const [studentId, setStudentId] = useState<string>(
    initialSession?.studentId ?? selectableStudents[0]?.id ?? '',
  );
  const [subjectId, setSubjectId] = useState<string>(
    initialSession?.subjectId ?? selectableSubjects[0]?.id ?? '',
  );
  const [hours, setHours] = useState<number>(initialSession?.hours ?? 1);
  const [date, setDate] = useState<string>(initialSession?.date ?? today);

  const [lastTimeExpanded, setLastTimeExpanded] = useState(false);
  const [topic, setTopic] = useState<string>(initialSession?.topic ?? '');
  const [understanding, setUnderstanding] = useState<
    1 | 2 | 3 | 4 | 5 | undefined
  >(initialSession?.understanding);
  const [homework, setHomework] = useState<HomeworkStatus | undefined>(
    initialSession?.homework,
  );
  const [nextPlan, setNextPlan] = useState<string>(
    initialSession?.nextPlan ?? '',
  );

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const selectedStudent =
    selectableStudents.find((s) => s.id === studentId) ?? null;

  const lastTime = getLastTimeSummary(sessions, studentId, initialSession?.id);
  const lastTimeSubject = lastTime
    ? subjects.find((s) => s.id === lastTime.subjectId) ?? null
    : null;
  const lastTimeHomeworkKey: TranslationKey | null =
    lastTime?.homework === 'done'
      ? 'logSession.homeworkDone'
      : lastTime?.homework === 'partly'
        ? 'logSession.homeworkPartly'
        : lastTime?.homework === 'not_done'
          ? 'logSession.homeworkNotDone'
          : null;
  const lastTimeHasDetails = Boolean(
    lastTime?.topic || lastTimeHomeworkKey || lastTime?.nextPlan,
  );

  // Rule 5 & Section 5 Rule 10: Keep saved price when editing unless student or date changed.
  const keepSavedPrice =
    initialSession != null &&
    studentId === initialSession.studentId &&
    date === initialSession.date;

  const resolvedPrice = keepSavedPrice
    ? initialSession.pricePerHour
    : selectedStudent != null
      ? resolveSessionPrice({
          student: selectedStudent,
          studentGrades,
          gradePrices,
          date,
        })
      : null;

  const earnedPreview =
    resolvedPrice != null ? computeSessionEarned(hours, resolvedPrice) : null;

  const isFutureDate = date > today;
  const canSave =
    !saving &&
    selectedStudent != null &&
    subjectId !== '' &&
    !isFutureDate &&
    resolvedPrice != null;

  function adjustHours(delta: number) {
    setHours((prev) => {
      const next = Math.round((prev + delta) * 2) / 2;
      return Math.max(MIN_HOURS, Math.min(MAX_HOURS, next));
    });
  }

  async function handleSave() {
    if (
      savingRef.current ||
      !canSave ||
      selectedStudent == null ||
      resolvedPrice == null
    ) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const savedSession: Session = {
        id: initialSession?.id ?? crypto.randomUUID(),
        studentId: selectedStudent.id,
        date,
        subjectId,
        hours,
        pricePerHour: resolvedPrice,
        topic: topic.trim() || undefined,
        understanding,
        homework,
        nextPlan: nextPlan.trim() || undefined,
        createdAt: initialSession?.createdAt ?? new Date().toISOString(),
      };
      await onSave(savedSession);
    } catch {
      setError(t('logSession.saveError'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 pb-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[20px] font-bold text-foreground leading-tight">
            {isEditing ? t('logSession.editTitle') : t('logSession.title')}
          </h2>
          <HelpButton
            titleKey="help.logSessionTitle"
            bodyKeys={['help.logSessionP1', 'help.logSessionP2']}
          />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          <ArrowLeft className="w-4 h-4" />
          <span>{t('common.back')}</span>
        </Button>
      </div>

      {selectableStudents.length === 0 ? (
        <Card className="p-6 text-center space-y-1.5">
          <p className="text-[18px] font-semibold text-foreground">
            {t('logSession.noStudentsTitle')}
          </p>
          <p className="text-[14px] text-muted-foreground">
            {t('logSession.noStudentsBody')}
          </p>
        </Card>
      ) : (
        <>
          <Card className="p-4 space-y-4">
            {/* 1. Student */}
            <section className="space-y-2">
              <div className="text-[16px] font-semibold text-foreground leading-tight">
                {t('logSession.pickStudent')}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {selectableStudents.map((student) => {
                  const selected = student.id === studentId;
                  return (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => {
                        setStudentId(student.id);
                        setLastTimeExpanded(false);
                      }}
                      className={`min-h-[52px] rounded-[20px] px-4 py-2.5 text-[16px] font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'bg-secondary/75 text-foreground hover:bg-secondary'
                      }`}
                    >
                      {student.name}
                    </button>
                  );
                })}
              </div>

              {/* One-line "Last time" card that expands when tapped */}
              {lastTime && (
                <div
                  data-testid="last-time-card"
                  data-state={lastTimeExpanded ? 'open' : 'closed'}
                  className="rounded-[14px] bg-secondary/60 overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={lastTimeExpanded}
                    onClick={() => setLastTimeExpanded((prev) => !prev)}
                    className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left text-[12px] leading-snug text-foreground cursor-pointer hover:bg-secondary/80 transition-colors"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span className="font-bold text-primary dark:text-foreground shrink-0">
                        {t('logSession.lastTime')}:
                      </span>
                      <span className="text-muted-foreground shrink-0">
                        {formatEthiopianDate(lastTime.date, lang)}
                      </span>
                      {lastTimeSubject && (
                        <span className="font-semibold truncate">
                          · {getLocalizedName(lastTimeSubject, lang)}
                        </span>
                      )}
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-muted-foreground shrink-0 transition-transform duration-150 ${
                        lastTimeExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {lastTimeExpanded && (
                    <div className="px-3 pb-2.5 pt-1.5 border-t border-border/60 text-[12px] leading-snug text-foreground space-y-1">
                      {lastTime.topic && (
                        <div>
                          <span className="font-semibold text-muted-foreground">
                            {t('logSession.lastTimeTopic')}
                          </span>{' '}
                          {lastTime.topic}
                        </div>
                      )}
                      {lastTimeHomeworkKey && (
                        <div>
                          <span className="font-semibold text-muted-foreground">
                            {t('logSession.lastTimeHomework')}
                          </span>{' '}
                          {t(lastTimeHomeworkKey)}
                        </div>
                      )}
                      {lastTime.nextPlan && (
                        <div>
                          <span className="font-semibold text-muted-foreground">
                            {t('logSession.lastTimeNext')}
                          </span>{' '}
                          {lastTime.nextPlan}
                        </div>
                      )}
                      {!lastTimeHasDetails && (
                        <div className="text-muted-foreground">
                          {formatEthiopianDate(lastTime.date, lang)}
                          {lastTimeSubject
                            ? ` · ${getLocalizedName(lastTimeSubject, lang)}`
                            : ''}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 2. Subject */}
            <section className="space-y-2.5">
              <div className="text-[16px] font-semibold text-foreground leading-tight">
                {t('logSession.subject')}
              </div>
              <div className="flex flex-wrap gap-2">
                {selectableSubjects.map((subject) => {
                  const selected = subject.id === subjectId;
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      onClick={() => setSubjectId(subject.id)}
                      className={`min-h-[48px] rounded-[18px] px-4 py-2 text-[15px] font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-accent text-accent-foreground shadow-xs'
                          : 'bg-secondary/75 text-foreground hover:bg-secondary'
                      }`}
                    >
                      {getLocalizedName(subject, lang)}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Hours */}
            <section className="space-y-2.5">
              <div className="text-[16px] font-semibold text-foreground leading-tight">
                {t('logSession.hours')}
              </div>
              <div className="rounded-[20px] bg-secondary/65 p-2.5 flex items-center justify-between gap-4">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => adjustHours(-HOUR_STEP)}
                  disabled={hours <= MIN_HOURS}
                  aria-label={t('logSession.decreaseHours')}
                  className="min-w-[54px] min-h-[54px] rounded-[16px]"
                >
                  <Minus className="w-5 h-5" />
                </Button>
                <div className="text-center text-[26px] font-bold text-foreground tabular-nums">
                  {hours}{' '}
                  <span className="text-[16px] font-semibold text-muted-foreground">
                    {t('common.hoursShort')}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => adjustHours(HOUR_STEP)}
                  disabled={hours >= MAX_HOURS}
                  aria-label={t('logSession.increaseHours')}
                  className="min-w-[54px] min-h-[54px] rounded-[16px]"
                >
                  <Plus className="w-5 h-5" />
                </Button>
              </div>
            </section>

            {/* 4. Ethiopian Date */}
            <section className="space-y-2.5">
              <div className="text-[16px] font-semibold text-foreground leading-tight">
                {t('logSession.date')}
              </div>
              <EthiopianDatePicker
                value={date}
                onChange={setDate}
                maxDate={today}
              />
            </section>
          </Card>

          {/* 5. More details (closed by default) */}
          <MoreExpander
            title={t('logSession.moreDetails')}
            data-testid="log-session-more-details"
          >
            <div className="space-y-5 pt-2">
              {/* Topic */}
              <div className="space-y-1.5">
                <label className="block text-[15px] font-semibold text-foreground">
                  {t('logSession.topic')}
                </label>
                <Input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder={t('logSession.topicPlaceholder')}
                />
              </div>

              {/* Understanding 1..5 */}
              <div className="space-y-2">
                <div className="text-[15px] font-semibold text-foreground">
                  {t('logSession.understanding')}
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {([1, 2, 3, 4, 5] as const).map((level) => {
                    const selected = understanding === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() =>
                          setUnderstanding(selected ? undefined : level)
                        }
                        className={`min-h-[48px] rounded-[16px] font-bold text-[17px] transition-colors cursor-pointer ${
                          selected
                            ? 'bg-accent text-accent-foreground shadow-xs'
                            : 'bg-secondary/75 text-foreground hover:bg-secondary'
                        }`}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Homework */}
              <div className="space-y-2">
                <div className="text-[15px] font-semibold text-foreground">
                  {t('logSession.homework')}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {HOMEWORK_OPTIONS.map((opt) => {
                    const selected = homework === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setHomework(selected ? undefined : opt.value)
                        }
                        className={`min-h-[48px] rounded-[16px] px-2 py-2 text-center text-[14px] font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-accent text-accent-foreground shadow-xs'
                            : 'bg-secondary/75 text-foreground hover:bg-secondary'
                        }`}
                      >
                        {t(opt.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Next lesson plan */}
              <div className="space-y-1.5">
                <label className="block text-[15px] font-semibold text-foreground">
                  {t('logSession.nextPlan')}
                </label>
                <Textarea
                  rows={2}
                  value={nextPlan}
                  onChange={(e) => setNextPlan(e.target.value)}
                  placeholder={t('logSession.nextPlanPlaceholder')}
                />
              </div>
            </div>
          </MoreExpander>

          {/* Price preview */}
          {resolvedPrice != null && earnedPreview != null ? (
            <div className="rounded-[22px] bg-money-bg text-money-fg px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[15px] font-semibold">
                  {t('logSession.sessionPrice')}
                </div>
                <div className="text-[12px] opacity-85 mt-0.5">
                  {formatBirr(resolvedPrice)} {t('common.birrPerHour')}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[22px] font-bold tabular-nums leading-tight">
                  {formatBirr(earnedPreview)} {t('common.birr')}
                </div>
                <div className="text-[12px] opacity-85">
                  {t('logSession.total')}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[20px] bg-due-bg text-due-fg px-4 py-3.5 text-sm font-semibold">
              {t('logSession.noGradePrice')}
            </div>
          )}

          {error && (
            <div className="rounded-[20px] bg-due-bg text-due-fg px-4 py-3.5 text-sm font-medium">
              {error}
            </div>
          )}

          {/* Sticky Save button — stays visible above the keyboard */}
          <div
            data-testid="log-session-save-bar"
            className="sticky bottom-0 z-20 -mx-4 px-4 pt-3 safe-bottom-sticky bg-background/90 backdrop-blur-md border-t border-border/60"
          >
            <Button
              type="button"
              size="lg"
              data-testid="log-session-save-button"
              onClick={handleSave}
              disabled={!canSave}
              className="w-full min-h-[56px] text-[17px]"
            >
              {saving
                ? t('common.saving')
                : isEditing
                  ? t('common.saveChanges')
                  : t('logSession.saveSession')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
