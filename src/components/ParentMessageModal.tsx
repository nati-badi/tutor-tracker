import { useState } from 'react';
import { Check, Copy, MessageCircle, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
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
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent aria-label={t('parentMessage.title')}>
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <SheetTitle>{t('parentMessage.title')}</SheetTitle>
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

          <div className="rounded-[20px] bg-secondary/75 p-4 text-[16px] leading-relaxed text-foreground select-all whitespace-pre-wrap">
            {message}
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
