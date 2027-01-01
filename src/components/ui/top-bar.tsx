import type * as React from 'react';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SubViewTopBarProps {
  title: React.ReactNode;
  onBack: () => void;
  backLabel: string;
  rightAction?: React.ReactNode;
  className?: string;
}

/**
 * Consistent sticky sub-view TopBar:
 * Left back chevron (44px+ tap target), centered title, right contextual actions.
 */
export function SubViewTopBar({
  title,
  onBack,
  backLabel,
  rightAction,
  className,
}: SubViewTopBarProps) {
  return (
    <div
      className={cn(
        'sticky top-0 z-20 -mx-4 px-2 safe-top top-bar-sticky',
        className,
      )}
    >
      <div className="min-h-[60px] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
          className="min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-accent-text press-feedback cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-6 h-6" strokeWidth={2.2} aria-hidden="true" />
          <span className="sr-only">{backLabel}</span>
        </button>

        <h2 className="text-[1.0625rem] font-bold text-foreground leading-tight text-center truncate min-w-0 flex-1">
          {title}
        </h2>

        <div className="min-w-[44px] min-h-[44px] flex items-center justify-end shrink-0">
          {rightAction}
        </div>
      </div>
    </div>
  );
}
