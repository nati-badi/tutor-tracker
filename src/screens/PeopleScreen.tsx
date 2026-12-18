import { useState } from 'react';
import { EthiopianDatePicker } from '../components/EthiopianDatePicker';
import type {
  Family,
  Grade,
  Session,
  Settings,
  Student,
  StudentGrade,
} from '../db/types';
import { getLocalizedName, useI18n } from '../i18n';
import { formatEthiopianDate, getTodayGregorian } from '../logic/dates';
import {
  birrToSantim,
  formatBirr,
  getGradeOnDate,
  santimToBirr,
  type DueRule,
} from '../logic/money';
import {
  getCallUrl,
  getTelegramUrl,
  getWhatsAppUrl,
} from '../logic/phone';
import { sortGrades } from '../logic/settingsRules';

interface PeopleScreenProps {
  families: Family[];
  students: Student[];
  grades: Grade[];
  studentGrades: StudentGrade[];
  sessions: Session[];
  settings: Settings;
  onSaveFamily: (family: Family) => Promise<void>;
  onToggleFamilyActive: (familyId: string, active: boolean) => Promise<void>;
  onSaveStudent: (
    student: Student,
    gradeSelection?:
      | { mode: 'new'; gradeId: string }
      | { mode: 'change'; gradeId: string },
  ) => Promise<void>;
  onToggleStudentActive: (studentId: string, active: boolean) => Promise<void>;
}

function ContactButtons({
  phone,
  telegramUsername,
}: {
  phone?: string;
  telegramUsername?: string;
}) {
  const { t } = useI18n();
  const callUrl = phone ? getCallUrl(phone) : null;
  const waUrl = phone ? getWhatsAppUrl(phone) : null;
  const tgUrl = getTelegramUrl(phone ?? '', telegramUsername);

  if (!callUrl && !waUrl && !tgUrl) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-1.5 mt-1.5">
      {callUrl && (
        <a
          href={callUrl}
          className="min-h-[36px] px-3 rounded-lg bg-[#EBF3F3] text-[#1F3A3D] text-xs font-semibold inline-flex items-center"
        >
          {t('people.call')}
        </a>
      )}
      {tgUrl && (
        <a
          href={tgUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[36px] px-3 rounded-lg bg-[#EBF3F3] text-[#1F3A3D] text-xs font-semibold inline-flex items-center"
        >
          {t('people.telegram')}
        </a>
      )}
      {waUrl && (
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[36px] px-3 rounded-lg bg-[#EBF3F3] text-[#1F3A3D] text-xs font-semibold inline-flex items-center"
        >
          {t('people.whatsapp')}
        </a>
      )}
    </div>
  );
}

export function PeopleScreen({
  families,
  students,
  grades,
  studentGrades,
  settings,
  onSaveFamily,
  onToggleFamilyActive,
  onSaveStudent,
  onToggleStudentActive,
}: PeopleScreenProps) {
  const { lang, t } = useI18n();
  const today = getTodayGregorian();
  const [showHidden, setShowHidden] = useState(false);

  const orderedGrades = sortGrades(grades);
  const activeGrades = orderedGrades.filter((g) => g.active);
  const gradeById = new Map(grades.map((g) => [g.id, g]));

  // Family form state
  const [editingFamily, setEditingFamily] = useState<Family | 'new' | null>(null);
  const [famName, setFamName] = useState('');
  const [famParentName, setFamParentName] = useState('');
  const [famParentPhone, setFamParentPhone] = useState('');
  const [famTelegram, setFamTelegram] = useState('');
  const [famDueRule, setFamDueRule] = useState<DueRule>(settings.defaultDueRule);
  const [famDueHours, setFamDueHours] = useState('24');

  // Student form state
  const [editingStudent, setEditingStudent] = useState<
    { mode: 'new'; familyId: string } | { mode: 'edit'; student: Student } | null
  >(null);
  const [stuName, setStuName] = useState('');
  const [stuFamilyId, setStuFamilyId] = useState('');
  const [stuGradeId, setStuGradeId] = useState('');
  const [stuInitialGradeId, setStuInitialGradeId] = useState<string | null>(null);
  const [stuPhone, setStuPhone] = useState('');
  const [stuTelegram, setStuTelegram] = useState('');
  const [stuMonthStart, setStuMonthStart] = useState(today);
  const [stuCycleHours, setStuCycleHours] = useState(
    String(settings.defaultCycleHours),
  );
  const [stuMonthDays, setStuMonthDays] = useState(
    String(settings.defaultMonthDays),
  );
  const [stuExpectedHours, setStuExpectedHours] = useState(
    String(settings.defaultExpectedHours),
  );
  const [stuPriceOverride, setStuPriceOverride] = useState('');

  const [saving, setSaving] = useState(false);

  function getDueRuleShortLabel(rule: DueRule, familyDueHours?: number): string {
    if (rule === 'any') return t('people.dueRuleAnyShort');
    if (rule === 'familyHours') {
      return t('people.dueRuleFamilyHoursShort', {
        hours: familyDueHours ?? 24,
      });
    }
    return t('people.dueRuleAllShort');
  }

  function openNewFamily() {
    setEditingFamily('new');
    setFamName('');
    setFamParentName('');
    setFamParentPhone('');
    setFamTelegram('');
    setFamDueRule(settings.defaultDueRule);
    setFamDueHours('24');
  }

  function openEditFamily(family: Family) {
    setEditingFamily(family);
    setFamName(family.name);
    setFamParentName(family.parentName ?? '');
    setFamParentPhone(family.parentPhone);
    setFamTelegram(family.parentTelegramUsername ?? '');
    setFamDueRule(family.dueRule);
    setFamDueHours(String(family.familyDueHours ?? 24));
  }

  async function handleSubmitFamily(e: React.FormEvent) {
    e.preventDefault();
    if (!famName.trim() || !famParentPhone.trim()) return;
    setSaving(true);
    try {
      const parsedDueHours = Number(famDueHours);
      const family: Family = {
        id:
          editingFamily && editingFamily !== 'new'
            ? editingFamily.id
            : crypto.randomUUID(),
        name: famName.trim(),
        parentName: famParentName.trim() || undefined,
        parentPhone: famParentPhone.trim(),
        parentTelegramUsername: famTelegram.trim() || undefined,
        dueRule: famDueRule,
        familyDueHours:
          famDueRule === 'familyHours' && parsedDueHours > 0
            ? parsedDueHours
            : undefined,
        active:
          editingFamily && editingFamily !== 'new' ? editingFamily.active : true,
      };
      await onSaveFamily(family);
      setEditingFamily(null);
    } finally {
      setSaving(false);
    }
  }

  function openNewStudent(familyId: string) {
    setEditingStudent({ mode: 'new', familyId });
    setStuName('');
    setStuFamilyId(familyId);
    setStuGradeId(activeGrades[0]?.id ?? orderedGrades[0]?.id ?? '');
    setStuInitialGradeId(null);
    setStuPhone('');
    setStuTelegram('');
    setStuMonthStart(today);
    setStuCycleHours(String(settings.defaultCycleHours));
    setStuMonthDays(String(settings.defaultMonthDays));
    setStuExpectedHours(String(settings.defaultExpectedHours));
    setStuPriceOverride('');
  }

  function openEditStudent(student: Student) {
    const currentGradeId = getGradeOnDate(studentGrades, student.id, today);
    setEditingStudent({ mode: 'edit', student });
    setStuName(student.name);
    setStuFamilyId(student.familyId);
    setStuGradeId(
      currentGradeId ?? activeGrades[0]?.id ?? orderedGrades[0]?.id ?? '',
    );
    setStuInitialGradeId(currentGradeId);
    setStuPhone(student.phone ?? '');
    setStuTelegram(student.telegramUsername ?? '');
    setStuMonthStart(student.monthStart);
    setStuCycleHours(String(student.cycleHours));
    setStuMonthDays(String(student.monthDays));
    setStuExpectedHours(String(student.expectedHours));
    setStuPriceOverride(
      student.priceOverride != null
        ? String(santimToBirr(student.priceOverride))
        : '',
    );
  }

  async function handleSubmitStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStudent || !stuName.trim() || !stuFamilyId) return;
    setSaving(true);
    try {
      const overrideBirr = stuPriceOverride.trim()
        ? Number(stuPriceOverride)
        : NaN;
      const student: Student = {
        id:
          editingStudent.mode === 'edit'
            ? editingStudent.student.id
            : crypto.randomUUID(),
        familyId: stuFamilyId,
        name: stuName.trim(),
        phone: stuPhone.trim() || undefined,
        telegramUsername: stuTelegram.trim() || undefined,
        monthStart: stuMonthStart,
        cycleHours: Math.max(
          1,
          Number(stuCycleHours) || settings.defaultCycleHours,
        ),
        monthDays: Math.max(
          1,
          Number(stuMonthDays) || settings.defaultMonthDays,
        ),
        expectedHours: Math.max(
          1,
          Number(stuExpectedHours) || settings.defaultExpectedHours,
        ),
        priceOverride:
          Number.isFinite(overrideBirr) && overrideBirr > 0
            ? birrToSantim(overrideBirr)
            : undefined,
        active:
          editingStudent.mode === 'edit' ? editingStudent.student.active : true,
      };

      const gradeSelection =
        editingStudent.mode === 'new' && stuGradeId
          ? ({ mode: 'new', gradeId: stuGradeId } as const)
          : editingStudent.mode === 'edit' &&
              stuGradeId &&
              stuGradeId !== stuInitialGradeId
            ? ({ mode: 'change', gradeId: stuGradeId } as const)
            : undefined;

      await onSaveStudent(student, gradeSelection);
      setEditingStudent(null);
    } finally {
      setSaving(false);
    }
  }

  const visibleFamilies = families.filter((f) => showHidden || f.active);

  // Render Family Form
  if (editingFamily) {
    return (
      <form onSubmit={handleSubmitFamily} className="space-y-4 pb-24">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-bold text-[#1F3A3D]">
            {editingFamily === 'new'
              ? t('people.newFamilyTitle')
              : t('people.editFamily')}
          </h2>
          <button
            type="button"
            onClick={() => setEditingFamily(null)}
            className="min-h-[40px] px-3 rounded-lg border border-[#D1E5E6] bg-white text-sm text-slate-600 cursor-pointer"
          >
            {t('common.back')}
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-4 shadow-sm">
          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
              {t('people.familyName')}
            </label>
            <input
              type="text"
              required
              value={famName}
              onChange={(e) => setFamName(e.target.value)}
              placeholder="Demo Family"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
              {t('people.parentName')}
            </label>
            <input
              type="text"
              value={famParentName}
              onChange={(e) => setFamParentName(e.target.value)}
              placeholder="Parent A"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
              {t('people.parentPhone')}
            </label>
            <input
              type="tel"
              required
              value={famParentPhone}
              onChange={(e) => setFamParentPhone(e.target.value)}
              placeholder="0900000000"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
              {t('people.telegramOptional')}
            </label>
            <input
              type="text"
              value={famTelegram}
              onChange={(e) => setFamTelegram(e.target.value)}
              placeholder="@username"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1.5">
              {t('people.dueRule')}
            </label>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  { id: 'all', key: 'people.dueRuleAll' },
                  { id: 'any', key: 'people.dueRuleAny' },
                  { id: 'familyHours', key: 'people.dueRuleFamilyHours' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFamDueRule(opt.id)}
                  className={`min-h-[48px] rounded-xl border px-3 py-2 text-left text-[15px] font-semibold cursor-pointer ${
                    famDueRule === opt.id
                      ? 'bg-[#1F3A3D] text-white border-[#1F3A3D]'
                      : 'bg-white text-[#1E293B] border-[#D1E5E6]'
                  }`}
                >
                  {t(opt.key)}
                </button>
              ))}
            </div>
          </div>

          {famDueRule === 'familyHours' && (
            <div>
              <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
                {t('people.familyDueHours')}
              </label>
              <input
                type="number"
                min="1"
                step="0.5"
                value={famDueHours}
                onChange={(e) => setFamDueHours(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
              />
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[52px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center text-[18px] font-semibold disabled:opacity-60 cursor-pointer"
        >
          {saving ? t('common.saving') : t('common.save')}
        </button>
      </form>
    );
  }

  // Render Student Form
  if (editingStudent) {
    const selectableGrades = orderedGrades.filter(
      (g) => g.active || g.id === stuGradeId,
    );

    return (
      <form onSubmit={handleSubmitStudent} className="space-y-4 pb-24">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-bold text-[#1F3A3D]">
            {editingStudent.mode === 'new'
              ? t('people.newStudentTitle')
              : t('people.editStudentTitle')}
          </h2>
          <button
            type="button"
            onClick={() => setEditingStudent(null)}
            className="min-h-[40px] px-3 rounded-lg border border-[#D1E5E6] bg-white text-sm text-slate-600 cursor-pointer"
          >
            {t('common.back')}
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-4 shadow-sm">
          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
              {t('people.studentName')}
            </label>
            <input
              type="text"
              required
              value={stuName}
              onChange={(e) => setStuName(e.target.value)}
              placeholder="Student A"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
              {t('people.grade')}
            </label>
            <select
              value={stuGradeId}
              onChange={(e) => setStuGradeId(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base bg-white"
            >
              {selectableGrades.map((g) => (
                <option key={g.id} value={g.id}>
                  {getLocalizedName(g, lang)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
              {t('people.monthStart')}
            </label>
            <EthiopianDatePicker
              value={stuMonthStart}
              onChange={setStuMonthStart}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[13px] font-semibold text-[#1F3A3D] mb-1">
                {t('people.cycleHours')}
              </label>
              <input
                type="number"
                min="1"
                step="0.5"
                value={stuCycleHours}
                onChange={(e) => setStuCycleHours(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2 text-base"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1F3A3D] mb-1">
                {t('people.monthDays')}
              </label>
              <input
                type="number"
                min="1"
                value={stuMonthDays}
                onChange={(e) => setStuMonthDays(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2 text-base"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1F3A3D] mb-1">
                {t('people.expectedHours')}
              </label>
              <input
                type="number"
                min="1"
                step="0.5"
                value={stuExpectedHours}
                onChange={(e) => setStuExpectedHours(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2 text-base"
              />
            </div>
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
              {t('people.priceOverride')}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={stuPriceOverride}
              onChange={(e) => setStuPriceOverride(e.target.value)}
              placeholder={t('people.priceOverridePlaceholder')}
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
              {t('people.studentPhone')}
            </label>
            <input
              type="tel"
              value={stuPhone}
              onChange={(e) => setStuPhone(e.target.value)}
              placeholder="0900000000"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D] mb-1">
              {t('people.studentTelegram')}
            </label>
            <input
              type="text"
              value={stuTelegram}
              onChange={(e) => setStuTelegram(e.target.value)}
              placeholder="@username"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[52px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center text-[18px] font-semibold disabled:opacity-60 cursor-pointer"
        >
          {saving ? t('common.saving') : t('common.save')}
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[18px] font-bold text-[#1F3A3D]">
          {t('people.title')}
        </h2>
        <button
          type="button"
          onClick={openNewFamily}
          className="min-h-[44px] px-4 rounded-xl bg-[#1F3A3D] text-white text-sm font-semibold cursor-pointer"
        >
          {t('people.addFamily')}
        </button>
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
        <input
          type="checkbox"
          checked={showHidden}
          onChange={(e) => setShowHidden(e.target.checked)}
          className="w-4 h-4 accent-[#1F3A3D]"
        />
        <span>{t('common.showHidden')}</span>
      </label>

      {visibleFamilies.length === 0 ? (
        <section className="rounded-2xl bg-white border border-[#D1E5E6] p-6 text-center space-y-2 shadow-sm">
          <p className="text-[16px] font-semibold text-[#1F3A3D]">
            {t('people.emptyTitle')}
          </p>
          <p className="text-[13px] text-slate-500">{t('people.emptyBody')}</p>
        </section>
      ) : (
        <div className="space-y-4">
          {visibleFamilies.map((family) => {
            const famStudents = students.filter(
              (s) => s.familyId === family.id && (showHidden || s.active),
            );
            const dueRuleLabel = getDueRuleShortLabel(
              family.dueRule,
              family.familyDueHours,
            );

            return (
              <section
                key={family.id}
                className={`rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm ${
                  !family.active ? 'opacity-65' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[18px] font-bold text-[#1F3A3D]">
                        {family.name}
                      </h3>
                      {!family.active && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                          {t('common.hidden')}
                        </span>
                      )}
                    </div>
                    {family.parentName && (
                      <p className="text-xs text-slate-600">
                        {family.parentName}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 mt-0.5">
                      {family.parentPhone} · {dueRuleLabel}
                    </p>
                  </div>

                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditFamily(family)}
                      className="min-h-[36px] px-3 rounded-lg border border-[#D1E5E6] text-xs font-semibold text-[#1F3A3D] cursor-pointer"
                    >
                      {t('common.edit')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleFamilyActive(family.id, !family.active)
                      }
                      className="min-h-[36px] px-3 rounded-lg border border-[#D1E5E6] text-xs text-slate-600 cursor-pointer"
                    >
                      {family.active ? t('common.hide') : t('common.show')}
                    </button>
                  </div>
                </div>

                <ContactButtons
                  phone={family.parentPhone}
                  telegramUsername={family.parentTelegramUsername}
                />

                {/* Students in this family */}
                <div className="pt-2 border-t border-[#D1E5E6] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#2C5357]">
                      {t('people.studentsCount', { count: famStudents.length })}
                    </span>
                    <button
                      type="button"
                      onClick={() => openNewStudent(family.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#2C5357] text-white text-xs font-semibold cursor-pointer"
                    >
                      {t('people.addStudent')}
                    </button>
                  </div>

                  {famStudents.map((student) => {
                    const gradeId = getGradeOnDate(
                      studentGrades,
                      student.id,
                      today,
                    );
                    const grade = gradeId ? gradeById.get(gradeId) : undefined;
                    return (
                      <div
                        key={student.id}
                        className={`rounded-xl border border-[#D1E5E6] p-3 bg-[#F8FBFB] space-y-1.5 ${
                          !student.active ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[16px] font-bold text-[#1F3A3D]">
                                {student.name}
                              </span>
                              {grade != null && (
                                <span className="text-xs px-2 py-0.5 rounded-full bg-[#EBF3F3] text-[#2C5357] font-semibold">
                                  {getLocalizedName(grade, lang)}
                                </span>
                              )}
                              {!student.active && (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                                  {t('common.hidden')}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {t('people.studentCycleSummary', {
                                hours: student.cycleHours,
                                date: formatEthiopianDate(
                                  student.monthStart,
                                  lang,
                                ),
                              })}
                            </p>
                            {student.priceOverride != null && (
                              <p className="text-xs font-semibold text-[#92400E] mt-0.5">
                                {t('people.specialPrice', {
                                  price: formatBirr(student.priceOverride),
                                })}
                              </p>
                            )}
                          </div>

                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditStudent(student)}
                              className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs font-semibold text-[#1F3A3D] cursor-pointer"
                            >
                              {t('common.edit')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onToggleStudentActive(
                                  student.id,
                                  !student.active,
                                )
                              }
                              className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs text-slate-600 cursor-pointer"
                            >
                              {student.active
                                ? t('common.hide')
                                : t('common.show')}
                            </button>
                          </div>
                        </div>

                        {student.phone && (
                          <ContactButtons
                            phone={student.phone}
                            telegramUsername={student.telegramUsername}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
