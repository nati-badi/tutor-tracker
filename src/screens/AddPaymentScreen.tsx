import { useState } from 'react';
import { EthiopianDatePicker } from '../components/EthiopianDatePicker';
import type { Family, Payment, Session, Student } from '../db/types';
import { useI18n } from '../i18n';
import { getTodayGregorian } from '../logic/dates';
import {
  birrToSantim,
  calculateFamilyLedger,
  formatBirr,
  previewPaymentSettlement,
} from '../logic/money';

interface AddPaymentScreenProps {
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
  const [saving, setSaving] = useState(false);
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
    if (!canSave || selectedFamily == null) return;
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
    } catch {
      setError(t('addPayment.saveError'));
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
      <div className="rounded-xl bg-[#D1FAE5] text-[#065F46] px-4 py-3 space-y-1">
        <div className="text-[16px] font-semibold leading-snug">{text}</div>
        <div className="text-[12px] pt-1 border-t border-[#065F46]/15 flex justify-between">
          <span>{t('addPayment.balanceAfter')}</span>
          <span className="font-bold">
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

  return (
    <div className="space-y-5 pb-24">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-bold text-[#1F3A3D] leading-tight">
          {isEditing ? t('addPayment.editTitle') : t('addPayment.title')}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[48px] px-4 rounded-xl border border-[#D1E5E6] bg-white text-[#2C5357] font-semibold text-[16px] cursor-pointer"
        >
          {t('common.back')}
        </button>
      </div>

      {activeFamilies.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#D1E5E6] p-5 text-center space-y-1">
          <p className="text-[18px] font-semibold text-[#1F3A3D]">
            {t('addPayment.noFamiliesTitle')}
          </p>
          <p className="text-[13px] text-slate-500">
            {t('addPayment.noFamiliesBody')}
          </p>
        </div>
      ) : (
        <>
          {/* 1. Family */}
          <section className="space-y-2">
            <div className="text-[18px] font-semibold text-[#1F3A3D] leading-tight">
              {t('addPayment.family')}
            </div>
            <div className="space-y-2">
              {activeFamilies.map((family) => {
                const selected = family.id === familyId;
                return (
                  <button
                    key={family.id}
                    type="button"
                    onClick={() => setFamilyId(family.id)}
                    className={`w-full min-h-[52px] rounded-xl px-4 py-3 text-left text-[16px] font-semibold border transition cursor-pointer ${
                      selected
                        ? 'bg-[#1F3A3D] text-white border-[#1F3A3D]'
                        : 'bg-white text-[#1E293B] border-[#D1E5E6]'
                    }`}
                  >
                    {family.name}
                  </button>
                );
              })}
            </div>
            {currentLedger && (
              <div className="rounded-xl bg-[#FEF3C7] text-[#92400E] px-4 py-2.5 flex items-center justify-between text-sm">
                <span>{t('addPayment.currentBalance')}</span>
                <span className="font-bold text-[16px]">
                  {formatBirr(currentLedger.balanceOwed)} {t('common.birr')}
                </span>
              </div>
            )}
          </section>

          {/* 2. Date */}
          <section className="space-y-2">
            <div className="text-[18px] font-semibold text-[#1F3A3D] leading-tight">
              {t('addPayment.date')}
            </div>
            <EthiopianDatePicker value={date} onChange={setDate} maxDate={today} />
          </section>

          {/* 3. Amount */}
          <section className="space-y-2">
            <div className="text-[18px] font-semibold text-[#1F3A3D] leading-tight">
              {t('addPayment.amount')}
            </div>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="4000"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full min-h-[54px] rounded-xl border border-[#D1E5E6] bg-white px-4 text-[20px] font-bold text-[#1E293B]"
            />
            {currentLedger && currentLedger.balanceOwed > 0 && (
              <button
                type="button"
                onClick={() =>
                  setAmountInput(String(currentLedger.balanceOwed / 100))
                }
                className="min-h-[40px] px-3 rounded-lg bg-white border border-[#D1E5E6] text-xs font-semibold text-[#2C5357] cursor-pointer"
              >
                {t('addPayment.fillFullBalance', {
                  amount: formatBirr(currentLedger.balanceOwed),
                })}
              </button>
            )}
          </section>

          {/* Live settlement preview */}
          {renderPreviewText()}

          {/* Optional note */}
          <section className="space-y-2">
            <div className="text-[16px] font-semibold text-[#1F3A3D] leading-tight">
              {t('addPayment.note')}
            </div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('addPayment.notePlaceholder')}
              className="w-full min-h-[48px] rounded-xl border border-[#D1E5E6] bg-white px-4 text-[16px] text-[#1E293B]"
            />
          </section>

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
            className="w-full min-h-[56px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center text-[18px] font-semibold active:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving
              ? t('common.saving')
              : isEditing
                ? t('common.saveChanges')
                : t('addPayment.savePayment')}
          </button>
        </>
      )}
    </div>
  );
}
