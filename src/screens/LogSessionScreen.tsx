import { useState } from 'react';
import { EthiopianDatePicker } from '../components/EthiopianDatePicker';
import type {
  GradePrice,
  HomeworkStatus,
  Session,
  Student,
  StudentGrade,
  Subject,
} from '../db/types';
import { getTodayGregorian } from '../logic/dates';
import {
  computeSessionEarned,
  formatBirr,
  resolveSessionPrice,
} from '../logic/money';

interface LogSessionScreenProps {
  students: Student[];
  subjects: Subject[];
  studentGrades: StudentGrade[];
  gradePrices: GradePrice[];
  initialSession?: Session;
  onSave: (session: Session) => Promise<void>;
  onCancel: () => void;
}

const MIN_HOURS = 0.5;
const MAX_HOURS = 8;
const HOUR_STEP = 0.5;

const HOMEWORK_OPTIONS: ReadonlyArray<{
  value: HomeworkStatus;
  am: string;
  en: string;
}> = [
  { value: 'done', am: 'ተሠርቷል', en: 'Done' },
  { value: 'partly', am: 'በከፊል', en: 'Partly' },
  { value: 'not_done', am: 'አልተሠራም', en: 'Not done' },
];

export function LogSessionScreen({
  students,
  subjects,
  studentGrades,
  gradePrices,
  initialSession,
  onSave,
  onCancel,
}: LogSessionScreenProps) {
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

  const hasInitialNotes = Boolean(
    initialSession?.topic ||
      initialSession?.understanding ||
      initialSession?.homework ||
      initialSession?.nextPlan,
  );
  const [showNotes, setShowNotes] = useState<boolean>(hasInitialNotes);
  const [topic, setTopic] = useState<string>(initialSession?.topic ?? '');
  const [understanding, setUnderstanding] = useState<1 | 2 | 3 | 4 | 5 | undefined>(
    initialSession?.understanding,
  );
  const [homework, setHomework] = useState<HomeworkStatus | undefined>(
    initialSession?.homework,
  );
  const [nextPlan, setNextPlan] = useState<string>(initialSession?.nextPlan ?? '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedStudent =
    selectableStudents.find((s) => s.id === studentId) ?? null;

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
    if (!canSave || selectedStudent == null || resolvedPrice == null) {
      return;
    }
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
      setError('ክፍለ ጊዜውን ማስቀመጥ አልተቻለም / Could not save session.');
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 pb-24">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[20px] font-bold text-[#1F3A3D] leading-tight">
            {isEditing ? 'ክፍለ ጊዜ አርትዕ' : 'ክፍለ ጊዜ መዝግብ'}
          </h2>
          <p className="text-[12px] text-slate-500">
            {isEditing ? 'Edit session' : 'Log a session'}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[48px] px-4 rounded-xl border border-[#D1E5E6] bg-white text-[#2C5357] font-semibold text-[16px] cursor-pointer"
        >
          ተመለስ
        </button>
      </div>

      {selectableStudents.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#D1E5E6] p-5 text-center space-y-1">
          <p className="text-[18px] font-semibold text-[#1F3A3D]">ምንም ተማሪ የለም</p>
          <p className="text-[12px] text-slate-500">
            No active students yet. Load demo data first.
          </p>
        </div>
      ) : (
        <>
          {/* 1. Student */}
          <section className="space-y-2">
            <div>
              <div className="text-[18px] font-semibold text-[#1F3A3D] leading-tight">
                ተማሪ ይምረጡ
              </div>
              <div className="text-[12px] text-slate-500">Pick student</div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {selectableStudents.map((student) => {
                const selected = student.id === studentId;
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => setStudentId(student.id)}
                    className={`min-h-[56px] rounded-xl px-4 py-3 text-[16px] font-semibold border transition cursor-pointer ${
                      selected
                        ? 'bg-[#1F3A3D] text-white border-[#1F3A3D]'
                        : 'bg-white text-[#1E293B] border-[#D1E5E6]'
                    }`}
                  >
                    {student.name}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Subject */}
          <section className="space-y-2">
            <div>
              <div className="text-[18px] font-semibold text-[#1F3A3D] leading-tight">
                ትምህርት
              </div>
              <div className="text-[12px] text-slate-500">Subject</div>
            </div>
            <div className="flex flex-wrap gap-2">
              {selectableSubjects.map((subject) => {
                const selected = subject.id === subjectId;
                return (
                  <button
                    key={subject.id}
                    type="button"
                    onClick={() => setSubjectId(subject.id)}
                    className={`min-h-[48px] rounded-xl px-4 py-2 text-left border transition cursor-pointer ${
                      selected
                        ? 'bg-[#2C5357] text-white border-[#2C5357]'
                        : 'bg-white text-[#1E293B] border-[#D1E5E6]'
                    }`}
                  >
                    <span className="block text-[16px] font-medium leading-tight">
                      {subject.nameAm}
                    </span>
                    {subject.nameEn && (
                      <span
                        className={`block text-[11px] leading-tight mt-0.5 ${
                          selected ? 'text-[#D1E5E6]' : 'text-slate-500'
                        }`}
                      >
                        {subject.nameEn}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Hours */}
          <section className="space-y-2">
            <div>
              <div className="text-[18px] font-semibold text-[#1F3A3D] leading-tight">
                ሰዓት
              </div>
              <div className="text-[12px] text-slate-500">Hours (steps of 0.5)</div>
            </div>
            <div className="rounded-xl bg-white border border-[#D1E5E6] p-3 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => adjustHours(-HOUR_STEP)}
                disabled={hours <= MIN_HOURS}
                aria-label="Decrease hours"
                className="min-w-[56px] min-h-[52px] rounded-xl bg-[#EBF3F3] text-[#1F3A3D] text-2xl font-bold disabled:opacity-40 cursor-pointer"
              >
                −
              </button>
              <div className="text-center">
                <div className="text-2xl font-bold text-[#1E293B]">{hours} ሰዓት</div>
                <div className="text-[12px] text-slate-500">
                  {hours === 1 ? '1 hour' : `${hours} hours`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => adjustHours(HOUR_STEP)}
                disabled={hours >= MAX_HOURS}
                aria-label="Increase hours"
                className="min-w-[56px] min-h-[52px] rounded-xl bg-[#EBF3F3] text-[#1F3A3D] text-2xl font-bold disabled:opacity-40 cursor-pointer"
              >
                +
              </button>
            </div>
          </section>

          {/* 4. Ethiopian Date */}
          <section className="space-y-2">
            <div>
              <div className="text-[18px] font-semibold text-[#1F3A3D] leading-tight">
                ቀን
              </div>
              <div className="text-[12px] text-slate-500">Ethiopian date</div>
            </div>
            <EthiopianDatePicker value={date} onChange={setDate} maxDate={today} />
          </section>

          {/* 5. More details (optional session notes) */}
          <section className="rounded-2xl bg-white border border-[#D1E5E6] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowNotes((prev) => !prev)}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between text-left cursor-pointer"
            >
              <div>
                <div className="text-[17px] font-semibold text-[#1F3A3D] leading-tight">
                  ተጨማሪ ዝርዝሮች (አማራጭ)
                </div>
                <div className="text-[12px] text-slate-500">
                  More details · Topic, understanding, homework, next plan
                </div>
              </div>
              <span className="text-[#2C5357] font-bold text-lg">
                {showNotes ? '▲' : '▼'}
              </span>
            </button>

            {showNotes && (
              <div className="px-4 pb-4 pt-2 border-t border-[#D1E5E6] space-y-4">
                {/* Topic */}
                <div className="space-y-1.5">
                  <label className="block">
                    <span className="block text-[16px] font-semibold text-[#1F3A3D]">
                      ርዕስ
                    </span>
                    <span className="block text-[12px] text-slate-500">Topic</span>
                  </label>
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="ለምሳሌ፡ ኳድራቲክ እኩልታዎች / e.g. Quadratic equations"
                    className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] bg-white px-3.5 text-[16px] text-[#1E293B]"
                  />
                </div>

                {/* Understanding 1..5 */}
                <div className="space-y-1.5">
                  <div>
                    <div className="text-[16px] font-semibold text-[#1F3A3D]">
                      መረዳት (1 – 5)
                    </div>
                    <div className="text-[12px] text-slate-500">
                      Understanding (1 = low, 5 = strong)
                    </div>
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
                          className={`min-h-[48px] rounded-xl font-bold text-[17px] border transition cursor-pointer ${
                            selected
                              ? 'bg-[#2C5357] text-white border-[#2C5357]'
                              : 'bg-[#EBF3F3] text-[#1F3A3D] border-[#D1E5E6]'
                          }`}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Homework */}
                <div className="space-y-1.5">
                  <div>
                    <div className="text-[16px] font-semibold text-[#1F3A3D]">
                      የቤት ሥራ
                    </div>
                    <div className="text-[12px] text-slate-500">Homework</div>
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
                          className={`min-h-[48px] rounded-xl px-2 py-2 text-center border transition cursor-pointer ${
                            selected
                              ? 'bg-[#2C5357] text-white border-[#2C5357]'
                              : 'bg-[#EBF3F3] text-[#1F3A3D] border-[#D1E5E6]'
                          }`}
                        >
                          <span className="block text-[14px] font-semibold leading-tight">
                            {opt.am}
                          </span>
                          <span
                            className={`block text-[11px] ${
                              selected ? 'text-[#D1E5E6]' : 'text-slate-500'
                            }`}
                          >
                            {opt.en}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Next lesson plan */}
                <div className="space-y-1.5">
                  <label className="block">
                    <span className="block text-[16px] font-semibold text-[#1F3A3D]">
                      የሚቀጥለው ክፍለ ጊዜ እቅድ
                    </span>
                    <span className="block text-[12px] text-slate-500">
                      Next lesson plan
                    </span>
                  </label>
                  <textarea
                    rows={2}
                    value={nextPlan}
                    onChange={(e) => setNextPlan(e.target.value)}
                    placeholder="ለምሳሌ፡ ልምምድ ጥያቄዎች / e.g. Practice problems"
                    className="w-full rounded-xl border border-[#D1E5E6] bg-white px-3.5 py-2.5 text-[16px] text-[#1E293B]"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Price preview */}
          {resolvedPrice != null && earnedPreview != null ? (
            <div className="rounded-xl bg-[#FEF3C7] text-[#92400E] px-4 py-3 flex items-center justify-between">
              <div>
                <div className="text-[16px] font-semibold">የክፍለ ጊዜ ዋጋ</div>
                <div className="text-[12px] opacity-80">
                  {formatBirr(resolvedPrice)} ብር/ሰዓት · Birr/hr
                </div>
              </div>
              <div className="text-right">
                <div className="text-[20px] font-bold">
                  {formatBirr(earnedPreview)} ብር
                </div>
                <div className="text-[12px] opacity-80">Total</div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#FEE2E2] text-[#991B1B] px-4 py-3 text-sm">
              <div className="font-semibold">ለዚህ ቀን የክፍል ዋጋ አልተገኘም</div>
              <div className="text-[12px]">
                No grade price found for this student on this date.
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-[#FEE2E2] text-[#991B1B] px-4 py-3 text-sm">
              {error}
            </div>
          )}

          {/* Save button */}
          <button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            className="w-full min-h-[56px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center active:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <span className="block text-[18px] font-semibold leading-tight">
              {saving
                ? 'በማስቀመጥ ላይ...'
                : isEditing
                  ? 'ለውጥ አስቀምጥ'
                  : 'አስቀምጥ'}
            </span>
            <span className="block text-[12px] text-[#D1E5E6] mt-0.5">
              {saving
                ? 'Saving...'
                : isEditing
                  ? 'Save changes'
                  : 'Save session'}
            </span>
          </button>
        </>
      )}
    </div>
  );
}
