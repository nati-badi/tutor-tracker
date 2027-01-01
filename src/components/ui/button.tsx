import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-normal text-center leading-snug rounded-[12px] text-[0.9375rem] font-semibold press-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-sm hover:opacity-95',
        accent: 'bg-primary text-primary-foreground shadow-sm hover:opacity-95',
        secondary:
          'bg-surface-subtle text-foreground hover-surface-subtle',
        outline:
          'bg-surface-subtle/85 text-foreground hover-surface-subtle',
        ghost: 'text-foreground hover-surface-subtle',
        destructive:
          'bg-destructive text-destructive-foreground shadow-sm',
        destructiveSoft: 'bg-due-bg text-due-fg hover-danger-soft',
      },
      size: {
        default: 'min-h-[48px] px-5 py-2.5',
        lg: 'min-h-[54px] px-6 py-3 text-base',
        sm: 'min-h-[44px] px-3.5 py-2 text-sm',
        icon: 'min-h-[44px] min-w-[44px] p-0',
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
