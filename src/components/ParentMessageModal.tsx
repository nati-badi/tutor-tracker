import { useState } from 'react';
import { Check, Copy, MessageCircle, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { HelpButton } from './HelpButton';
import type { Family, Payment, Session, Student, Subject } from '../db/types';
import { useI18n } from '../i18n';
import { getTodayGregorian } from '../logic/dates';
import { buildParentMessage } from '../logic/parentMessage';
import { getTelegramUrl, getWhatsAppUrl } from '../logic/phone';

interface ParentMessageModalProps {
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
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent aria-label={t('parentMessage.title')}>
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <SheetTitle>{t('parentMessage.title')}</SheetTitle>
                <HelpButton
                  titleKey="help.parentMessageTitle"
                  bodyKeys={['help.parentMessageP1', 'help.parentMessageP2']}
                />
              </div>
              <SheetDescription className="mt-0.5">{family.name}</SheetDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label={t('common.close')}
              className="rounded-full -mr-1 -mt-1"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-[18px] bg-secondary/65 px-4 py-3">
            <span className="text-[14px] font-semibold text-foreground">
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

          <div className="space-y-1.5">
            <Textarea
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              rows={11}
              aria-label={t('parentMessage.title')}
              className="min-h-[240px] rounded-[20px] bg-secondary/75 text-[15px] leading-relaxed"
            />
            <p className="text-[12px] text-muted-foreground px-1">
              {t('parentMessage.editHint')}
            </p>
          </div>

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
                className="px-3 text-[15px]"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span className="truncate">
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
                className="px-3 text-[15px]"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span className="truncate">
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
      </SheetContent>
    </Sheet>
  );
}
