import { useState } from 'react';
import { BookOpen, Home, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { useI18n, type TranslationKey } from '../i18n';

interface WelcomeTourModalProps {
  onClose: () => void;
}

const TOUR_CARDS: ReadonlyArray<{
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  Icon: typeof Home;
}> = [
  {
    titleKey: 'tour.card1Title',
    bodyKey: 'tour.card1Body',
    Icon: Home,
  },
  {
    titleKey: 'tour.card2Title',
    bodyKey: 'tour.card2Body',
    Icon: BookOpen,
  },
  {
    titleKey: 'tour.card3Title',
    bodyKey: 'tour.card3Body',
    Icon: Wallet,
  },
];

export function WelcomeTourModal({ onClose }: WelcomeTourModalProps) {
  const { t } = useI18n();
  const [stepIndex, setStepIndex] = useState(0);

  const card = TOUR_CARDS[stepIndex];
  const Icon = card.Icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_CARDS.length - 1;

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent aria-label={t(card.titleKey)}>
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              {t('tour.stepCount', {
                current: stepIndex + 1,
                total: TOUR_CARDS.length,
              })}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="text-muted-foreground"
            >
              {t('tour.skip')}
            </Button>
          </div>

          <div className="flex flex-col items-center text-center space-y-3 py-2">
            <div className="w-14 h-14 rounded-[20px] bg-secondary flex items-center justify-center text-primary dark:text-foreground">
              <Icon className="w-7 h-7" />
            </div>
            <SheetTitle className="text-xl">{t(card.titleKey)}</SheetTitle>
            <SheetDescription className="text-[0.9375rem] leading-relaxed text-foreground">
              {t(card.bodyKey)}
            </SheetDescription>
          </div>

          {/* Step dots */}
          <div className="flex items-center justify-center gap-2">
            {TOUR_CARDS.map((item, idx) => (
              <span
                key={item.titleKey}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-6 bg-primary'
                    : 'w-2 bg-border'
                }`}
              />
            ))}
          </div>

          <div className="flex gap-2.5 pt-1">
            {!isFirst && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                {t('common.back')}
              </Button>
            )}
            <Button
              type="button"
              size="lg"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setStepIndex((i) => Math.min(TOUR_CARDS.length - 1, i + 1));
                }
              }}
              className="flex-1"
            >
              {isLast ? t('common.done') : t('common.next')}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
