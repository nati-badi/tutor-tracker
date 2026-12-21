import { Children, useId, useState } from 'react';
import type * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

export const MIN_MORE_EXPANDER_ITEMS = 3;

export function countMoreExpanderItems(children: React.ReactNode): number {
  return Children.toArray(children).filter(
    (child) => !(typeof child === 'string' && child.trim() === ''),
  ).length;
}

export interface MoreExpanderProps {
  title?: React.ReactNode;
  value?: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  variant?: 'card' | 'subtle';
  children: React.ReactNode;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
  'data-testid'?: string;
}

export function MoreExpander({
  title,
  value,
  badge,
  icon,
  open,
  defaultOpen = false,
  onOpenChange,
  variant = 'card',
  children,
  className,
  headerClassName,
  contentClassName,
  'data-testid': dataTestId,
}: MoreExpanderProps) {
  const { t } = useI18n();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : uncontrolledOpen;
  const panelId = useId();
  const resolvedTitle = title ?? t('common.more');
  const itemCount = countMoreExpanderItems(children);

  if (import.meta.env.DEV && itemCount < MIN_MORE_EXPANDER_ITEMS) {
    console.warn(
      `MoreExpander must hide at least ${MIN_MORE_EXPANDER_ITEMS} fields or actions (received ${itemCount}). Show 1 or 2 items directly on the screen instead.`,
    );
  }

  function handleToggle() {
    const next = !isOpen;
    if (!isControlled) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  }

  return (
    <div
      data-testid={dataTestId}
      data-more-expander="true"
      data-item-count={itemCount}
      data-state={isOpen ? 'open' : 'closed'}
      className={cn(
        variant === 'card'
          ? 'glass-card rounded-[20px] overflow-hidden'
          : 'rounded-[18px] bg-secondary/45 border border-border/60 overflow-hidden',
        className,
      )}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={handleToggle}
        className={cn(
          'w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-secondary/50 active:bg-secondary/75 transition-colors motion-reduce:transition-none',
          headerClassName,
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1 flex-wrap">
          {icon && (
            <span className="shrink-0 text-primary dark:text-foreground">
              {icon}
            </span>
          )}
          <span className="text-[0.9375rem] font-bold text-foreground leading-snug break-words">
            {resolvedTitle}
          </span>
          {badge}
        </div>
        <div className="flex items-center gap-2 shrink-0 max-w-[50%]">
          {value != null && value !== '' && (
            <span className="text-[0.9375rem] font-bold text-foreground tabular-nums text-right break-words">
              {value}
            </span>
          )}
          <ChevronDown
            className={cn(
              'w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-150 motion-reduce:transition-none',
              isOpen && 'rotate-180',
            )}
          />
        </div>
      </button>

      <div
        id={panelId}
        data-state={isOpen ? 'open' : 'closed'}
        aria-hidden={!isOpen}
        className="expander-panel"
      >
        <div className={cn('expander-panel-inner', !isOpen && 'invisible')}>
          <div
            className={cn(
              'px-4 pb-4 pt-2 border-t border-border/70',
              contentClassName,
            )}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
