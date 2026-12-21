import { useId, useState } from 'react';
import type * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ExpanderProps {
  title: React.ReactNode;
  badge?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
  'data-testid'?: string;
}

export function Expander({
  title,
  badge,
  open,
  defaultOpen = false,
  onOpenChange,
  children,
  className,
  headerClassName,
  contentClassName,
  'data-testid': dataTestId,
}: ExpanderProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : uncontrolledOpen;
  const panelId = useId();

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
      data-state={isOpen ? 'open' : 'closed'}
      className={cn('glass-card rounded-[20px] overflow-hidden', className)}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={handleToggle}
        className={cn(
          'w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-secondary/50 active:bg-secondary/75 transition-colors motion-reduce:transition-none',
          headerClassName,
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
          <span className="text-[0.9375rem] font-bold text-foreground leading-snug break-words">
            {title}
          </span>
          {badge}
        </div>
        <ChevronDown
          className={cn(
            'w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-150 motion-reduce:transition-none',
            isOpen && 'rotate-180',
          )}
        />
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
              'px-4 pb-4 pt-1 border-t border-border/70',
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
