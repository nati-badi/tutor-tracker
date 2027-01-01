import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-[9px] py-[3px] text-[0.65rem] font-bold uppercase tracking-[0.07em] leading-tight',
  {
    variants: {
      variant: {
        default: 'badge-frosted-accent',
        paid: 'bg-paid-bg text-paid-fg',
        money: 'bg-money-bg text-money-fg',
        due: 'bg-due-bg text-due-fg',
        muted: 'bg-surface-subtle text-text-muted',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
