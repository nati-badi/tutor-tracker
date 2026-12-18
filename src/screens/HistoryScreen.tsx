import { useMemo, useState } from 'react';
import type {
  Family,
  HomeworkStatus,
  Payment,
  Session,
  Student,
  Subject,
} from '../db/types';
import { formatEthiopianDate } from '../logic/dates';
import {
  calculateFamilyLedger,
  computeSessionEarned,
  formatBirr,
  type SessionPaymentStatus,
} from '../logic/money';

interface HistoryScreenProps {
  families: Family[];
  students: Student[];
  subjects: Subject[];
  sessions: Session[];
  payments: Payment[];
  onEditSession: (session: Session) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onEditPayment: (payment: Payment) => void;
  onDeletePayment: (paymentId: string) => Promise<void>;
}

type HistoryEntry =
  | { kind: 'session'; id: string; date: string; createdAt: string; session: Session }
  | { kind: 'payment'; id: string; date: string; createdAt: string; payment: Payment };

function getStatusBadge(status: SessionPaymentStatus): {
  am: string;
  en: string;
  className: string;
} {
  if (status === 'paid') {
    return {
      am: 'ተከፍሏል',
      en: 'Paid',
      className: 'bg-[#D1FAE5] text-[#065F46]',
    };
  }
  if (status === 'partly_paid') {
    return {
      am: 'በከፊል',
      en: 'Partly paid',
      className: 'bg-[#FEF3C7] text-[#92400E]',
    };
  }
  return {
    am: 'ያልተከፈለ',
    en: 'Unpaid',
    className: 'bg-[#FEE2E2] text-[#991B1B]',
  };
}

function getHomeworkLabel(status: HomeworkStatus): string {
  if (status === 'done') return 'ተሠርቷል (Done)';
  if (status === 'partly') return 'በከፊል (Partly)';
  return 'አልተሠራም (Not done)';
}

export function HistoryScreen({
  families,
  students,
  subjects,
  sessions,
  payments,
  onEditSession,
  onDeleteSession,
  onEditPayment,
  onDeletePayment,
}: HistoryScreenProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<string>('all');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const familyById = useMemo(
    () => new Map(families.map((f) => [f.id, f])),
    [families],
  );
  const studentById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students],
  );
  const subjectById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );

  // Compute each session's payment status from src/logic/money.ts
  const sessionStatusById = useMemo(() => {
    const map = new Map<string, SessionPaymentStatus>();
    for (const family of families) {
      const ledger = calculateFamilyLedger({
        family,
        students,
        sessions,
        payments,
      });
      for (const settled of ledger.sessions) {
        map.set(settled.session.id, settled.status);
      }
    }
    return map;
  }, [families, students, sessions, payments]);

  const entries = useMemo<HistoryEntry[]>(() => {
    const list: HistoryEntry[] = [];

    for (const session of sessions) {
      if (selectedStudentId !== 'all' && session.studentId !== selectedStudentId) {
        continue;
      }
      list.push({
        kind: 'session',
        id: session.id,
        date: session.date,
        createdAt: session.createdAt,
        session,
      });
    }

    if (selectedStudentId === 'all') {
      for (const payment of payments) {
        list.push({
          kind: 'payment',
          id: payment.id,
          date: payment.date,
          createdAt: payment.createdAt,
          payment,
        });
      }
    }

    // Newest first
    list.sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.createdAt.localeCompare(a.createdAt) ||
        b.id.localeCompare(a.id),
    );

    return list;
  }, [sessions, payments, selectedStudentId]);

  function toggleExpanded(key: string) {
    setConfirmDeleteKey(null);
    setExpandedKey((prev) => (prev === key ? null : key));
  }

  async function handleConfirmDelete(entry: HistoryEntry) {
    setDeleting(true);
    try {
      if (entry.kind === 'session') {
        await onDeleteSession(entry.session.id);
      } else {
        await onDeletePayment(entry.payment.id);
      }
      setConfirmDeleteKey(null);
      setExpandedKey(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4 pb-24">
      <div>
        <h2 className="text-[20px] font-bold text-[#1F3A3D] leading-tight">
          ታሪክ
        </h2>
        <p className="text-[12px] text-slate-500">
          History · Sessions and payments, newest first
        </p>
      </div>

      {/* Filter by student */}
      {students.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedStudentId('all')}
            className={`min-h-[44px] rounded-xl px-4 py-2 text-[14px] font-semibold border transition cursor-pointer ${
              selectedStudentId === 'all'
                ? 'bg-[#1F3A3D] text-white border-[#1F3A3D]'
                : 'bg-white text-[#1E293B] border-[#D1E5E6]'
            }`}
          >
            ሁሉም · All
          </button>
          {students.map((student) => {
            const active = selectedStudentId === student.id;
            return (
              <button
                key={student.id}
                type="button"
                onClick={() => setSelectedStudentId(student.id)}
                className={`min-h-[44px] rounded-xl px-4 py-2 text-[14px] font-semibold border transition cursor-pointer ${
                  active
                    ? 'bg-[#1F3A3D] text-white border-[#1F3A3D]'
                    : 'bg-white text-[#1E293B] border-[#D1E5E6]'
                }`}
              >
                {student.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Entries list */}
      {entries.length === 0 ? (
        <section className="rounded-2xl bg-white border border-[#D1E5E6] p-6 text-center space-y-1 shadow-sm">
          <p className="text-[18px] font-bold text-[#1F3A3D]">ምንም ታሪክ የለም</p>
          <p className="text-[12px] text-slate-500">
            No sessions or payments recorded yet.
          </p>
        </section>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => {
            const key = `${entry.kind}:${entry.id}`;
            const isExpanded = expandedKey === key;
            const isConfirmingDelete = confirmDeleteKey === key;

            if (entry.kind === 'session') {
              const { session } = entry;
              const student = studentById.get(session.studentId);
              const subject = subjectById.get(session.subjectId);
              const earned = computeSessionEarned(
                session.hours,
                session.pricePerHour,
              );
              const status = sessionStatusById.get(session.id) ?? 'unpaid';
              const badge = getStatusBadge(status);
              const hasNotes = Boolean(
                session.topic ||
                  session.understanding ||
                  session.homework ||
                  session.nextPlan,
              );

              return (
                <article
                  key={key}
                  className="rounded-2xl bg-white border border-[#D1E5E6] shadow-sm overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleExpanded(key)}
                    className="w-full p-4 text-left space-y-2 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[17px] font-bold text-[#1E293B] leading-tight">
                          {student?.name ?? 'Student'} · {subject?.nameAm ?? 'Subject'}
                        </div>
                        <div className="text-[12px] text-slate-500 mt-0.5">
                          {formatEthiopianDate(session.date)} · {session.hours} ሰዓት
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <div className="text-[16px] font-bold text-[#92400E]">
                          {formatBirr(earned)} ብር
                        </div>
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                        >
                          {badge.am} · {badge.en}
                        </span>
                      </div>
                    </div>

                    {hasNotes && (
                      <div className="rounded-xl bg-[#EBF3F3] px-3 py-2 text-[12px] text-[#1E293B] space-y-1">
                        {session.topic && (
                          <div>
                            <span className="font-semibold text-[#1F3A3D]">
                              ርዕስ / Topic:
                            </span>{' '}
                            {session.topic}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                          {session.understanding != null && (
                            <span>
                              <span className="font-semibold text-[#1F3A3D]">
                                መረዳት:
                              </span>{' '}
                              {session.understanding}/5
                            </span>
                          )}
                          {session.homework && (
                            <span>
                              <span className="font-semibold text-[#1F3A3D]">
                                የቤት ሥራ:
                              </span>{' '}
                              {getHomeworkLabel(session.homework)}
                            </span>
                          )}
                        </div>
                        {session.nextPlan && (
                          <div>
                            <span className="font-semibold text-[#1F3A3D]">
                              ቀጣይ እቅድ / Next:
                            </span>{' '}
                            {session.nextPlan}
                          </div>
                        )}
                      </div>
                    )}
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-[#D1E5E6] space-y-2.5">
                      {isConfirmingDelete ? (
                        <div className="rounded-xl bg-[#FEE2E2] p-3 space-y-2.5">
                          <div className="text-sm text-[#991B1B]">
                            <div className="font-bold">
                              ይህን ክፍለ ጊዜ መሰረዝ ይፈልጋሉ?
                            </div>
                            <div className="text-[12px]">
                              Delete this session? This cannot be undone.
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => setConfirmDeleteKey(null)}
                              className="min-h-[44px] rounded-xl bg-white border border-[#D1E5E6] text-[#1E293B] font-semibold text-sm cursor-pointer"
                            >
                              ተው · Cancel
                            </button>
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => handleConfirmDelete(entry)}
                              className="min-h-[44px] rounded-xl bg-[#991B1B] text-white font-semibold text-sm disabled:opacity-60 cursor-pointer"
                            >
                              {deleting ? 'በመሰረዝ ላይ...' : 'አዎ፣ ሰርዝ · Delete'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => onEditSession(session)}
                            className="min-h-[48px] rounded-xl bg-[#2C5357] text-white px-3 py-2 text-center cursor-pointer"
                          >
                            <span className="block text-[15px] font-semibold leading-tight">
                              አርትዕ
                            </span>
                            <span className="block text-[11px] text-[#D1E5E6]">
                              Edit
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(key)}
                            className="min-h-[48px] rounded-xl bg-[#FEE2E2] text-[#991B1B] px-3 py-2 text-center cursor-pointer"
                          >
                            <span className="block text-[15px] font-semibold leading-tight">
                              ሰርዝ
                            </span>
                            <span className="block text-[11px] opacity-80">
                              Delete
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            }

            // Payment row
            const { payment } = entry;
            const family = familyById.get(payment.familyId);

            return (
              <article
                key={key}
                className="rounded-2xl bg-white border border-[#D1E5E6] shadow-sm overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleExpanded(key)}
                  className="w-full p-4 text-left space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[17px] font-bold text-[#065F46] leading-tight">
                        ክፍያ · {family?.name ?? 'Family'}
                      </div>
                      <div className="text-[12px] text-slate-500 mt-0.5">
                        {formatEthiopianDate(payment.date)}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <div className="text-[16px] font-bold text-[#065F46]">
                        +{formatBirr(payment.amount)} ብር
                      </div>
                      <span className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#D1FAE5] text-[#065F46]">
                        ክፍያ · Payment
                      </span>
                    </div>
                  </div>

                  {payment.note && (
                    <div className="rounded-xl bg-[#EBF3F3] px-3 py-1.5 text-[12px] text-[#1E293B]">
                      {payment.note}
                    </div>
                  )}
                </button>

                {isExpanded && (
                  <div className="px-4 pb-4 pt-2 border-t border-[#D1E5E6] space-y-2.5">
                    {isConfirmingDelete ? (
                      <div className="rounded-xl bg-[#FEE2E2] p-3 space-y-2.5">
                        <div className="text-sm text-[#991B1B]">
                          <div className="font-bold">
                            ይህን ክፍያ መሰረዝ ይፈልጋሉ?
                          </div>
                          <div className="text-[12px]">
                            Delete this payment? All balances will recalculate.
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => setConfirmDeleteKey(null)}
                            className="min-h-[44px] rounded-xl bg-white border border-[#D1E5E6] text-[#1E293B] font-semibold text-sm cursor-pointer"
                          >
                            ተው · Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => handleConfirmDelete(entry)}
                            className="min-h-[44px] rounded-xl bg-[#991B1B] text-white font-semibold text-sm disabled:opacity-60 cursor-pointer"
                          >
                            {deleting ? 'በመሰረዝ ላይ...' : 'አዎ፣ ሰርዝ · Delete'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => onEditPayment(payment)}
                          className="min-h-[48px] rounded-xl bg-[#2C5357] text-white px-3 py-2 text-center cursor-pointer"
                        >
                          <span className="block text-[15px] font-semibold leading-tight">
                            አርትዕ
                          </span>
                          <span className="block text-[11px] text-[#D1E5E6]">
                            Edit
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(key)}
                          className="min-h-[48px] rounded-xl bg-[#FEE2E2] text-[#991B1B] px-3 py-2 text-center cursor-pointer"
                        >
                          <span className="block text-[15px] font-semibold leading-tight">
                            ሰርዝ
                          </span>
                          <span className="block text-[11px] opacity-80">
                            Delete
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
