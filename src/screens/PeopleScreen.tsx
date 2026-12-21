import { useState } from 'react';
import {
  ArrowLeft,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Send,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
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

type PeopleView =
  | { type: 'list' }
  | { type: 'single_student_step1' }
  | { type: 'single_student_step2' }
  | { type: 'family_step1' }
  | {
      type: 'family_step2';
      familyId: string;
      addedStudents: Array<{ id: string; name: string; gradeLabel?: string }>;
    }
  | { type: 'edit_family'; family: Family }
  | { type: 'add_student'; familyId: string }
  | { type: 'edit_student'; student: Student };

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
    <div className="flex flex-wrap gap-2">
      {callUrl && (
        <a
          href={callUrl}
          className="min-h-[48px] px-3.5 rounded-[16px] bg-secondary/80 hover:bg-secondary text-secondary-foreground text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          <Phone className="w-4 h-4" />
          <span>{t('people.call')}</span>
        </a>
      )}
      {tgUrl && (
        <a
          href={tgUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[48px] px-3.5 rounded-[16px] bg-secondary/80 hover:bg-secondary text-secondary-foreground text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          <Send className="w-4 h-4" />
          <span>{t('people.telegram')}</span>
        </a>
      )}
      {waUrl && (
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[48px] px-3.5 rounded-[16px] bg-secondary/80 hover:bg-secondary text-secondary-foreground text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
          <span>{t('people.whatsapp')}</span>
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
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [view, setView] = useState<PeopleView>({ type: 'list' });

  const orderedGrades = sortGrades(grades);
  const activeGrades = orderedGrades.filter((g) => g.active);
  const gradeById = new Map(grades.map((g) => [g.id, g]));

  // Parent / Family form state
  const [famName, setFamName] = useState('');
  const [famParentName, setFamParentName] = useState('');
  const [famParentPhone, setFamParentPhone] = useState('');
  const [famTelegram, setFamTelegram] = useState('');

  // Student form state
  const [stuName, setStuName] = useState('');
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

  function resetParentFields() {
    setFamName('');
    setFamParentName('');
    setFamParentPhone('');
    setFamTelegram('');
  }

  function resetStudentFields() {
    setStuName('');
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

  function startSingleStudentFlow() {
    setAddMenuOpen(false);
    resetStudentFields();
    resetParentFields();
    setView({ type: 'single_student_step1' });
  }

  function startFamilyFlow() {
    setAddMenuOpen(false);
    resetParentFields();
    resetStudentFields();
    setView({ type: 'family_step1' });
  }

  function openEditFamily(family: Family) {
    setFamName(family.name);
    setFamParentName(family.parentName ?? '');
    setFamParentPhone(family.parentPhone);
    setFamTelegram(family.parentTelegramUsername ?? '');
    setView({ type: 'edit_family', family });
  }

  function openAddStudentToFamily(familyId: string) {
    resetStudentFields();
    setView({ type: 'add_student', familyId });
  }

  function openEditStudent(student: Student) {
    const currentGradeId = getGradeOnDate(studentGrades, student.id, today);
    setStuName(student.name);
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
    setView({ type: 'edit_student', student });
  }

  function buildStudentRecord(familyId: string, existing?: Student): Student {
    const overrideBirr = stuPriceOverride.trim()
      ? Number(stuPriceOverride)
      : NaN;
    return {
      id: existing ? existing.id : crypto.randomUUID(),
      familyId,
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
      active: existing ? existing.active : true,
    };
  }

  async function handleSaveSingleStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!stuName.trim() || !famParentPhone.trim()) return;
    setSaving(true);
    try {
      const family: Family = {
        id: crypto.randomUUID(),
        name: stuName.trim(),
        parentName: famParentName.trim() || undefined,
        parentPhone: famParentPhone.trim(),
        parentTelegramUsername: famTelegram.trim() || undefined,
        dueRule: 'all',
        active: true,
      };
      await onSaveFamily(family);
      const student = buildStudentRecord(family.id);
      const gradeSelection = stuGradeId
        ? ({ mode: 'new', gradeId: stuGradeId } as const)
        : undefined;
      await onSaveStudent(student, gradeSelection);
      setView({ type: 'list' });
    } finally {
      setSaving(false);
    }
  }

  async function handleFamilyStep1Next(e: React.FormEvent) {
    e.preventDefault();
    if (!famName.trim() || !famParentPhone.trim()) return;
    setSaving(true);
    try {
      const family: Family = {
        id: crypto.randomUUID(),
        name: famName.trim(),
        parentName: famParentName.trim() || undefined,
        parentPhone: famParentPhone.trim(),
        parentTelegramUsername: famTelegram.trim() || undefined,
        dueRule: 'all',
        active: true,
      };
      await onSaveFamily(family);
      resetStudentFields();
      setView({
        type: 'family_step2',
        familyId: family.id,
        addedStudents: [],
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleFamilyStep2Save(addAnother: boolean) {
    if (view.type !== 'family_step2') return;
    if (!stuName.trim()) {
      if (!addAnother && view.addedStudents.length > 0) {
        setView({ type: 'list' });
      }
      return;
    }
    setSaving(true);
    try {
      const student = buildStudentRecord(view.familyId);
      const gradeSelection = stuGradeId
        ? ({ mode: 'new', gradeId: stuGradeId } as const)
        : undefined;
      await onSaveStudent(student, gradeSelection);
      const grade = stuGradeId ? gradeById.get(stuGradeId) : undefined;
      const nextAdded = [
        ...view.addedStudents,
        {
          id: student.id,
          name: student.name,
          gradeLabel: grade ? getLocalizedName(grade, lang) : undefined,
        },
      ];
      if (addAnother) {
        resetStudentFields();
        setView({
          type: 'family_step2',
          familyId: view.familyId,
          addedStudents: nextAdded,
        });
      } else {
        setView({ type: 'list' });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitEditFamily(e: React.FormEvent) {
    e.preventDefault();
    if (view.type !== 'edit_family' || !famParentPhone.trim()) return;
    const allFamStudents = students.filter((s) => s.familyId === view.family.id);
    const isSingleStudentFamily = allFamStudents.length <= 1;
    const nextName = isSingleStudentFamily
      ? view.family.name
      : famName.trim() || view.family.name;

    setSaving(true);
    try {
      const updated: Family = {
        id: view.family.id,
        name: nextName,
        parentName: famParentName.trim() || undefined,
        parentPhone: famParentPhone.trim(),
        parentTelegramUsername: famTelegram.trim() || undefined,
        dueRule: 'all',
        active: view.family.active,
      };
      await onSaveFamily(updated);
      setView({ type: 'list' });
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitStandaloneStudent(e: React.FormEvent) {
    e.preventDefault();
    if (
      (view.type !== 'add_student' && view.type !== 'edit_student') ||
      !stuName.trim()
    ) {
      return;
    }
    setSaving(true);
    try {
      const familyId =
        view.type === 'edit_student' ? view.student.familyId : view.familyId;
      const student = buildStudentRecord(
        familyId,
        view.type === 'edit_student' ? view.student : undefined,
      );
      const gradeSelection =
        view.type === 'add_student' && stuGradeId
          ? ({ mode: 'new', gradeId: stuGradeId } as const)
          : view.type === 'edit_student' &&
              stuGradeId &&
              stuGradeId !== stuInitialGradeId
            ? ({ mode: 'change', gradeId: stuGradeId } as const)
            : undefined;

      await onSaveStudent(student, gradeSelection);
      setView({ type: 'list' });
    } finally {
      setSaving(false);
    }
  }

  const selectableGrades = orderedGrades.filter(
    (g) => g.active || g.id === stuGradeId,
  );

  function renderStudentFieldsCard() {
    return (
      <Card className="p-5 space-y-5">
        <div className="space-y-1.5">
          <label className="block text-[15px] font-semibold text-foreground">
            {t('people.studentName')}
          </label>
          <Input
            type="text"
            required
            value={stuName}
            onChange={(e) => setStuName(e.target.value)}
            placeholder="Student A"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-[15px] font-semibold text-foreground">
            {t('people.grade')}
          </label>
          <select
            value={stuGradeId}
            onChange={(e) => setStuGradeId(e.target.value)}
            className="w-full min-h-[48px] rounded-[18px] border border-input bg-white/80 dark:bg-card px-3.5 text-[16px] text-foreground"
          >
            {selectableGrades.map((g) => (
              <option key={g.id} value={g.id}>
                {getLocalizedName(g, lang)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[15px] font-semibold text-foreground">
            {t('people.monthStart')}
          </label>
          <EthiopianDatePicker
            value={stuMonthStart}
            onChange={setStuMonthStart}
          />
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="space-y-1.5">
            <label className="block text-[13px] font-semibold text-foreground">
              {t('people.cycleHours')}
            </label>
            <Input
              type="number"
              min="1"
              step="0.5"
              value={stuCycleHours}
              onChange={(e) => setStuCycleHours(e.target.value)}
              className="px-3"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-[13px] font-semibold text-foreground">
              {t('people.monthDays')}
            </label>
            <Input
              type="number"
              min="1"
              value={stuMonthDays}
              onChange={(e) => setStuMonthDays(e.target.value)}
              className="px-3"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-[13px] font-semibold text-foreground">
              {t('people.expectedHours')}
            </label>
            <Input
              type="number"
              min="1"
              step="0.5"
              value={stuExpectedHours}
              onChange={(e) => setStuExpectedHours(e.target.value)}
              className="px-3"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[15px] font-semibold text-foreground">
            {t('people.priceOverride')}
          </label>
          <Input
            type="number"
            min="0"
            step="any"
            value={stuPriceOverride}
            onChange={(e) => setStuPriceOverride(e.target.value)}
            placeholder={t('people.priceOverridePlaceholder')}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-[15px] font-semibold text-foreground">
            {t('people.studentPhone')}
          </label>
          <Input
            type="tel"
            value={stuPhone}
            onChange={(e) => setStuPhone(e.target.value)}
            placeholder="0900000000"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-[15px] font-semibold text-foreground">
            {t('people.studentTelegram')}
          </label>
          <Input
            type="text"
            value={stuTelegram}
            onChange={(e) => setStuTelegram(e.target.value)}
            placeholder="@username"
          />
        </div>
      </Card>
    );
  }

  // Single-student flow, Step 1: Student details (never shows the word "family")
  if (view.type === 'single_student_step1') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!stuName.trim()) return;
          setView({ type: 'single_student_step2' });
        }}
        className="space-y-5 pb-12"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-foreground">
              {t('people.addStudentOption')}
            </h2>
            <p className="text-[13px] text-muted-foreground mt-0.5">
              {t('people.singleStudentStep1')}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setView({ type: 'list' })}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

        {renderStudentFieldsCard()}

        <Button
          type="submit"
          size="lg"
          className="w-full min-h-[56px] text-[17px]"
        >
          {t('common.next')}
        </Button>
      </form>
    );
  }

  // Single-student flow, Step 2: Parent or guardian details (never shows the word "family")
  if (view.type === 'single_student_step2') {
    return (
      <form onSubmit={handleSaveSingleStudent} className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-foreground">
              {t('people.addStudentOption')}
            </h2>
            <p className="text-[13px] text-muted-foreground mt-0.5">
              {t('people.singleStudentStep2')}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setView({ type: 'single_student_step1' })}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

        <Card className="p-5 space-y-5">
          <div className="space-y-1.5">
            <label className="block text-[15px] font-semibold text-foreground">
              {t('people.parentName')}
            </label>
            <Input
              type="text"
              value={famParentName}
              onChange={(e) => setFamParentName(e.target.value)}
              placeholder="Parent A"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[15px] font-semibold text-foreground">
              {t('people.parentPhone')}
            </label>
            <Input
              type="tel"
              required
              value={famParentPhone}
              onChange={(e) => setFamParentPhone(e.target.value)}
              placeholder="0900000000"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[15px] font-semibold text-foreground">
              {t('people.telegramOptional')}
            </label>
            <Input
              type="text"
              value={famTelegram}
              onChange={(e) => setFamTelegram(e.target.value)}
              placeholder="@username"
            />
          </div>
        </Card>

        <Button
          type="submit"
          size="lg"
          disabled={saving}
          className="w-full min-h-[56px] text-[17px]"
        >
          {saving ? t('common.saving') : t('common.save')}
        </Button>
      </form>
    );
  }

  // Family flow, Step 1: Parent / family details
  if (view.type === 'family_step1') {
    return (
      <form onSubmit={handleFamilyStep1Next} className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-foreground">
              {t('people.addFamilyOption')}
            </h2>
            <p className="text-[13px] text-muted-foreground mt-0.5">
              {t('people.familyStep1')}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setView({ type: 'list' })}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

        <Card className="p-5 space-y-5">
          <div className="space-y-1.5">
            <label className="block text-[15px] font-semibold text-foreground">
              {t('people.familyName')}
            </label>
            <Input
              type="text"
              required
              value={famName}
              onChange={(e) => setFamName(e.target.value)}
              placeholder="Demo Family"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[15px] font-semibold text-foreground">
              {t('people.parentName')}
            </label>
            <Input
              type="text"
              value={famParentName}
              onChange={(e) => setFamParentName(e.target.value)}
              placeholder="Parent A"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[15px] font-semibold text-foreground">
              {t('people.parentPhone')}
            </label>
            <Input
              type="tel"
              required
              value={famParentPhone}
              onChange={(e) => setFamParentPhone(e.target.value)}
              placeholder="0900000000"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[15px] font-semibold text-foreground">
              {t('people.telegramOptional')}
            </label>
            <Input
              type="text"
              value={famTelegram}
              onChange={(e) => setFamTelegram(e.target.value)}
              placeholder="@username"
            />
          </div>
        </Card>

        <Button
          type="submit"
          size="lg"
          disabled={saving}
          className="w-full min-h-[56px] text-[17px]"
        >
          {saving ? t('common.saving') : t('common.next')}
        </Button>
      </form>
    );
  }

  // Family flow, Step 2: Add students one after another
  if (view.type === 'family_step2') {
    const hasStudentInput = stuName.trim().length > 0;
    const hasAddedAny = view.addedStudents.length > 0;

    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleFamilyStep2Save(true);
        }}
        className="space-y-5 pb-12"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-foreground">
              {t('people.addFamilyOption')}
            </h2>
            <p className="text-[13px] text-muted-foreground mt-0.5">
              {t('people.familyStep2')}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setView({ type: 'list' })}
          >
            <span>{t('common.done')}</span>
          </Button>
        </div>

        {hasAddedAny && (
          <Card className="p-4 space-y-2">
            <div className="text-[13px] font-semibold text-muted-foreground">
              {t('people.addedStudents', { count: view.addedStudents.length })}
            </div>
            <div className="flex flex-wrap gap-2">
              {view.addedStudents.map((item) => (
                <Badge key={item.id} variant="paid" className="px-3 py-1 text-[12px]">
                  {item.name}
                  {item.gradeLabel ? ` · ${item.gradeLabel}` : ''}
                </Badge>
              ))}
            </div>
          </Card>
        )}

        {renderStudentFieldsCard()}

        <div className="space-y-2.5">
          <Button
            type="submit"
            size="lg"
            disabled={saving || !hasStudentInput}
            className="w-full min-h-[56px] text-[16px]"
          >
            {saving ? t('common.saving') : t('people.saveAndAddAnother')}
          </Button>
          {(hasStudentInput || hasAddedAny) && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={saving}
              onClick={() => void handleFamilyStep2Save(false)}
              className="w-full min-h-[52px] text-[16px]"
            >
              {hasStudentInput ? t('people.saveAndFinish') : t('common.done')}
            </Button>
          )}
        </div>
      </form>
    );
  }

  // Edit parent / family page (includes "Add another student")
  if (view.type === 'edit_family') {
    const allFamStudents = students.filter((s) => s.familyId === view.family.id);
    const isSingleStudentFamily = allFamStudents.length <= 1;

    return (
      <form onSubmit={handleSubmitEditFamily} className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground">
            {isSingleStudentFamily
              ? t('people.editParent')
              : t('people.editFamily')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setView({ type: 'list' })}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

        <Card className="p-5 space-y-5">
          {!isSingleStudentFamily && (
            <div className="space-y-1.5">
              <label className="block text-[15px] font-semibold text-foreground">
                {t('people.familyName')}
              </label>
              <Input
                type="text"
                required
                value={famName}
                onChange={(e) => setFamName(e.target.value)}
                placeholder="Demo Family"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-[15px] font-semibold text-foreground">
              {t('people.parentName')}
            </label>
            <Input
              type="text"
              value={famParentName}
              onChange={(e) => setFamParentName(e.target.value)}
              placeholder="Parent A"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[15px] font-semibold text-foreground">
              {t('people.parentPhone')}
            </label>
            <Input
              type="tel"
              required
              value={famParentPhone}
              onChange={(e) => setFamParentPhone(e.target.value)}
              placeholder="0900000000"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[15px] font-semibold text-foreground">
              {t('people.telegramOptional')}
            </label>
            <Input
              type="text"
              value={famTelegram}
              onChange={(e) => setFamTelegram(e.target.value)}
              placeholder="@username"
            />
          </div>
        </Card>

        <Button
          type="submit"
          size="lg"
          disabled={saving}
          className="w-full min-h-[56px] text-[17px]"
        >
          {saving ? t('common.saving') : t('common.save')}
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={() => openAddStudentToFamily(view.family.id)}
          className="w-full min-h-[52px] text-[16px]"
        >
          <UserPlus className="w-4 h-4" />
          <span>{t('people.addAnotherStudent')}</span>
        </Button>
      </form>
    );
  }

  // Standalone Add / Edit Student form
  if (view.type === 'add_student' || view.type === 'edit_student') {
    return (
      <form onSubmit={handleSubmitStandaloneStudent} className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground">
            {view.type === 'add_student'
              ? t('people.newStudentTitle')
              : t('people.editStudentTitle')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setView({ type: 'list' })}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

        {renderStudentFieldsCard()}

        <Button
          type="submit"
          size="lg"
          disabled={saving}
          className="w-full min-h-[56px] text-[17px]"
        >
          {saving ? t('common.saving') : t('common.save')}
        </Button>
        <p className="text-xs text-muted-foreground text-center leading-relaxed px-2">
          {t('settings.priceChangeNote')}
        </p>
      </form>
    );
  }

  const activeFamilyIds = new Set(
    families.filter((f) => f.active).map((f) => f.id),
  );
  const hiddenCount =
    families.filter((f) => !f.active).length +
    students.filter((s) => !s.active && activeFamilyIds.has(s.familyId)).length;

  const visibleFamilies = families.filter((f) => showHidden || f.active);

  return (
    <div className="space-y-5 pb-12">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[20px] font-bold text-foreground">
          {t('people.title')}
        </h2>
        <Button
          type="button"
          size="sm"
          onClick={() => setAddMenuOpen(true)}
        >
          {t('people.add')}
        </Button>
      </div>

      {/* Small Hidden (n) toggle chip */}
      <div>
        <button
          type="button"
          aria-pressed={showHidden}
          onClick={() => setShowHidden((prev) => !prev)}
          className={`inline-flex items-center rounded-full px-3.5 py-1.5 min-h-[36px] text-[13px] font-semibold transition-colors cursor-pointer ${
            showHidden
              ? 'bg-primary text-primary-foreground shadow-xs'
              : 'bg-white/65 dark:bg-white/[0.07] text-muted-foreground hover:bg-white/85 dark:hover:bg-white/[0.12] border border-border'
          }`}
        >
          {t('common.hiddenCount', { count: hiddenCount })}
        </button>
      </div>

      {/* + Add menu Sheet */}
      <Sheet open={addMenuOpen} onOpenChange={setAddMenuOpen}>
        <SheetContent aria-label={t('people.addMenuTitle')}>
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <SheetTitle>{t('people.addMenuTitle')}</SheetTitle>
                <SheetDescription className="sr-only">
                  {t('people.addMenuTitle')}
                </SheetDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setAddMenuOpen(false)}
                aria-label={t('common.close')}
                className="rounded-full -mr-1 -mt-1"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={startSingleStudentFlow}
                className="w-full min-h-[68px] rounded-[20px] bg-secondary/75 hover:bg-secondary p-4 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-primary/12 text-primary flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[16px] font-bold text-foreground leading-tight">
                    {t('people.addStudentOption')}
                  </div>
                  <div className="text-[13px] text-muted-foreground mt-0.5 leading-snug">
                    {t('people.addStudentOptionHint')}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={startFamilyFlow}
                className="w-full min-h-[68px] rounded-[20px] bg-secondary/75 hover:bg-secondary p-4 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-primary/12 text-primary flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[16px] font-bold text-foreground leading-tight">
                    {t('people.addFamilyOption')}
                  </div>
                  <div className="text-[13px] text-muted-foreground mt-0.5 leading-snug">
                    {t('people.addFamilyOptionHint')}
                  </div>
                </div>
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {visibleFamilies.length === 0 ? (
        <Card className="p-7 text-center space-y-2">
          <p className="text-[17px] font-semibold text-foreground">
            {t('people.emptyTitle')}
          </p>
          <p className="text-[14px] text-muted-foreground">
            {t('people.emptyBody')}
          </p>
        </Card>
      ) : (
        <div className="space-y-5">
          {visibleFamilies.map((family) => {
            const famStudents = students.filter(
              (s) => s.familyId === family.id && (showHidden || s.active),
            );
            const isSingleStudent = famStudents.length === 1;

            if (isSingleStudent) {
              const student = famStudents[0];
              const gradeId = getGradeOnDate(studentGrades, student.id, today);
              const grade = gradeId ? gradeById.get(gradeId) : undefined;

              return (
                <Card
                  key={family.id}
                  className={`p-5 space-y-4 ${
                    !family.active || !student.active ? 'opacity-65' : ''
                  }`}
                >
                  {/* Student name first */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-[18px] font-bold text-foreground">
                          {student.name}
                        </h3>
                        {grade != null && (
                          <Badge variant="default">
                            {getLocalizedName(grade, lang)}
                          </Badge>
                        )}
                        {(!family.active || !student.active) && (
                          <Badge variant="muted">{t('common.hidden')}</Badge>
                        )}
                      </div>
                      <p className="text-[13px] text-muted-foreground mt-1">
                        {t('people.studentCycleSummary', {
                          hours: student.cycleHours,
                          date: formatEthiopianDate(student.monthStart, lang),
                        })}
                      </p>
                      {student.priceOverride != null && (
                        <p className="text-[13px] font-semibold text-money-fg mt-1">
                          {t('people.specialPrice', {
                            price: formatBirr(student.priceOverride),
                          })}
                        </p>
                      )}
                    </div>

                    <div className="flex gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditStudent(student)}
                        className="px-3"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{t('common.edit')}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          onToggleFamilyActive(family.id, !family.active)
                        }
                        className="px-2.5 text-muted-foreground"
                      >
                        {family.active ? t('common.hide') : t('common.show')}
                      </Button>
                    </div>
                  </div>

                  {student.phone && (
                    <ContactButtons
                      phone={student.phone}
                      telegramUsername={student.telegramUsername}
                    />
                  )}

                  <Separator />

                  {/* Parent or guardian section */}
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-muted-foreground">
                          {t('people.parentLabel')}
                        </div>
                        {family.parentName && (
                          <p className="text-[15px] font-semibold text-foreground mt-0.5">
                            {family.parentName}
                          </p>
                        )}
                        <p className="text-[13px] text-muted-foreground mt-0.5">
                          {family.parentPhone}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditFamily(family)}
                        className="px-3 shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{t('common.edit')}</span>
                      </Button>
                    </div>

                    <ContactButtons
                      phone={family.parentPhone}
                      telegramUsername={family.parentTelegramUsername}
                    />

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openAddStudentToFamily(family.id)}
                      className="w-full"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{t('people.addAnotherStudent')}</span>
                    </Button>
                  </div>
                </Card>
              );
            }

            const parentHeading = family.parentName?.trim()
              ? family.parentName.trim()
              : family.name;
            const showFamilySubtitle =
              Boolean(family.parentName?.trim()) &&
              family.name.trim() !== family.parentName?.trim();

            return (
              <Card
                key={family.id}
                className={`p-5 space-y-4 ${!family.active ? 'opacity-65' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[18px] font-bold text-foreground">
                        {parentHeading}
                      </h3>
                      {!family.active && (
                        <Badge variant="muted">{t('common.hidden')}</Badge>
                      )}
                    </div>
                    {showFamilySubtitle && (
                      <p className="text-[13px] text-muted-foreground mt-0.5">
                        {family.name}
                      </p>
                    )}
                    <p className="text-[13px] text-muted-foreground mt-0.5">
                      {family.parentPhone}
                    </p>
                  </div>

                  <div className="flex gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditFamily(family)}
                      className="px-3"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{t('common.edit')}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        onToggleFamilyActive(family.id, !family.active)
                      }
                      className="px-3 text-muted-foreground"
                    >
                      {family.active ? t('common.hide') : t('common.show')}
                    </Button>
                  </div>
                </div>

                <ContactButtons
                  phone={family.parentPhone}
                  telegramUsername={family.parentTelegramUsername}
                />

                <Separator />

                {/* Students grouped under this parent */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-muted-foreground">
                      {t('people.studentsCount', { count: famStudents.length })}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openAddStudentToFamily(family.id)}
                    >
                      <Plus className="w-4 h-4" />
                      <span>{t('people.addAnotherStudent')}</span>
                    </Button>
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
                        className={`rounded-[20px] p-4 bg-secondary/55 space-y-3 ${
                          !student.active ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[16px] font-bold text-foreground">
                                {student.name}
                              </span>
                              {grade != null && (
                                <Badge variant="default">
                                  {getLocalizedName(grade, lang)}
                                </Badge>
                              )}
                              {!student.active && (
                                <Badge variant="muted">
                                  {t('common.hidden')}
                                </Badge>
                              )}
                            </div>
                            <p className="text-[13px] text-muted-foreground mt-1">
                              {t('people.studentCycleSummary', {
                                hours: student.cycleHours,
                                date: formatEthiopianDate(
                                  student.monthStart,
                                  lang,
                                ),
                              })}
                            </p>
                            {student.priceOverride != null && (
                              <p className="text-[13px] font-semibold text-money-fg mt-1">
                                {t('people.specialPrice', {
                                  price: formatBirr(student.priceOverride),
                                })}
                              </p>
                            )}
                          </div>

                          <div className="flex gap-1.5 shrink-0">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openEditStudent(student)}
                              className="px-3"
                            >
                              {t('common.edit')}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                onToggleStudentActive(
                                  student.id,
                                  !student.active,
                                )
                              }
                              className="px-2.5 text-muted-foreground"
                            >
                              {student.active
                                ? t('common.hide')
                                : t('common.show')}
                            </Button>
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
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
