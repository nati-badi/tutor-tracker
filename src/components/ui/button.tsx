import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-normal text-center leading-snug rounded-[20px] text-[0.9375rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-sm hover:bg-primary/92 active:opacity-90',
        accent:
          'bg-accent text-accent-foreground shadow-sm hover:bg-accent/92 active:opacity-90',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary/80 active:opacity-90',
        outline:
          'border border-border bg-white/65 dark:bg-white/[0.06] text-foreground hover:bg-white/85 dark:hover:bg-white/[0.11]',
        ghost:
          'text-foreground hover:bg-secondary/70 active:bg-secondary',
        destructive:
          'bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90',
        destructiveSoft:
          'bg-due-bg text-due-fg hover:opacity-90',
      },
      size: {
        default: 'min-h-[48px] px-5 py-2.5',
        lg: 'min-h-[54px] px-6 py-3 text-base',
        sm: 'min-h-[48px] px-3.5 py-2 text-sm',
        icon: 'min-h-[48px] min-w-[48px] p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
