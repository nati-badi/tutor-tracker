import { useState } from 'react';
import { Check, Copy, MessageCircle, Send } from 'lucide-react';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { MoreExpander } from '@/components/ui/more-expander';
import { Textarea } from '@/components/ui/textarea';
import { HelpButton } from './HelpButton';
import type { Family, Payment, Session, Student, Subject } from '../db/types';
import { useI18n } from '../i18n';
import { getTodayGregorian } from '../logic/dates';
import { buildParentMessage } from '../logic/parentMessage';
import { getTelegramUrl, getWhatsAppUrl } from '../logic/phone';

export interface ParentMessageModalProps {
  family: Family;
  students: Student[];
  subjects: Subject[];
  sessions: Session[];
  payments: Payment[];
  paymentNote?: string;
  teacherName?: string;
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
  subjects,
  sessions,
  payments,
  paymentNote,
  teacherName,
  onClose,
}: ParentMessageModalProps) {
  const { t } = useI18n();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showEachLesson, setShowEachLesson] = useState(false);

  const today = getTodayGregorian();
  // Parent message always stays Amharic in both languages.
  const [messageText, setMessageText] = useState(() =>
    buildParentMessage({
      family,
      students,
      subjects,
      sessions,
      payments,
      today,
      paymentNote,
      teacherName,
      showEachLesson: false,
    }),
  );

  function handleToggleShowEachLesson() {
    const next = !showEachLesson;
    setShowEachLesson(next);
    setMessageText(
      buildParentMessage({
        family,
        students,
        subjects,
        sessions,
        payments,
        today,
        paymentNote,
        teacherName,
        showEachLesson: next,
      }),
    );
  }

  const hasTelegramUsername = Boolean(family.parentTelegramUsername?.trim());
  const whatsappUrl = getWhatsAppUrl(family.parentPhone, messageText);
  const telegramUrl = getTelegramUrl(
    family.parentPhone,
    family.parentTelegramUsername,
    hasTelegramUsername ? messageText : undefined,
  );

  async function handleCopy() {
    const ok = await copyToClipboard(messageText);
    if (ok) {
      setStatusMessage(t('parentMessage.copied'));
    } else {
      setStatusMessage(t('parentMessage.copyFailed'));
    }
  }

  async function handleTelegram() {
    if (!telegramUrl) return;
    if (!hasTelegramUsername) {
      await copyToClipboard(messageText);
      setStatusMessage(t('parentMessage.telegramCopied'));
    }
    window.open(telegramUrl, '_blank', 'noopener,noreferrer');
  }

  function handleWhatsApp() {
    if (!whatsappUrl) return;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  }

  return (
    <BottomSheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t('parentMessage.title')}
      description={family.name}
      headerExtra={
        <HelpButton
          titleKey="help.parentMessageTitle"
          bodyKeys={['help.parentMessageP1', 'help.parentMessageP2']}
        />
      }
      data-testid="parent-message-sheet"
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Textarea
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            rows={10}
            aria-label={t('parentMessage.title')}
            className="min-h-[220px] rounded-[20px] bg-secondary/75 text-[0.9375rem] leading-relaxed"
          />
          <p className="text-xs text-muted-foreground px-1">
            {t('parentMessage.editHint')}
          </p>
        </div>

        {/* "Show each lesson" switch goes under More (closed by default) */}
        <MoreExpander variant="subtle" data-testid="parent-message-more">
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-sm font-semibold text-foreground break-words">
              {t('parentMessage.showEachLesson')}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={showEachLesson}
              aria-label={t('parentMessage.showEachLesson')}
              onClick={handleToggleShowEachLesson}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                showEachLesson ? 'bg-primary' : 'bg-border'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                  showEachLesson ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </MoreExpander>

        {statusMessage && (
          <div className="rounded-[18px] bg-paid-bg text-paid-fg px-4 py-3 text-sm font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <Button
            type="button"
            size="lg"
            onClick={handleCopy}
            className="w-full"
          >
            <Copy className="w-4 h-4" />
            <span>{t('parentMessage.copy')}</span>
          </Button>

          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="accent"
              size="lg"
              onClick={handleWhatsApp}
              disabled={!whatsappUrl}
              className="px-3 text-[0.9375rem]"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {whatsappUrl
                  ? t('parentMessage.openWhatsApp')
                  : t('parentMessage.noPhone')}
              </span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={handleTelegram}
              disabled={!telegramUrl}
              className="px-3 text-[0.9375rem]"
            >
              <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {telegramUrl
                  ? hasTelegramUsername
                    ? t('parentMessage.openTelegram')
                    : t('parentMessage.copyAndOpenTelegram')
                  : t('parentMessage.noPhone')}
              </span>
            </Button>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
