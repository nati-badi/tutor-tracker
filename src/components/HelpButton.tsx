import { useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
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
        className="w-8 h-8 rounded-full bg-secondary/80 hover:bg-secondary text-muted-foreground hover:text-foreground inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
      >
        <HelpCircle className="w-4 h-4" aria-hidden="true" />
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent aria-label={t(titleKey)}>
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <SheetTitle>{t(titleKey)}</SheetTitle>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setOpen(false)}
                aria-label={t('common.close')}
                title={t('common.close')}
                className="rounded-full -mr-1 -mt-1"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </Button>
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
