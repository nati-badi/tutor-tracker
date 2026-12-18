import { useState } from 'react';
import type { Family, Payment, Session, Student } from '../db/types';
import { useI18n } from '../i18n';
import { getTodayGregorian } from '../logic/dates';
import { buildParentMessage } from '../logic/parentMessage';
import { getTelegramUrl, getWhatsAppUrl } from '../logic/phone';

interface ParentMessageModalProps {
  family: Family;
  students: Student[];
  sessions: Session[];
  payments: Payment[];
  onClose: () => void;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy fallback
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ParentMessageModal({
  family,
  students,
  sessions,
  payments,
  onClose,
}: ParentMessageModalProps) {
  const { t } = useI18n();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const today = getTodayGregorian();
  // Parent message always stays Amharic in both languages.
  const message = buildParentMessage({
    family,
    students,
    sessions,
    payments,
    today,
  });

  const hasTelegramUsername = Boolean(family.parentTelegramUsername?.trim());
  const whatsappUrl = getWhatsAppUrl(family.parentPhone, message);
  const telegramUrl = getTelegramUrl(
    family.parentPhone,
    family.parentTelegramUsername,
    hasTelegramUsername ? message : undefined,
  );

  async function handleCopy() {
    const ok = await copyToClipboard(message);
    if (ok) {
      setStatusMessage(t('parentMessage.copied'));
    } else {
      setStatusMessage(t('parentMessage.copyFailed'));
    }
  }

  async function handleTelegram() {
    if (!telegramUrl) return;
    if (!hasTelegramUsername) {
      await copyToClipboard(message);
      setStatusMessage(t('parentMessage.telegramCopied'));
    }
    window.open(telegramUrl, '_blank', 'noopener,noreferrer');
  }

  function handleWhatsApp() {
    if (!whatsappUrl) return;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  }

  return (
    <div
      className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('parentMessage.title')}
    >
      <div className="w-full max-w-xl rounded-2xl bg-white border border-[#D1E5E6] shadow-xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-bold text-[#1F3A3D] leading-tight">
              {t('parentMessage.title')}
            </h2>
            <p className="text-[13px] text-slate-500">{family.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D1E5E6] bg-white text-[#2C5357] font-semibold text-sm cursor-pointer"
          >
            {t('common.close')}
          </button>
        </div>

        <div className="rounded-xl bg-[#EBF3F3] border border-[#D1E5E6] p-4 text-[16px] leading-relaxed text-[#1E293B] select-all whitespace-pre-wrap">
          {message}
        </div>

        {statusMessage && (
          <div className="rounded-xl bg-[#D1FAE5] text-[#065F46] px-3.5 py-2.5 text-sm font-semibold">
            {statusMessage}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="w-full min-h-[52px] rounded-xl bg-[#1F3A3D] text-white px-4 py-2.5 text-center text-[17px] font-semibold active:opacity-90 cursor-pointer"
          >
            {t('parentMessage.copy')}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleWhatsApp}
              disabled={!whatsappUrl}
              className="min-h-[52px] rounded-xl bg-[#2C5357] text-white px-3 py-2.5 text-center text-[16px] font-semibold active:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {whatsappUrl
                ? t('parentMessage.openWhatsApp')
                : t('parentMessage.noPhone')}
            </button>

            <button
              type="button"
              onClick={handleTelegram}
              disabled={!telegramUrl}
              className="min-h-[52px] rounded-xl border border-[#2C5357] bg-[#EBF3F3] text-[#1F3A3D] px-3 py-2.5 text-center text-[16px] font-semibold active:opacity-80 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {telegramUrl
                ? hasTelegramUsername
                  ? t('parentMessage.openTelegram')
                  : t('parentMessage.copyAndOpenTelegram')
                : t('parentMessage.noPhone')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
