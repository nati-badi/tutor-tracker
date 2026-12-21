import type * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { useI18n, type TranslationKey } from '@/i18n';
import { classifySaveError } from '@/logic/errorMessage';
import { cn } from '@/lib/utils';

export function getSaveErrorMessage(
  err: unknown,
  t: (key: TranslationKey) => string,
  fallbackKey: TranslationKey = 'error.saveFailed',
): string {
  const kind = classifySaveError(err);
  if (kind === 'storage_full') return t('error.storageFull');
  if (kind === 'permission_denied') return t('error.permissionDenied');
  return t(fallbackKey);
}

export interface FieldLabelProps {
  htmlFor?: string;
  children: React.ReactNode;
  required?: boolean;
  optional?: boolean;
  className?: string;
}

export function FieldLabel({
  htmlFor,
  children,
  required = false,
  optional = false,
  className,
}: FieldLabelProps) {
  const { t } = useI18n();
  const rawText = typeof children === 'string' ? children : '';
  const alreadySaysOptional =
    /\(optional\)/i.test(rawText) || /\(አማራጭ/.test(rawText);

  const Tag = htmlFor ? 'label' : 'div';

  return (
    <Tag
      {...(htmlFor ? { htmlFor } : {})}
      className={cn(
        'flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[0.9375rem] font-semibold text-foreground leading-snug',
        className,
      )}
    >
      <span className="min-w-0 break-words">
        {children}
        {required && (
          <span aria-hidden="true" className="text-due-fg ml-0.5">
            *
          </span>
        )}
      </span>
      {required && (
        <span className="text-xs font-medium text-muted-foreground shrink-0">
          {t('common.required')}
        </span>
      )}
      {optional && !alreadySaysOptional && (
        <span className="text-xs font-medium text-muted-foreground shrink-0">
          {t('common.optional')}
        </span>
      )}
    </Tag>
  );
}

export function FieldHint({
  children,
  id,
  className,
}: {
  children: React.ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <p
      id={id}
      className={cn(
        'text-xs text-muted-foreground leading-snug break-words',
        className,
      )}
    >
      {children}
    </p>
  );
}

export function FieldError({
  message,
  id,
  className,
}: {
  message?: string | null;
  id?: string;
  className?: string;
}) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className={cn(
        'flex items-start gap-1.5 text-xs font-semibold text-due-fg leading-snug break-words',
        className,
      )}
    >
      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export function SaveErrorBanner({
  message,
  className,
}: {
  message?: string | null;
  className?: string;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={cn(
        'rounded-[18px] bg-due-bg text-due-fg px-4 py-3 text-sm font-medium leading-snug flex items-start gap-2.5 break-words',
        className,
      )}
    >
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
