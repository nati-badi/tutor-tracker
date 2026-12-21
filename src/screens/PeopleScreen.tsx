import { useState } from 'react';
import {
  ArrowLeft,
  MessageCircle,
  Pencil,
  Phone,
  Send,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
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
      <form onSubmit={handleSubmitFamily} className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground">
            {editingFamily === 'new'
              ? t('people.newFamilyTitle')
              : t('people.editFamily')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditingFamily(null)}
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

          <div className="space-y-2">
            <label className="block text-[15px] font-semibold text-foreground">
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
                  className={`min-h-[48px] rounded-[18px] px-4 py-2.5 text-left text-[15px] font-semibold transition-colors cursor-pointer ${
                    famDueRule === opt.id
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-secondary/75 text-foreground hover:bg-secondary'
                  }`}
                >
                  {t(opt.key)}
                </button>
              ))}
            </div>
          </div>

          {famDueRule === 'familyHours' && (
            <div className="space-y-1.5">
              <label className="block text-[15px] font-semibold text-foreground">
                {t('people.familyDueHours')}
              </label>
              <Input
                type="number"
                min="1"
                step="0.5"
                value={famDueHours}
                onChange={(e) => setFamDueHours(e.target.value)}
              />
            </div>
          )}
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

  // Render Student Form
  if (editingStudent) {
    const selectableGrades = orderedGrades.filter(
      (g) => g.active || g.id === stuGradeId,
    );

    return (
      <form onSubmit={handleSubmitStudent} className="space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold text-foreground">
            {editingStudent.mode === 'new'
              ? t('people.newStudentTitle')
              : t('people.editStudentTitle')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditingStudent(null)}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
        </div>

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

  return (
    <div className="space-y-5 pb-12">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[20px] font-bold text-foreground">
          {t('people.title')}
        </h2>
        <Button type="button" size="sm" onClick={openNewFamily}>
          {t('people.addFamily')}
        </Button>
      </div>

      <label className="inline-flex items-center gap-2.5 min-h-[48px] px-1 text-sm text-muted-foreground cursor-pointer">
        <input
          type="checkbox"
          checked={showHidden}
          onChange={(e) => setShowHidden(e.target.checked)}
          className="w-5 h-5 accent-primary rounded"
        />
        <span>{t('common.showHidden')}</span>
      </label>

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
            const dueRuleLabel = getDueRuleShortLabel(
              family.dueRule,
              family.familyDueHours,
            );

            return (
              <Card
                key={family.id}
                className={`p-5 space-y-4 ${!family.active ? 'opacity-65' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[18px] font-bold text-foreground">
                        {family.name}
                      </h3>
                      {!family.active && (
                        <Badge variant="muted">{t('common.hidden')}</Badge>
                      )}
                    </div>
                    {family.parentName && (
                      <p className="text-[13px] text-muted-foreground mt-0.5">
                        {family.parentName}
                      </p>
                    )}
                    <p className="text-[13px] text-muted-foreground mt-0.5">
                      {family.parentPhone} · {dueRuleLabel}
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

                {/* Students in this family */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-muted-foreground">
                      {t('people.studentsCount', { count: famStudents.length })}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openNewStudent(family.id)}
                    >
                      {t('people.addStudent')}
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
