import { useState } from 'react';
import { ChevronLeft, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { useI18n, type TranslationKey } from '../i18n';

interface HelpButtonProps {
  titleKey: TranslationKey;
  bodyKeys: readonly TranslationKey[];
}

export function HelpButton({ titleKey, bodyKeys }: HelpButtonProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('help.buttonLabel')}
        title={t('help.buttonLabel')}
        className="min-h-[44px] min-w-[44px] rounded-full bg-surface-subtle hover-surface-subtle text-muted-foreground inline-flex items-center justify-center shrink-0 cursor-pointer press-feedback"
      >
        <HelpCircle className="w-4 h-4" aria-hidden="true" />
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent aria-label={t(titleKey)}>
          <div className="space-y-4">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setOpen(false)}
                aria-label={t('common.back')}
                title={t('common.back')}
                className="rounded-full -ml-3 shrink-0 text-accent-text"
              >
                <ChevronLeft className="w-6 h-6" strokeWidth={2.2} aria-hidden="true" />
              </Button>
              <SheetTitle>{t(titleKey)}</SheetTitle>
            </div>

            <SheetDescription className="sr-only">
              {t(titleKey)}
            </SheetDescription>

            <div className="space-y-3 text-[0.9375rem] leading-relaxed text-foreground">
              {bodyKeys.map((key) => (
                <p key={key}>{t(key)}</p>
              ))}
            </div>

            <Button
              type="button"
              size="lg"
              onClick={() => setOpen(false)}
              className="w-full"
            >
              {t('help.gotIt')}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
