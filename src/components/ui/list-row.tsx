import type * as React from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ListRowProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  value?: React.ReactNode;
  onClick?: () => void;
  tone?: 'default' | 'danger';
  selected?: boolean;
  showChevron?: boolean;
  role?: React.AriaRole;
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
  selected = false,
  showChevron = Boolean(onClick) && !selected,
  role,
  className,
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
}: ListRowProps) {
  const isDanger = tone === 'danger';
  // Text color + weight + trailing checkmark communicate selection;
  // never apply hover/active background fill boxes on touch list rows.
  const baseClass = cn(
    'w-full min-h-[56px] px-0 py-3.5 flex items-center justify-between gap-3 text-left press-feedback',
    onClick && 'cursor-pointer',
    className,
  );

  const content = (
    <>
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {icon && (
          <div
            className={cn(
              'w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0',
              isDanger
                ? 'bg-due-bg text-due-fg'
                : 'bg-surface-subtle text-accent-text',
            )}
          >
            {icon}
          </div>
        )}
        <span
          className={cn(
            'text-[0.9375rem] leading-snug break-words',
            isDanger
              ? 'font-semibold text-due-fg'
              : selected
                ? 'font-bold text-accent-text'
                : 'font-semibold text-foreground',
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
              isDanger
                ? 'text-due-fg/80'
                : selected
                  ? 'text-accent-text font-semibold'
                  : 'text-muted-foreground',
            )}
          >
            {value}
          </span>
        )}
        {selected && (
          <Check
            className="w-4 h-4 shrink-0 text-accent-text"
            strokeWidth={2.2}
            aria-hidden="true"
          />
        )}
        {showChevron && (
          <ChevronRight
            className={cn(
              'w-4 h-4 shrink-0',
              isDanger ? 'text-due-fg/75' : 'text-muted-foreground',
            )}
            strokeWidth={2}
          />
        )}
      </div>
    </>
  );

  if (onClick) {
    const ariaState =
      role === 'radio' || role === 'menuitemradio'
        ? { 'aria-checked': selected }
        : { 'aria-pressed': selected || undefined };

    return (
      <button
        type="button"
        role={role}
        onClick={onClick}
        aria-label={ariaLabel}
        {...ariaState}
        data-testid={dataTestId}
        className={baseClass}
      >
        {content}
      </button>
    );
  }

  return (
    <div role={role} aria-label={ariaLabel} data-testid={dataTestId} className={baseClass}>
      {content}
    </div>
  );
}
