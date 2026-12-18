import { useState } from 'react';
import { EthiopianDatePicker } from '../components/EthiopianDatePicker';
import type {
  Family,
  Session,
  Settings,
  Student,
  StudentGrade,
} from '../db/types';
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

interface PeopleScreenProps {
  families: Family[];
  students: Student[];
  studentGrades: StudentGrade[];
  sessions: Session[];
  settings: Settings;
  onSaveFamily: (family: Family) => Promise<void>;
  onToggleFamilyActive: (familyId: string, active: boolean) => Promise<void>;
  onSaveStudent: (
    student: Student,
    initialGrade?: { grade: number; fromDate: string },
  ) => Promise<void>;
  onToggleStudentActive: (studentId: string, active: boolean) => Promise<void>;
  onAddStudentGrade: (grade: StudentGrade) => Promise<void>;
}

function getDueRuleLabel(rule: DueRule, familyDueHours?: number): {
  am: string;
  en: string;
} {
  if (rule === 'any') {
    return { am: 'አንዱ ሲጨርስ', en: 'Any student finished' };
  }
  if (rule === 'familyHours') {
    return {
      am: `የቤተሰብ ${familyDueHours ?? 24} ሰዓት`,
      en: `Family ${familyDueHours ?? 24} hrs`,
    };
  }
  return { am: 'ሁሉም ሲጨርሱ', en: 'All students finished' };
}

function ContactButtons({
  phone,
  telegramUsername,
}: {
  phone?: string;
  telegramUsername?: string;
}) {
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
          ደውል · Call
        </a>
      )}
      {tgUrl && (
        <a
          href={tgUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[36px] px-3 rounded-lg bg-[#EBF3F3] text-[#1F3A3D] text-xs font-semibold inline-flex items-center"
        >
          ቴሌግራም · Telegram
        </a>
      )}
      {waUrl && (
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[36px] px-3 rounded-lg bg-[#EBF3F3] text-[#1F3A3D] text-xs font-semibold inline-flex items-center"
        >
          ዋትስአፕ · WhatsApp
        </a>
      )}
    </div>
  );
}

export function PeopleScreen({
  families,
  students,
  studentGrades,
  settings,
  onSaveFamily,
  onToggleFamilyActive,
  onSaveStudent,
  onToggleStudentActive,
  onAddStudentGrade,
}: PeopleScreenProps) {
  const today = getTodayGregorian();
  const [showHidden, setShowHidden] = useState(false);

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
  const [stuGrade, setStuGrade] = useState('10');
  const [stuGradeDate, setStuGradeDate] = useState(today);
  const [stuPhone, setStuPhone] = useState('');
  const [stuTelegram, setStuTelegram] = useState('');
  const [stuMonthStart, setStuMonthStart] = useState(today);
  const [stuCycleHours, setStuCycleHours] = useState(String(settings.defaultCycleHours));
  const [stuMonthDays, setStuMonthDays] = useState(String(settings.defaultMonthDays));
  const [stuExpectedHours, setStuExpectedHours] = useState(
    String(settings.defaultExpectedHours),
  );
  const [stuPriceOverride, setStuPriceOverride] = useState('');

  // Grade change sub-form when editing an existing student
  const [newGradeValue, setNewGradeValue] = useState('11');
  const [newGradeFromDate, setNewGradeFromDate] = useState(today);

  const [saving, setSaving] = useState(false);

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
        id: editingFamily && editingFamily !== 'new' ? editingFamily.id : crypto.randomUUID(),
        name: famName.trim(),
        parentName: famParentName.trim() || undefined,
        parentPhone: famParentPhone.trim(),
        parentTelegramUsername: famTelegram.trim() || undefined,
        dueRule: famDueRule,
        familyDueHours:
          famDueRule === 'familyHours' && parsedDueHours > 0 ? parsedDueHours : undefined,
        active: editingFamily && editingFamily !== 'new' ? editingFamily.active : true,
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
    setStuGrade('10');
    setStuGradeDate(today);
    setStuPhone('');
    setStuTelegram('');
    setStuMonthStart(today);
    setStuCycleHours(String(settings.defaultCycleHours));
    setStuMonthDays(String(settings.defaultMonthDays));
    setStuExpectedHours(String(settings.defaultExpectedHours));
    setStuPriceOverride('');
  }

  function openEditStudent(student: Student) {
    const currentGrade = getGradeOnDate(studentGrades, student.id, today);
    setEditingStudent({ mode: 'edit', student });
    setStuName(student.name);
    setStuFamilyId(student.familyId);
    setStuPhone(student.phone ?? '');
    setStuTelegram(student.telegramUsername ?? '');
    setStuMonthStart(student.monthStart);
    setStuCycleHours(String(student.cycleHours));
    setStuMonthDays(String(student.monthDays));
    setStuExpectedHours(String(student.expectedHours));
    setStuPriceOverride(
      student.priceOverride != null ? String(santimToBirr(student.priceOverride)) : '',
    );
    setNewGradeValue(String(currentGrade ? Math.min(12, currentGrade + 1) : 10));
    setNewGradeFromDate(today);
  }

  async function handleSubmitStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStudent || !stuName.trim() || !stuFamilyId) return;
    setSaving(true);
    try {
      const overrideBirr = stuPriceOverride.trim() ? Number(stuPriceOverride) : NaN;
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
        cycleHours: Math.max(1, Number(stuCycleHours) || settings.defaultCycleHours),
        monthDays: Math.max(1, Number(stuMonthDays) || settings.defaultMonthDays),
        expectedHours: Math.max(
          1,
          Number(stuExpectedHours) || settings.defaultExpectedHours,
        ),
        priceOverride:
          Number.isFinite(overrideBirr) && overrideBirr > 0
            ? birrToSantim(overrideBirr)
            : undefined,
        active: editingStudent.mode === 'edit' ? editingStudent.student.active : true,
      };

      const initialGrade =
        editingStudent.mode === 'new'
          ? { grade: Number(stuGrade) || 10, fromDate: stuGradeDate }
          : undefined;

      await onSaveStudent(student, initialGrade);
      setEditingStudent(null);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddGradeChange() {
    if (!editingStudent || editingStudent.mode !== 'edit') return;
    const gradeNum = Number(newGradeValue);
    if (!Number.isInteger(gradeNum) || gradeNum < 1) return;
    setSaving(true);
    try {
      await onAddStudentGrade({
        id: crypto.randomUUID(),
        studentId: editingStudent.student.id,
        grade: gradeNum,
        fromDate: newGradeFromDate,
      });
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
          <div>
            <h2 className="text-[18px] font-bold text-[#1F3A3D]">
              {editingFamily === 'new' ? 'አዲስ ቤተሰብ ጨምር' : 'ቤተሰብ አርትዕ'}
            </h2>
            <p className="text-[12px] text-slate-500">
              {editingFamily === 'new' ? 'Add family' : 'Edit family'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingFamily(null)}
            className="min-h-[40px] px-3 rounded-lg border border-[#D1E5E6] bg-white text-sm text-slate-600 cursor-pointer"
          >
            ተመለስ · Back
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-4 shadow-sm">
          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D]">
              የቤተሰብ ስም
            </label>
            <p className="text-[12px] text-slate-500 mb-1">Family name</p>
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
            <label className="block text-[16px] font-semibold text-[#1F3A3D]">
              የእናት ስም (አማራጭ)
            </label>
            <p className="text-[12px] text-slate-500 mb-1">
              Mother&apos;s name (optional)
            </p>
            <input
              type="text"
              value={famParentName}
              onChange={(e) => setFamParentName(e.target.value)}
              placeholder="Parent A"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D]">
              የእናት ስልክ ቁጥር
            </label>
            <p className="text-[12px] text-slate-500 mb-1">Mother&apos;s phone number</p>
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
            <label className="block text-[16px] font-semibold text-[#1F3A3D]">
              ቴሌግራም @username (አማራጭ)
            </label>
            <p className="text-[12px] text-slate-500 mb-1">
              Telegram username (optional)
            </p>
            <input
              type="text"
              value={famTelegram}
              onChange={(e) => setFamTelegram(e.target.value)}
              placeholder="@username"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D]">
              የክፍያ ማስታወሻ ህግ
            </label>
            <p className="text-[12px] text-slate-500 mb-1">Family payment due rule</p>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  { id: 'all', am: 'ሁሉም ተማሪዎች ሲጨርሱ', en: 'All students finished' },
                  { id: 'any', am: 'አንድ ተማሪ ሲጨርስ', en: 'Any student finished' },
                  { id: 'familyHours', am: 'የቤተሰብ ጠቅላላ ሰዓት', en: 'Total family hours' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFamDueRule(opt.id)}
                  className={`min-h-[48px] rounded-xl border px-3 py-2 text-left cursor-pointer ${
                    famDueRule === opt.id
                      ? 'bg-[#1F3A3D] text-white border-[#1F3A3D]'
                      : 'bg-white text-[#1E293B] border-[#D1E5E6]'
                  }`}
                >
                  <span className="block text-[15px] font-semibold">{opt.am}</span>
                  <span
                    className={`block text-[11px] ${
                      famDueRule === opt.id ? 'text-[#D1E5E6]' : 'text-slate-500'
                    }`}
                  >
                    {opt.en}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {famDueRule === 'familyHours' && (
            <div>
              <label className="block text-[16px] font-semibold text-[#1F3A3D]">
                የቤተሰብ ሰዓት ገደብ
              </label>
              <p className="text-[12px] text-slate-500 mb-1">Family due hours</p>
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
          className="w-full min-h-[52px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center disabled:opacity-60 cursor-pointer"
        >
          <span className="block text-[18px] font-semibold leading-tight">
            {saving ? 'በማስቀመጥ ላይ...' : 'አስቀምጥ'}
          </span>
          <span className="block text-[12px] text-[#D1E5E6]">Save family</span>
        </button>
      </form>
    );
  }

  // Render Student Form
  if (editingStudent) {
    const existingGradeHistory =
      editingStudent.mode === 'edit'
        ? studentGrades
            .filter((g) => g.studentId === editingStudent.student.id)
            .sort((a, b) => b.fromDate.localeCompare(a.fromDate))
        : [];

    return (
      <form onSubmit={handleSubmitStudent} className="space-y-4 pb-24">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-bold text-[#1F3A3D]">
              {editingStudent.mode === 'new' ? 'አዲስ ተማሪ ጨምር' : 'ተማሪ አርትዕ'}
            </h2>
            <p className="text-[12px] text-slate-500">
              {editingStudent.mode === 'new' ? 'Add student' : 'Edit student'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingStudent(null)}
            className="min-h-[40px] px-3 rounded-lg border border-[#D1E5E6] bg-white text-sm text-slate-600 cursor-pointer"
          >
            ተመለስ · Back
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-4 shadow-sm">
          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D]">
              የተማሪ ስም
            </label>
            <p className="text-[12px] text-slate-500 mb-1">Student name</p>
            <input
              type="text"
              required
              value={stuName}
              onChange={(e) => setStuName(e.target.value)}
              placeholder="Student A"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          {editingStudent.mode === 'new' && (
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-[16px] font-semibold text-[#1F3A3D]">
                  ክፍል
                </label>
                <p className="text-[12px] text-slate-500 mb-1">Grade</p>
                <select
                  value={stuGrade}
                  onChange={(e) => setStuGrade(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base bg-white"
                >
                  {[9, 10, 11, 12].map((g) => (
                    <option key={g} value={g}>
                      ክፍል {g} (Grade {g})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[16px] font-semibold text-[#1F3A3D]">
                  ክፍሉ የሚጀምርበት ቀን
                </label>
                <p className="text-[12px] text-slate-500 mb-1">Grade start date</p>
                <EthiopianDatePicker
                  value={stuGradeDate}
                  onChange={setStuGradeDate}
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D]">
              የትምህርት ወር መጀመሪያ ቀን
            </label>
            <p className="text-[12px] text-slate-500 mb-1">Teaching month start date</p>
            <EthiopianDatePicker
              value={stuMonthStart}
              onChange={setStuMonthStart}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[13px] font-semibold text-[#1F3A3D]">
                የዑደት ሰዓት
              </label>
              <p className="text-[11px] text-slate-500 mb-1">Cycle hrs</p>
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
              <label className="block text-[13px] font-semibold text-[#1F3A3D]">
                የወር ቀናት
              </label>
              <p className="text-[11px] text-slate-500 mb-1">Month days</p>
              <input
                type="number"
                min="1"
                value={stuMonthDays}
                onChange={(e) => setStuMonthDays(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-2 text-base"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1F3A3D]">
                የሚጠበቅ ሰዓት
              </label>
              <p className="text-[11px] text-slate-500 mb-1">Expected hrs</p>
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
            <label className="block text-[16px] font-semibold text-[#1F3A3D]">
              ልዩ የሰዓት ዋጋ (አማራጭ፣ በብር)
            </label>
            <p className="text-[12px] text-slate-500 mb-1">
              Special price override in Birr (optional; leaves old sessions unchanged)
            </p>
            <input
              type="number"
              min="0"
              step="any"
              value={stuPriceOverride}
              onChange={(e) => setStuPriceOverride(e.target.value)}
              placeholder="ባዶ ከሆነ የክፍል ዋጋ ይጠቀማል / Empty = grade price"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D]">
              የተማሪ ስልክ (አማራጭ)
            </label>
            <p className="text-[12px] text-slate-500 mb-1">Student phone (optional)</p>
            <input
              type="tel"
              value={stuPhone}
              onChange={(e) => setStuPhone(e.target.value)}
              placeholder="0900000000"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>

          <div>
            <label className="block text-[16px] font-semibold text-[#1F3A3D]">
              የተማሪ ቴሌግራም @username (አማራጭ)
            </label>
            <p className="text-[12px] text-slate-500 mb-1">
              Student Telegram username (optional)
            </p>
            <input
              type="text"
              value={stuTelegram}
              onChange={(e) => setStuTelegram(e.target.value)}
              placeholder="@username"
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] px-3 text-base"
            />
          </div>
        </div>

        {/* Grade history when editing an existing student */}
        {editingStudent.mode === 'edit' && (
          <div className="rounded-2xl bg-white border border-[#D1E5E6] p-4 space-y-3 shadow-sm">
            <div>
              <h3 className="text-[16px] font-bold text-[#1F3A3D]">የክፍል ታሪክ</h3>
              <p className="text-[12px] text-slate-500">
                Grade history (changing grade from a date only affects sessions on or after that date)
              </p>
            </div>
            <ul className="space-y-1.5">
              {existingGradeHistory.map((g) => (
                <li
                  key={g.id}
                  className="flex items-center justify-between rounded-lg bg-[#EBF3F3] px-3 py-2 text-sm"
                >
                  <span className="font-semibold text-[#1F3A3D]">
                    ክፍል {g.grade} (Grade {g.grade})
                  </span>
                  <span className="text-xs text-slate-600">
                    ከ {formatEthiopianDate(g.fromDate)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="pt-2 border-t border-[#D1E5E6] space-y-2">
              <p className="text-xs font-semibold text-[#2C5357]">
                አዲስ ክፍል ጨምር · Add grade change
              </p>
              <div className="grid grid-cols-1 gap-2">
                <select
                  value={newGradeValue}
                  onChange={(e) => setNewGradeValue(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#D1E5E6] px-3 text-sm bg-white"
                >
                  {[9, 10, 11, 12].map((g) => (
                    <option key={g} value={g}>
                      ክፍል {g} (Grade {g})
                    </option>
                  ))}
                </select>
                <EthiopianDatePicker
                  value={newGradeFromDate}
                  onChange={setNewGradeFromDate}
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleAddGradeChange}
                  className="min-h-[44px] rounded-xl bg-[#2C5357] text-white text-sm font-semibold cursor-pointer"
                >
                  ክፍል ቀይር · Save grade change
                </button>
              </div>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[52px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center disabled:opacity-60 cursor-pointer"
        >
          <span className="block text-[18px] font-semibold leading-tight">
            {saving ? 'በማስቀመጥ ላይ...' : 'አስቀምጥ'}
          </span>
          <span className="block text-[12px] text-[#D1E5E6]">Save student</span>
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[18px] font-bold text-[#1F3A3D]">ቤተሰቦች እና ተማሪዎች</h2>
          <p className="text-[12px] text-slate-500">Families &amp; students</p>
        </div>
        <button
          type="button"
          onClick={openNewFamily}
          className="min-h-[44px] px-4 rounded-xl bg-[#1F3A3D] text-white text-sm font-semibold cursor-pointer"
        >
          + ቤተሰብ · Add family
        </button>
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
        <input
          type="checkbox"
          checked={showHidden}
          onChange={(e) => setShowHidden(e.target.checked)}
          className="w-4 h-4 accent-[#1F3A3D]"
        />
        <span>የተደበቁ አሳይ · Show hidden</span>
      </label>

      {visibleFamilies.length === 0 ? (
        <section className="rounded-2xl bg-white border border-[#D1E5E6] p-6 text-center space-y-2 shadow-sm">
          <p className="text-[16px] font-semibold text-[#1F3A3D]">
            ምንም ቤተሰብ የለም
          </p>
          <p className="text-[12px] text-slate-500">
            No families yet. Tap &ldquo;Add family&rdquo; above to get started.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {visibleFamilies.map((family) => {
            const famStudents = students.filter(
              (s) => s.familyId === family.id && (showHidden || s.active),
            );
            const dueRuleLabel = getDueRuleLabel(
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
                          ተደብቋል · Hidden
                        </span>
                      )}
                    </div>
                    {family.parentName && (
                      <p className="text-xs text-slate-600">{family.parentName}</p>
                    )}
                    <p className="text-xs text-slate-500 mt-0.5">
                      {family.parentPhone} · {dueRuleLabel.am} ({dueRuleLabel.en})
                    </p>
                  </div>

                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditFamily(family)}
                      className="min-h-[36px] px-3 rounded-lg border border-[#D1E5E6] text-xs font-semibold text-[#1F3A3D] cursor-pointer"
                    >
                      አርትዕ · Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFamilyActive(family.id, !family.active)}
                      className="min-h-[36px] px-3 rounded-lg border border-[#D1E5E6] text-xs text-slate-600 cursor-pointer"
                    >
                      {family.active ? 'ደብቅ · Hide' : 'መልስ · Show'}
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
                      ተማሪዎች · Students ({famStudents.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => openNewStudent(family.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#2C5357] text-white text-xs font-semibold cursor-pointer"
                    >
                      + ተማሪ · Add student
                    </button>
                  </div>

                  {famStudents.map((student) => {
                    const grade = getGradeOnDate(studentGrades, student.id, today);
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
                                  ክፍል {grade} · Grade {grade}
                                </span>
                              )}
                              {!student.active && (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                                  ተደብቋል · Hidden
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              ዑደት {student.cycleHours} ሰዓት · ወር ከ{' '}
                              {formatEthiopianDate(student.monthStart)}
                            </p>
                            {student.priceOverride != null && (
                              <p className="text-xs font-semibold text-[#92400E] mt-0.5">
                                ልዩ ዋጋ · Special price: {formatBirr(student.priceOverride)} ብር/ሰዓት
                              </p>
                            )}
                          </div>

                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditStudent(student)}
                              className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs font-semibold text-[#1F3A3D] cursor-pointer"
                            >
                              አርትዕ · Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onToggleStudentActive(student.id, !student.active)
                              }
                              className="min-h-[36px] px-2.5 rounded-lg border border-[#D1E5E6] bg-white text-xs text-slate-600 cursor-pointer"
                            >
                              {student.active ? 'ደብቅ · Hide' : 'መልስ · Show'}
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
