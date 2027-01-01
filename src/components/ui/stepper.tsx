import { useRef, useState } from 'react';
import type * as React from 'react';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n';
import { useDepthBackHandler } from '@/lib/useBackHandler';
import { cn } from '@/lib/utils';

export interface StepperProps {
  title: React.ReactNode;
  stepIndex: number;
  totalSteps: number;
  stepLabel?: React.ReactNode;
  onBack: () => void;
  onNext?: () => void | Promise<void>;
  backLabel?: string;
  nextLabel?: string;
  nextDisabled?: boolean;
  nextLoading?: boolean;
  hideBack?: boolean;
  hideNext?: boolean;
  footerExtra?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  'data-testid'?: string;
}

export function Stepper({
  title,
  stepIndex,
  totalSteps,
  stepLabel,
  onBack,
  onNext,
  backLabel,
  nextLabel,
  nextDisabled = false,
  nextLoading = false,
  hideBack = false,
  hideNext = false,
  footerExtra,
  children,
  className,
  'data-testid': dataTestId,
}: StepperProps) {
  const { t } = useI18n();
  const [internalLoading, setInternalLoading] = useState(false);
  const submittingRef = useRef(false);
  const isLoading = nextLoading || internalLoading;
  const resolvedBackLabel = backLabel ?? t('common.back');
  const resolvedNextLabel =
    nextLabel ?? (isLoading ? t('common.saving') : t('common.next'));

  useDepthBackHandler(stepIndex + 1, onBack);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!onNext || nextDisabled || isLoading || submittingRef.current) return;
    submittingRef.current = true;
    setInternalLoading(true);
    try {
      await onNext();
    } finally {
      submittingRef.current = false;
      setInternalLoading(false);
    }
  }

  const content = (
    <div data-testid={dataTestId} className={cn('space-y-5 pb-12', className)}>
      <div className="space-y-2.5">
        <div className="flex items-center gap-1">
          {!hideBack && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onBack}
              aria-label={resolvedBackLabel}
              title={resolvedBackLabel}
              className="rounded-full -ml-3 shrink-0 text-accent-text"
            >
              <ChevronLeft className="w-6 h-6" strokeWidth={2.2} aria-hidden="true" />
            </Button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold text-foreground leading-tight break-words">
              {title}
            </h2>
            <p className="text-[0.8125rem] text-muted-foreground mt-0.5">
              {t('common.stepOf', {
                current: stepIndex + 1,
                total: totalSteps,
              })}
              {stepLabel ? ` · ${stepLabel}` : ''}
            </p>
          </div>
        </div>

        {/* Step progress bars */}
        <div className="flex gap-1.5" aria-hidden="true">
          {Array.from({ length: totalSteps }, (_, idx) => (
            <div
              key={idx}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors motion-reduce:transition-none',
                idx <= stepIndex ? 'bg-primary' : 'bg-secondary',
              )}
            />
          ))}
        </div>
      </div>

      {children}

      {footerExtra}

      {(!hideBack || !hideNext) && (
        <div
          className={cn(
            'grid gap-2.5',
            !hideBack && !hideNext ? 'grid-cols-2' : 'grid-cols-1',
          )}
        >
          {!hideBack && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={isLoading}
              onClick={onBack}
              className="min-h-[54px] text-base"
            >
              {resolvedBackLabel}
            </Button>
          )}
          {!hideNext && (
            <Button
              type={onNext ? 'submit' : 'button'}
              size="lg"
              disabled={nextDisabled || isLoading}
              className="min-h-[54px] text-base"
            >
              {resolvedNextLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );

  if (onNext) {
    return <form onSubmit={handleSubmit}>{content}</form>;
  }

  return content;
}
