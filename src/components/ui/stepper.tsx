import { useRef, useState } from 'react';
import type * as React from 'react';
import { ArrowLeft } from 'lucide-react';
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
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[20px] font-bold text-foreground leading-tight truncate">
              {title}
            </h2>
            <p className="text-[13px] text-muted-foreground mt-0.5">
              {t('common.stepOf', {
                current: stepIndex + 1,
                total: totalSteps,
              })}
              {stepLabel ? ` · ${stepLabel}` : ''}
            </p>
          </div>
          {!hideBack && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onBack}
              className="shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{resolvedBackLabel}</span>
            </Button>
          )}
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
              className="min-h-[54px] text-[16px]"
            >
              {resolvedBackLabel}
            </Button>
          )}
          {!hideNext && (
            <Button
              type={onNext ? 'submit' : 'button'}
              size="lg"
              disabled={nextDisabled || isLoading}
              className="min-h-[54px] text-[16px]"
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
