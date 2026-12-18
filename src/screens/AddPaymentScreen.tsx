import { useState } from 'react';
import { EthiopianDatePicker } from '../components/EthiopianDatePicker';
import type { Family, Payment, Session, Student } from '../db/types';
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
      setError('ክፍያውን ማስቀመጥ አልተቻለም / Could not save payment.');
      setSaving(false);
    }
  }

  function renderPreviewText() {
    if (!preview) return null;

    let amText = '';
    let enText = '';

    if (preview.newlyPaidFullCount > 0 && preview.hasPartlyPaidSession && preview.partlyPaidSessionNumber != null) {
      amText = `${preview.newlyPaidFullCount} ክፍለ ጊዜያትን ሙሉ በሙሉ እና የ${preview.partlyPaidSessionNumber}ኛውን ክፍል ይከፍላል`;
      enText = `Pays ${preview.newlyPaidFullCount} ${preview.newlyPaidFullCount === 1 ? 'session' : 'sessions'} in full and part of the ${formatOrdinalEn(preview.partlyPaidSessionNumber)}`;
    } else if (preview.newlyPaidFullCount > 0) {
      amText = `${preview.newlyPaidFullCount} ክፍለ ጊዜያትን ሙሉ በሙሉ ይከፍላል`;
      enText = `Pays ${preview.newlyPaidFullCount} ${preview.newlyPaidFullCount === 1 ? 'session' : 'sessions'} in full`;
    } else if (preview.hasPartlyPaidSession) {
      amText = 'የ1 ክፍለ ጊዜን ክፍል ይከፍላል';
      enText = 'Pays part of 1 session';
    } else if (preview.creditAdded > 0) {
      amText = `${formatBirr(preview.creditAdded)} ብር ተጨማሪ ቅድመ ክፍያ ይሆናል`;
      enText = `Adds ${formatBirr(preview.creditAdded)} Birr credit`;
    }

    if (preview.creditAdded > 0 && (preview.newlyPaidFullCount > 0 || preview.hasPartlyPaidSession)) {
      amText += ` (+ ${formatBirr(preview.creditAdded)} ብር ቅድመ ክፍያ)`;
      enText += ` (+ ${formatBirr(preview.creditAdded)} Birr credit)`;
    }

    return (
      <div className="rounded-xl bg-[#D1FAE5] text-[#065F46] px-4 py-3 space-y-1">
        <div className="text-[16px] font-semibold leading-snug">{amText}</div>
        <div className="text-[12px] opacity-90">{enText}</div>
        <div className="text-[12px] pt-1 border-t border-[#065F46]/15 flex justify-between">
          <span>ቀሪ ሂሳብ / Balance after:</span>
          <span className="font-bold">
            {preview.newBalanceOwed > 0
              ? `${formatBirr(preview.newBalanceOwed)} ብር`
              : preview.newCredit > 0
                ? `0 ብር (+${formatBirr(preview.newCredit)} ቅድመ ክፍያ)`
                : '0 ብር'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-24">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[20px] font-bold text-[#1F3A3D] leading-tight">
            {isEditing ? 'ክፍያ አርትዕ' : 'ክፍያ ጨምር'}
          </h2>
          <p className="text-[12px] text-slate-500">
            {isEditing ? 'Edit payment' : 'Add a payment'}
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

      {activeFamilies.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#D1E5E6] p-5 text-center space-y-1">
          <p className="text-[18px] font-semibold text-[#1F3A3D]">ምንም ቤተሰብ የለም</p>
          <p className="text-[12px] text-slate-500">
            No active families yet. Load demo data first.
          </p>
        </div>
      ) : (
        <>
          {/* 1. Family */}
          <section className="space-y-2">
            <div>
              <div className="text-[18px] font-semibold text-[#1F3A3D] leading-tight">
                ቤተሰብ
              </div>
              <div className="text-[12px] text-slate-500">Family</div>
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
                <span>የአሁኑ ቀሪ ሂሳብ · Current balance</span>
                <span className="font-bold text-[16px]">
                  {formatBirr(currentLedger.balanceOwed)} ብር
                </span>
              </div>
            )}
          </section>

          {/* 2. Date */}
          <section className="space-y-2">
            <div>
              <div className="text-[18px] font-semibold text-[#1F3A3D] leading-tight">
                ቀን
              </div>
              <div className="text-[12px] text-slate-500">Ethiopian date</div>
            </div>
            <EthiopianDatePicker value={date} onChange={setDate} maxDate={today} />
          </section>

          {/* 3. Amount */}
          <section className="space-y-2">
            <div>
              <div className="text-[18px] font-semibold text-[#1F3A3D] leading-tight">
                መጠን (ብር)
              </div>
              <div className="text-[12px] text-slate-500">Amount in Birr</div>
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
                ሙሉውን ቀሪ ሂሳብ ሙላ ({formatBirr(currentLedger.balanceOwed)} ብር) · Fill full balance
              </button>
            )}
          </section>

          {/* Live settlement preview */}
          {renderPreviewText()}

          {/* Optional note */}
          <section className="space-y-2">
            <div>
              <div className="text-[16px] font-semibold text-[#1F3A3D] leading-tight">
                ማስታወሻ (አማራጭ)
              </div>
              <div className="text-[12px] text-slate-500">Optional note</div>
            </div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="ለምሳሌ፡ በባንክ / e.g. Bank transfer"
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
            className="w-full min-h-[56px] rounded-xl bg-[#1F3A3D] text-white px-4 py-3 text-center active:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <span className="block text-[18px] font-semibold leading-tight">
              {saving
                ? 'በማስቀመጥ ላይ...'
                : isEditing
                  ? 'ለውጥ አስቀምጥ'
                  : 'ክፍያ አስቀምጥ'}
            </span>
            <span className="block text-[12px] text-[#D1E5E6] mt-0.5">
              {saving
                ? 'Saving...'
                : isEditing
                  ? 'Save changes'
                  : 'Save payment'}
            </span>
          </button>
        </>
      )}
    </div>
  );
}
