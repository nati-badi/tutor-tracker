import type * as React from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ListRowProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  value?: React.ReactNode;
  onClick?: () => void;
  tone?: 'default' | 'danger';
  showChevron?: boolean;
  className?: string;
  'aria-label'?: string;
  'data-testid'?: string;
}

export function ListRow({
  icon,
  title,
  value,
  onClick,
  tone = 'default',
  showChevron = Boolean(onClick),
  className,
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
}: ListRowProps) {
  const isDanger = tone === 'danger';
  const baseClass = cn(
    'w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors motion-reduce:transition-none',
    onClick &&
      (isDanger
        ? 'cursor-pointer hover:bg-due-bg/55 active:bg-due-bg/80'
        : 'cursor-pointer hover:bg-secondary/60 active:bg-secondary/85'),
    className,
  );

  const content = (
    <>
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {icon && (
          <div
            className={cn(
              'w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0',
              isDanger
                ? 'bg-due-bg text-due-fg'
                : 'bg-primary/10 text-primary dark:text-foreground',
            )}
          >
            {icon}
          </div>
        )}
        <span
          className={cn(
            'text-[0.9375rem] font-semibold leading-snug break-words',
            isDanger ? 'text-due-fg' : 'text-foreground',
          )}
        >
          {title}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 max-w-[48%]">
        {value != null && value !== '' && (
          <span
            className={cn(
              'text-[0.8125rem] leading-snug break-words text-right',
              isDanger ? 'text-due-fg/80' : 'text-muted-foreground',
            )}
          >
            {value}
          </span>
        )}
        {showChevron && (
          <ChevronRight
            className={cn(
              'w-4 h-4 shrink-0',
              isDanger ? 'text-due-fg/75' : 'text-muted-foreground',
            )}
          />
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        data-testid={dataTestId}
        className={baseClass}
      >
        {content}
      </button>
    );
  }

  return (
    <div aria-label={ariaLabel} data-testid={dataTestId} className={baseClass}>
      {content}
    </div>
  );
}
