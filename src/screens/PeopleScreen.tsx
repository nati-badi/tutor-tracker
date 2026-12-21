import { useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Send,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ListRow } from '@/components/ui/list-row';
import { MoreExpander } from '@/components/ui/more-expander';
import { Separator } from '@/components/ui/separator';
import { Stepper } from '@/components/ui/stepper';
import { useBackHandler, useDepthBackHandler } from '@/lib/useBackHandler';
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
import {
  DEFAULT_HOURS_PER_WEEK,
  getExpectedHoursForMonth,
  normalizeHoursPerWeek,
} from '../logic/teachingMonth';

export interface PeopleScreenProps {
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

interface AddedStudentSummary {
  id: string;
  name: string;
  gradeLabel?: string;
}

type PeopleView =
  | { type: 'list' }
  | { type: 'parent_detail'; familyId: string }
  | {
      type: 'wizard';
      mode: 'student' | 'family';
      step: 1 | 2 | 3;
      createdFamilyId?: string;
      addedStudents: AddedStudentSummary[];
    }
  | { type: 'edit_family'; family: Family; returnFamilyId?: string }
  | { type: 'add_student'; familyId: string; returnFamilyId?: string }
  | { type: 'edit_student'; student: Student; returnFamilyId?: string };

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
          className="min-h-[44px] px-3 rounded-[16px] bg-secondary/80 hover:bg-secondary text-secondary-foreground text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors motion-reduce:transition-none"
        >
          <Phone className="w-4 h-4" />
          <span>{t('people.call')}</span>
        </a>
      )}
      {waUrl && (
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] px-3 rounded-[16px] bg-secondary/80 hover:bg-secondary text-secondary-foreground text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors motion-reduce:transition-none"
        >
          <MessageCircle className="w-4 h-4" />
          <span>{t('people.whatsapp')}</span>
        </a>
      )}
      {tgUrl && (
        <a
          href={tgUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] px-3 rounded-[16px] bg-secondary/80 hover:bg-secondary text-secondary-foreground text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors motion-reduce:transition-none"
        >
          <Send className="w-4 h-4" />
          <span>{t('people.telegram')}</span>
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
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(
    null,
  );

  // Android Back support for People sub-views (Stepper handles its own steps)
  const subViewDepth =
    view.type === 'parent_detail'
      ? 1
      : view.type === 'edit_family' ||
          view.type === 'add_student' ||
          view.type === 'edit_student'
        ? view.returnFamilyId
          ? 2
          : 1
        : 0;

  useDepthBackHandler(subViewDepth, () => {
    if (
      (view.type === 'edit_family' ||
        view.type === 'add_student' ||
        view.type === 'edit_student') &&
      view.returnFamilyId
    ) {
      setView({ type: 'parent_detail', familyId: view.returnFamilyId });
    } else {
      setExpandedStudentId(null);
      setView({ type: 'list' });
    }
  });

  // Android Back closes an expanded student card before leaving the parent view
  useBackHandler(
    view.type === 'parent_detail' && expandedStudentId !== null,
    () => {
      setExpandedStudentId(null);
    },
  );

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
  const [stuInitialGradeId, setStuInitialGradeId] = useState<string | null>(
    null,
  );
  const [stuPhone, setStuPhone] = useState('');
  const [stuTelegram, setStuTelegram] = useState('');
  const [stuMonthStart, setStuMonthStart] = useState(today);
  const [stuHoursPerWeek, setStuHoursPerWeek] = useState(
    String(settings.defaultHoursPerWeek ?? DEFAULT_HOURS_PER_WEEK),
  );
  const [stuPriceOverride, setStuPriceOverride] = useState('');

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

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
    setStuHoursPerWeek(
      String(settings.defaultHoursPerWeek ?? DEFAULT_HOURS_PER_WEEK),
    );
    setStuPriceOverride('');
  }

  function openParentDetail(familyId: string) {
    setExpandedStudentId(null);
    setView({ type: 'parent_detail', familyId });
  }

  function startWizard(mode: 'student' | 'family') {
    setAddMenuOpen(false);
    resetStudentFields();
    resetParentFields();
    setView({ type: 'wizard', mode, step: 1, addedStudents: [] });
  }

  function openEditFamily(family: Family, returnFamilyId?: string) {
    setFamName(family.name);
    setFamParentName(family.parentName ?? '');
    setFamParentPhone(family.parentPhone);
    setFamTelegram(family.parentTelegramUsername ?? '');
    setView({ type: 'edit_family', family, returnFamilyId });
  }

  function openAddStudentToFamily(familyId: string, returnFamilyId?: string) {
    resetStudentFields();
    setView({ type: 'add_student', familyId, returnFamilyId });
  }

  function openEditStudent(student: Student, returnFamilyId?: string) {
    const currentGradeId = getGradeOnDate(studentGrades, student.id, today);
    setStuName(student.name);
    setStuGradeId(
      currentGradeId ?? activeGrades[0]?.id ?? orderedGrades[0]?.id ?? '',
    );
    setStuInitialGradeId(currentGradeId);
    setStuPhone(student.phone ?? '');
    setStuTelegram(student.telegramUsername ?? '');
    setStuMonthStart(student.monthStart);
    setStuHoursPerWeek(String(student.hoursPerWeek));
    setStuPriceOverride(
      student.priceOverride != null
        ? String(santimToBirr(student.priceOverride))
        : '',
    );
    setView({ type: 'edit_student', student, returnFamilyId });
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
      hoursPerWeek: normalizeHoursPerWeek(
        Number(stuHoursPerWeek),
        settings.defaultHoursPerWeek ?? DEFAULT_HOURS_PER_WEEK,
      ),
      priceOverride:
        Number.isFinite(overrideBirr) && overrideBirr > 0
          ? birrToSantim(overrideBirr)
          : undefined,
      active: existing ? existing.active : true,
    };
  }

  async function handleWizardStep1Next() {
    if (savingRef.current || view.type !== 'wizard' || !stuName.trim()) return;

    // If family already created (user tapped "Add another student" from Step 3), save directly to it
    if (view.createdFamilyId) {
      savingRef.current = true;
      setSaving(true);
      try {
        const student = buildStudentRecord(view.createdFamilyId);
        const gradeSelection = stuGradeId
          ? ({ mode: 'new', gradeId: stuGradeId } as const)
          : undefined;
        await onSaveStudent(student, gradeSelection);
        const grade = stuGradeId ? gradeById.get(stuGradeId) : undefined;
        setView({
          ...view,
          step: 3,
          addedStudents: [
            ...view.addedStudents,
            {
              id: student.id,
              name: student.name,
              gradeLabel: grade ? getLocalizedName(grade, lang) : undefined,
            },
          ],
        });
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
      return;
    }

    setView({ ...view, step: 2 });
  }

  async function handleWizardStep2Next() {
    if (
      savingRef.current ||
      view.type !== 'wizard' ||
      !stuName.trim() ||
      !famParentPhone.trim()
    ) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const resolvedFamilyName =
        famName.trim() ||
        (view.mode === 'family' ? famParentName.trim() : '') ||
        stuName.trim();

      const family: Family = {
        id: crypto.randomUUID(),
        name: resolvedFamilyName,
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

      const grade = stuGradeId ? gradeById.get(stuGradeId) : undefined;
      setView({
        ...view,
        step: 3,
        createdFamilyId: family.id,
        addedStudents: [
          ...view.addedStudents,
          {
            id: student.id,
            name: student.name,
            gradeLabel: grade ? getLocalizedName(grade, lang) : undefined,
          },
        ],
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function handleSubmitEditFamily(e: React.FormEvent) {
    e.preventDefault();
    if (savingRef.current || view.type !== 'edit_family' || !famParentPhone.trim())
      return;
    const allFamStudents = students.filter((s) => s.familyId === view.family.id);
    const isSingleStudentFamily = allFamStudents.length <= 1;
    const nextName = isSingleStudentFamily
      ? view.family.name
      : famName.trim() || view.family.name;

    savingRef.current = true;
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
      if (view.returnFamilyId) {
        setView({ type: 'parent_detail', familyId: view.returnFamilyId });
      } else {
        setView({ type: 'list' });
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function handleSubmitStandaloneStudent(e: React.FormEvent) {
    e.preventDefault();
    if (
      savingRef.current ||
      (view.type !== 'add_student' && view.type !== 'edit_student') ||
      !stuName.trim()
    ) {
      return;
    }
    savingRef.current = true;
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
      if (view.returnFamilyId) {
        setView({ type: 'parent_detail', familyId: view.returnFamilyId });
      } else {
        setView({ type: 'list' });
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const selectableGrades = orderedGrades.filter(
    (g) => g.active || g.id === stuGradeId,
  );

  function renderStudentFieldsCard() {
    return (
      <div className="space-y-4">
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
              {t('people.hoursPerWeek')}
            </label>
            <Input
              type="number"
              inputMode="decimal"
              min="0.5"
              step="0.5"
              value={stuHoursPerWeek}
              onChange={(e) => setStuHoursPerWeek(e.target.value)}
              className="px-3.5"
            />
            {(() => {
              const parsed = Number(stuHoursPerWeek);
              const effectivePerWeek =
                Number.isFinite(parsed) && parsed > 0
                  ? parsed
                  : (settings.defaultHoursPerWeek ?? DEFAULT_HOURS_PER_WEEK);
              const monthlyHours =
                Math.round(getExpectedHoursForMonth(effectivePerWeek) * 10) /
                10;
              return (
                <p className="text-[13px] text-muted-foreground">
                  {t('people.hoursPerWeekLive', { hours: monthlyHours })}
                </p>
              );
            })()}
          </div>
        </Card>

        <MoreExpander data-testid="student-more-fields">
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="block text-[14px] font-semibold text-foreground">
                {t('people.monthStart')}
              </label>
              <EthiopianDatePicker
                value={stuMonthStart}
                onChange={setStuMonthStart}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[14px] font-semibold text-foreground">
                {t('people.priceOverride')}
              </label>
              <Input
                type="number"
                inputMode="numeric"
                min="0"
                step="any"
                value={stuPriceOverride}
                onChange={(e) => setStuPriceOverride(e.target.value)}
                placeholder={t('people.priceOverridePlaceholder')}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[14px] font-semibold text-foreground">
                {t('people.studentPhone')}
              </label>
              <Input
                type="tel"
                inputMode="numeric"
                value={stuPhone}
                onChange={(e) => setStuPhone(e.target.value)}
                placeholder="0900000000"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[14px] font-semibold text-foreground">
                {t('people.studentTelegram')}
              </label>
              <Input
                type="text"
                value={stuTelegram}
                onChange={(e) => setStuTelegram(e.target.value)}
                placeholder="@username"
              />
            </div>
          </div>
        </MoreExpander>
      </div>
    );
  }

  // Unified Stepper flow for Add a student & Add a family
  if (view.type === 'wizard') {
    const wizardTitle =
      view.mode === 'student'
        ? t('people.addStudentOption')
        : t('people.addFamilyOption');

    // Step 1: Student (name, grade, hours per week; optional fields under More)
    if (view.step === 1) {
      return (
        <Stepper
          data-testid="people-wizard-step1"
          title={wizardTitle}
          stepIndex={0}
          totalSteps={3}
          stepLabel={t('people.stepStudent')}
          onBack={() =>
            view.createdFamilyId
              ? setView({ ...view, step: 3 })
              : setView({ type: 'list' })
          }
          onNext={handleWizardStep1Next}
          nextLabel={
            view.createdFamilyId ? t('common.save') : t('common.next')
          }
          nextDisabled={!stuName.trim()}
          nextLoading={saving}
        >
          {renderStudentFieldsCard()}
        </Stepper>
      );
    }

    // Step 2: Parent or guardian (name, phone; optional fields under More)
    if (view.step === 2) {
      return (
        <Stepper
          data-testid="people-wizard-step2"
          title={wizardTitle}
          stepIndex={1}
          totalSteps={3}
          stepLabel={t('people.stepParent')}
          onBack={() => setView({ ...view, step: 1 })}
          onNext={handleWizardStep2Next}
          nextLabel={t('common.next')}
          nextDisabled={!famParentPhone.trim()}
          nextLoading={saving}
        >
          <div className="space-y-4">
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
                  inputMode="numeric"
                  required
                  value={famParentPhone}
                  onChange={(e) => setFamParentPhone(e.target.value)}
                  placeholder="0900000000"
                />
              </div>
            </Card>

            <MoreExpander data-testid="parent-more-fields">
              <div className="space-y-4 pt-2">
                {view.mode === 'family' && (
                  <div className="space-y-1.5">
                    <label className="block text-[14px] font-semibold text-foreground">
                      {t('people.familyName')}
                    </label>
                    <Input
                      type="text"
                      value={famName}
                      onChange={(e) => setFamName(e.target.value)}
                      placeholder="Demo Family"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-[14px] font-semibold text-foreground">
                    {t('people.telegramOptional')}
                  </label>
                  <Input
                    type="text"
                    value={famTelegram}
                    onChange={(e) => setFamTelegram(e.target.value)}
                    placeholder="@username"
                  />
                </div>
              </div>
            </MoreExpander>
          </div>
        </Stepper>
      );
    }

    // Step 3: Final step offering "Add another student" and "Done"
    return (
      <Stepper
        data-testid="people-wizard-step3"
        title={wizardTitle}
        stepIndex={2}
        totalSteps={3}
        stepLabel={t('people.stepDone')}
        onBack={() => setView({ type: 'list' })}
        hideBack
        hideNext
        footerExtra={
          <div className="space-y-2.5">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              data-testid="wizard-add-another-student"
              onClick={() => {
                resetStudentFields();
                setView({ ...view, step: 1 });
              }}
              className="w-full min-h-[54px] text-[16px]"
            >
              <UserPlus className="w-4 h-4" />
              <span>{t('people.addAnotherStudent')}</span>
            </Button>
            <Button
              type="button"
              size="lg"
              data-testid="wizard-done"
              onClick={() => setView({ type: 'list' })}
              className="w-full min-h-[54px] text-[16px]"
            >
              {t('common.done')}
            </Button>
          </div>
        }
      >
        <Card className="p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-paid-fg">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <p className="text-[15px] font-semibold text-foreground">
              {t('people.studentAddedMessage')}
            </p>
          </div>
          {view.addedStudents.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {view.addedStudents.map((item) => (
                <Badge
                  key={item.id}
                  variant="paid"
                  className="px-3 py-1 text-[13px]"
                >
                  {item.name}
                  {item.gradeLabel ? ` · ${item.gradeLabel}` : ''}
                </Badge>
              ))}
            </div>
          )}
        </Card>
      </Stepper>
    );
  }

  // Edit parent / family page
  if (view.type === 'edit_family') {
    const allFamStudents = students.filter(
      (s) => s.familyId === view.family.id,
    );
    const isSingleStudentFamily = allFamStudents.length <= 1;

    return (
      <form onSubmit={handleSubmitEditFamily} className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground truncate">
            {isSingleStudentFamily
              ? t('people.editParent')
              : t('people.editFamily')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              view.returnFamilyId
                ? setView({
                    type: 'parent_detail',
                    familyId: view.returnFamilyId,
                  })
                : setView({ type: 'list' })
            }
            className="shrink-0"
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
              inputMode="numeric"
              required
              value={famParentPhone}
              onChange={(e) => setFamParentPhone(e.target.value)}
              placeholder="0900000000"
            />
          </div>
        </Card>

        <MoreExpander>
          <div className="space-y-1.5 pt-2">
            <label className="block text-[14px] font-semibold text-foreground">
              {t('people.telegramOptional')}
            </label>
            <Input
              type="text"
              value={famTelegram}
              onChange={(e) => setFamTelegram(e.target.value)}
              placeholder="@username"
            />
          </div>
        </MoreExpander>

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
          onClick={() =>
            openAddStudentToFamily(view.family.id, view.returnFamilyId)
          }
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
      <form
        onSubmit={handleSubmitStandaloneStudent}
        className="space-y-5 pb-12"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground truncate">
            {view.type === 'add_student'
              ? t('people.newStudentTitle')
              : t('people.editStudentTitle')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              view.returnFamilyId
                ? setView({
                    type: 'parent_detail',
                    familyId: view.returnFamilyId,
                  })
                : setView({ type: 'list' })
            }
            className="shrink-0"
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
  const effectiveShowHidden = showHidden && hiddenCount > 0;

  // Parent detail page: parent contact card + collapsed student cards (accordion, one open at a time)
  if (view.type === 'parent_detail') {
    const family = families.find((f) => f.id === view.familyId);
    if (!family) {
      return (
        <div className="space-y-4 pb-12">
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
      );
    }

    const famStudents = students.filter(
      (s) => s.familyId === family.id && (effectiveShowHidden || s.active),
    );
    const parentDisplayName = family.parentName?.trim() || family.name;

    return (
      <div className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground truncate">
            {parentDisplayName}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setView({ type: 'list' })}
            className="shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

        {/* Parent or guardian contact card */}
        <Card className={`p-4 space-y-3.5 ${!family.active ? 'opacity-70' : ''}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[12px] font-semibold text-muted-foreground">
                {t('people.parentLabel')}
              </div>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <span className="text-[16px] font-bold text-foreground truncate">
                  {parentDisplayName}
                </span>
                {!family.active && (
                  <Badge variant="muted">{t('common.hidden')}</Badge>
                )}
              </div>
              <p className="text-[14px] text-muted-foreground mt-0.5">
                {family.parentPhone}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openEditFamily(family, family.id)}
                className="px-3"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{t('common.edit')}</span>
              </Button>
              {!family.active && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void onToggleFamilyActive(family.id, true)}
                  className="px-2.5 text-muted-foreground"
                >
                  {t('common.show')}
                </Button>
              )}
            </div>
          </div>

          <ContactButtons
            phone={family.parentPhone}
            telegramUsername={family.parentTelegramUsername}
          />
        </Card>

        {/* Students accordion list */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-[13px] font-semibold text-muted-foreground">
              {t('people.studentsCount', { count: famStudents.length })}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => openAddStudentToFamily(family.id, family.id)}
            >
              <Plus className="w-4 h-4" />
              <span>{t('people.addAnotherStudent')}</span>
            </Button>
          </div>

          <div className="space-y-2.5">
            {famStudents.map((student) => {
              const gradeId = getGradeOnDate(studentGrades, student.id, today);
              const grade = gradeId ? gradeById.get(gradeId) : undefined;
              const monthlyHours = getExpectedHoursForMonth(
                student.hoursPerWeek,
              );
              const isOpen = expandedStudentId === student.id;

              return (
                <MoreExpander
                  key={student.id}
                  data-testid={`student-card-${student.id}`}
                  title={student.name}
                  badge={
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {grade != null && (
                        <Badge variant="default">
                          {getLocalizedName(grade, lang)}
                        </Badge>
                      )}
                      {!student.active && (
                        <Badge variant="muted">{t('common.hidden')}</Badge>
                      )}
                    </div>
                  }
                  open={isOpen}
                  onOpenChange={(nextOpen) =>
                    setExpandedStudentId(nextOpen ? student.id : null)
                  }
                  className={!student.active ? 'opacity-70' : undefined}
                >
                  <div className="space-y-3 pt-1">
                    <div className="space-y-1 text-[13px] text-muted-foreground">
                      <p>
                        {t('people.hoursPerWeekValue', {
                          perWeek: student.hoursPerWeek,
                          monthly: monthlyHours,
                        })}
                      </p>
                      <p>
                        {t('people.monthStartValue', {
                          date: formatEthiopianDate(student.monthStart, lang),
                        })}
                      </p>
                      {student.priceOverride != null && (
                        <p className="font-semibold text-money-fg">
                          {t('people.specialPrice', {
                            price: formatBirr(student.priceOverride),
                          })}
                        </p>
                      )}
                      {student.phone && (
                        <p>
                          {t('people.phoneLabel')}: {student.phone}
                        </p>
                      )}
                    </div>

                    {student.phone && (
                      <ContactButtons
                        phone={student.phone}
                        telegramUsername={student.telegramUsername}
                      />
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditStudent(student, family.id)}
                        className="px-3.5"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{t('common.edit')}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          if (student.active && isOpen) {
                            setExpandedStudentId(null);
                          }
                          void onToggleStudentActive(
                            student.id,
                            !student.active,
                          );
                        }}
                        className="px-3 text-muted-foreground"
                      >
                        {student.active ? t('common.hide') : t('common.show')}
                      </Button>
                    </div>
                  </div>
                </MoreExpander>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // First view: one row per parent showing only the student names
  const parentRows = families
    .map((family) => {
      const allFamStudents = students.filter((s) => s.familyId === family.id);
      const visibleFamStudents = effectiveShowHidden
        ? allFamStudents
        : allFamStudents.filter((s) => s.active);

      const shouldShow = effectiveShowHidden
        ? true
        : family.active &&
          (visibleFamStudents.length > 0 || allFamStudents.length === 0);

      if (!shouldShow) {
        return null;
      }

      const studentNamesLabel =
        visibleFamStudents.length > 0
          ? visibleFamStudents.map((s) => s.name).join(', ')
          : family.name;

      return {
        family,
        studentNamesLabel,
        isHidden:
          !family.active ||
          (allFamStudents.length > 0 &&
            allFamStudents.every((s) => !s.active)),
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  return (
    <div className="space-y-5 pb-12">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[20px] font-bold text-foreground truncate">
          {t('people.title')}
        </h2>
        <Button
          type="button"
          size="sm"
          data-testid="people-add-button"
          onClick={() => setAddMenuOpen(true)}
          className="shrink-0"
        >
          {t('people.add')}
        </Button>
      </div>

      {/* + Add menu BottomSheet */}
      <BottomSheet
        open={addMenuOpen}
        onOpenChange={setAddMenuOpen}
        title={t('people.addMenuTitle')}
        data-testid="people-add-sheet"
      >
        <Card className="overflow-hidden">
          <ListRow
            data-testid="add-student-option"
            icon={<UserPlus className="w-4 h-4" />}
            title={t('people.addStudentOption')}
            onClick={() => startWizard('student')}
          />
          <Separator />
          <ListRow
            data-testid="add-family-option"
            icon={<Users className="w-4 h-4" />}
            title={t('people.addFamilyOption')}
            onClick={() => startWizard('family')}
          />
        </Card>
      </BottomSheet>

      {parentRows.length === 0 ? (
        <Card className="p-7 text-center space-y-2">
          <p className="text-[17px] font-semibold text-foreground">
            {t('people.emptyTitle')}
          </p>
          <p className="text-[14px] text-muted-foreground">
            {t('people.emptyBody')}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {parentRows.map(({ family, studentNamesLabel, isHidden }, idx) => (
            <div key={family.id}>
              {idx > 0 && <Separator />}
              <ListRow
                data-testid={`parent-row-${family.id}`}
                title={studentNamesLabel}
                onClick={() => openParentDetail(family.id)}
                className={isHidden ? 'opacity-65' : undefined}
              />
            </div>
          ))}
        </Card>
      )}

      {/* Small Hidden (n) chip at the bottom of the list — shown only when n > 0 */}
      {hiddenCount > 0 && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            data-testid="hidden-students-chip"
            aria-pressed={effectiveShowHidden}
            onClick={() => setShowHidden((prev) => !prev)}
            className={`inline-flex items-center rounded-full px-3.5 py-1.5 min-h-[36px] text-[13px] font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
              effectiveShowHidden
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'bg-white/65 dark:bg-white/[0.07] text-muted-foreground hover:bg-white/85 dark:hover:bg-white/[0.12] border border-border'
            }`}
          >
            {t('common.hiddenCount', { count: hiddenCount })}
          </button>
        </div>
      )}
    </div>
  );
}
