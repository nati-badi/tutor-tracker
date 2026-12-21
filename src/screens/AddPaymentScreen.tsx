import { useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  FieldError,
  FieldHint,
  FieldLabel,
  SaveErrorBanner,
  getSaveErrorMessage,
} from '@/components/ui/field-label';
import { Input } from '@/components/ui/input';
import { MoreExpander } from '@/components/ui/more-expander';
import { EthiopianDatePicker } from '../components/EthiopianDatePicker';
import { HelpButton } from '../components/HelpButton';
import type { Family, Payment, Session, Student } from '../db/types';
import { useI18n } from '../i18n';
import { getTodayGregorian } from '../logic/dates';
import {
  birrToSantim,
  calculateFamilyLedger,
  formatBirr,
  previewPaymentSettlement,
} from '../logic/money';

export interface AddPaymentScreenProps {
  families: Family[];
  students: Student[];
  sessions: Session[];
  payments: Payment[];
  initialFamilyId?: string;
  initialPayment?: Payment;
  onSave: (payment: Payment) => Promise<void>;
  onCancel: () => void;
}

function formatOrdinalEn(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function AddPaymentScreen({
  families,
  students,
  sessions,
  payments,
  initialFamilyId,
  initialPayment,
  onSave,
  onCancel,
}: AddPaymentScreenProps) {
  const { lang, t } = useI18n();
  const isEditing = initialPayment != null;
  const activeFamilies = families.filter(
    (f) => f.active || f.id === initialPayment?.familyId,
  );
  const today = getTodayGregorian();

  const [familyId, setFamilyId] = useState<string>(
    initialPayment?.familyId ??
      (initialFamilyId && activeFamilies.some((f) => f.id === initialFamilyId)
        ? initialFamilyId
        : (activeFamilies[0]?.id ?? '')),
  );
  const [date, setDate] = useState<string>(initialPayment?.date ?? today);
  const [amountInput, setAmountInput] = useState<string>(
    initialPayment != null ? String(initialPayment.amount / 100) : '',
  );
  const [note, setNote] = useState<string>(initialPayment?.note ?? '');
  const [amountTouched, setAmountTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const otherPayments =
    initialPayment != null
      ? payments.filter((p) => p.id !== initialPayment.id)
      : payments;

  const selectedFamily = activeFamilies.find((f) => f.id === familyId) ?? null;
  const parsedBirr = Number(amountInput);
  const isValidAmount =
    amountInput.trim() !== '' && Number.isFinite(parsedBirr) && parsedBirr > 0;
  const amountSantim = isValidAmount ? birrToSantim(parsedBirr) : 0;
  const isFutureDate = date > today;

  const currentLedger =
    selectedFamily != null
      ? calculateFamilyLedger({
          family: selectedFamily,
          students,
          sessions,
          payments: otherPayments,
        })
      : null;

  const preview =
    selectedFamily != null && amountSantim > 0
      ? previewPaymentSettlement({
          family: selectedFamily,
          students,
          sessions,
          payments: otherPayments,
          amountSantim,
        })
      : null;

  const canSave =
    !saving && selectedFamily != null && isValidAmount && !isFutureDate;

  async function handleSave() {
    if (savingRef.current || !canSave || selectedFamily == null) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const payment: Payment = {
        id: initialPayment?.id ?? crypto.randomUUID(),
        familyId: selectedFamily.id,
        date,
        amount: amountSantim,
        note: note.trim() || undefined,
        createdAt: initialPayment?.createdAt ?? new Date().toISOString(),
      };
      await onSave(payment);
    } catch (err) {
      setError(getSaveErrorMessage(err, t, 'addPayment.saveError'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function renderPreviewText() {
    if (!preview) return null;

    let text = '';

    if (
      preview.newlyPaidFullCount > 0 &&
      preview.hasPartlyPaidSession &&
      preview.partlyPaidSessionNumber != null
    ) {
      text = t('addPayment.previewFullAndPart', {
        count: preview.newlyPaidFullCount,
        part:
          lang === 'en'
            ? formatOrdinalEn(preview.partlyPaidSessionNumber)
            : preview.partlyPaidSessionNumber,
      });
    } else if (preview.newlyPaidFullCount > 0) {
      text = t('addPayment.previewFull', { count: preview.newlyPaidFullCount });
    } else if (preview.hasPartlyPaidSession) {
      text = t('addPayment.previewPart');
    } else if (preview.creditAdded > 0) {
      text = t('addPayment.previewCreditOnly', {
        amount: formatBirr(preview.creditAdded),
      });
    }

    if (
      preview.creditAdded > 0 &&
      (preview.newlyPaidFullCount > 0 || preview.hasPartlyPaidSession)
    ) {
      text += t('addPayment.previewCreditSuffix', {
        amount: formatBirr(preview.creditAdded),
      });
    }

    return (
      <div
        data-testid="payment-settlement-preview"
        className="rounded-[22px] bg-paid-bg text-paid-fg px-5 py-4 space-y-2"
      >
        <div className="text-base font-semibold leading-snug break-words">{text}</div>
        <div className="text-[0.8125rem] pt-2 border-t border-current/15 flex flex-wrap justify-between gap-2">
          <span>{t('addPayment.balanceAfter')}</span>
          <span className="font-bold tabular-nums">
            {preview.newBalanceOwed > 0
              ? `${formatBirr(preview.newBalanceOwed)} ${t('common.birr')}`
              : preview.newCredit > 0
                ? t('addPayment.zeroWithCredit', {
                    amount: formatBirr(preview.newCredit),
                  })
                : `0 ${t('common.birr')}`}
          </span>
        </div>
      </div>
    );
  }

  const amountError =
    (amountTouched || amountInput.trim() !== '') && !isValidAmount
      ? t('validation.enterAmount')
      : null;

  return (
    <div className="space-y-5 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-xl font-bold text-foreground leading-tight break-words">
            {isEditing ? t('addPayment.editTitle') : t('addPayment.title')}
          </h2>
          <HelpButton
            titleKey="help.addPaymentTitle"
            bodyKeys={['help.addPaymentP1', 'help.addPaymentP2']}
          />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('common.back')}</span>
        </Button>
      </div>

      {activeFamilies.length === 0 ? (
        <Card className="p-6 text-center space-y-1.5">
          <p className="text-lg font-semibold text-foreground">
            {t('addPayment.noFamiliesTitle')}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('addPayment.noFamiliesBody')}
          </p>
        </Card>
      ) : (
        <>
          <Card className="p-5 space-y-5">
            {/* 1. Parent / Family */}
            <section className="space-y-2.5">
              <FieldLabel required className="text-base">
                {t('people.parentLabel')}
              </FieldLabel>
              <div className="space-y-2">
                {activeFamilies.map((family) => {
                  const selected = family.id === familyId;
                  const label = family.parentName?.trim() || family.name;
                  return (
                    <button
                      key={family.id}
                      type="button"
                      onClick={() => setFamilyId(family.id)}
                      className={`w-full min-h-[52px] rounded-[20px] px-4 py-3 text-left text-base font-semibold leading-snug break-words transition-colors cursor-pointer ${
                        selected
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'bg-secondary/75 text-foreground hover:bg-secondary'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              {currentLedger && (
                <div className="rounded-[18px] bg-money-bg text-money-fg px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{t('addPayment.currentBalance')}</span>
                  <span className="font-bold text-base tabular-nums">
                    {formatBirr(currentLedger.balanceOwed)} {t('common.birr')}
                  </span>
                </div>
              )}
            </section>

            {/* 2. Amount */}
            <section className="space-y-2">
              <FieldLabel htmlFor="add-payment-amount" required className="text-base">
                {t('addPayment.amount')}
              </FieldLabel>
              <Input
                id="add-payment-amount"
                type="number"
                inputMode="numeric"
                min="0"
                step="any"
                placeholder="4000"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                onBlur={() => setAmountTouched(true)}
                aria-invalid={Boolean(amountError)}
                className="min-h-[56px] text-[1.375rem] font-bold tabular-nums"
              />
              <FieldHint>{t('hint.amountExample')}</FieldHint>
              <FieldError message={amountError} />
              {currentLedger && currentLedger.balanceOwed > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAmountInput(String(currentLedger.balanceOwed / 100));
                    setAmountTouched(true);
                  }}
                >
                  {t('addPayment.fillFullBalance', {
                    amount: formatBirr(currentLedger.balanceOwed),
                  })}
                </Button>
              )}
            </section>

            {/* 3. Date (today) */}
            <section className="space-y-2.5">
              <FieldLabel required className="text-base">
                {t('addPayment.date')}
              </FieldLabel>
              <EthiopianDatePicker
                value={date}
                onChange={setDate}
                maxDate={today}
              />
            </section>
          </Card>

          {/* Optional note under More (closed by default) */}
          <MoreExpander data-testid="add-payment-more">
            <div className="space-y-2 pt-2">
              <FieldLabel htmlFor="add-payment-note" optional>
                {t('addPayment.note')}
              </FieldLabel>
              <Input
                id="add-payment-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('addPayment.notePlaceholder')}
              />
            </div>
          </MoreExpander>

          {/* Live settlement preview — appears only after an amount is typed */}
          {renderPreviewText()}

          <SaveErrorBanner message={error} />

          {/* Sticky Save button — stays visible above the keyboard */}
          <div
            data-testid="add-payment-save-bar"
            className="sticky bottom-0 z-20 -mx-4 px-4 pt-3 safe-bottom-sticky bg-background/90 backdrop-blur-md border-t border-border/60"
          >
            <Button
              type="button"
              size="lg"
              data-testid="add-payment-save-button"
              onClick={handleSave}
              disabled={!canSave}
              className="w-full min-h-[56px] text-[1.0625rem]"
            >
              {saving
                ? t('common.saving')
                : isEditing
                  ? t('common.saveChanges')
                  : t('addPayment.savePayment')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
