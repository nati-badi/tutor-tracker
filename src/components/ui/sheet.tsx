import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useBackButton } from '@/lib/useBackHandler';
import { useSheetSwipeDismiss } from '@/lib/useSheetSwipeDismiss';
import { cn } from '@/lib/utils';

const SheetDismissContext = React.createContext<(() => void) | null>(null);

function Sheet({
  open,
  onOpenChange,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Root>) {
  const dismiss = React.useCallback(() => {
    onOpenChange?.(false);
  }, [onOpenChange]);

  useBackButton(Boolean(open), dismiss);

  return (
    <SheetDismissContext.Provider value={dismiss}>
      <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} {...props} />
    </SheetDismissContext.Provider>
  );
}
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;
const SheetPortal = DialogPrimitive.Portal;

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn('fixed inset-0 z-50 bg-overlay backdrop-blur-[6px]', className)}
    {...props}
  />
));
SheetOverlay.displayName = DialogPrimitive.Overlay.displayName;

const SheetContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, onClickCapture: userOnClickCapture, ...props }, ref) => {
  const dismiss = React.useContext(SheetDismissContext);
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const overlayRef = React.useRef<HTMLDivElement | null>(null);

  const setMergedRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      contentRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  const { onClickCapture: swipeClickCapture } = useSheetSwipeDismiss({
    sheetRef: contentRef,
    backdropRef: overlayRef,
    onDismiss: dismiss,
  });

  function handleClickCapture(e: React.MouseEvent<HTMLDivElement>) {
    swipeClickCapture(e);
    userOnClickCapture?.(e);
  }

  return (
    <SheetPortal>
      <SheetOverlay ref={overlayRef} />
      <DialogPrimitive.Content
        ref={setMergedRef}
        onClickCapture={handleClickCapture}
        className={cn(
          'glass-sheet sheet-spring-in safe-bottom-sheet fixed inset-x-0 bottom-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 z-50 w-full sm:max-w-lg rounded-t-[20px] sm:rounded-[20px] p-5 text-foreground max-h-[90dvh] overflow-y-auto focus:outline-none',
          className,
        )}
        {...props}
      >
        <div
          data-sheet-grabber="true"
          className="mx-auto -mt-1 mb-3.5 flex h-5 w-16 items-center justify-center touch-none cursor-grab active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-[38px] rounded-full bg-border" />
        </div>
        {children}
      </DialogPrimitive.Content>
    </SheetPortal>
  );
});
SheetContent.displayName = DialogPrimitive.Content.displayName;

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      'text-[1.1875rem] font-bold leading-tight text-foreground break-words',
      className,
    )}
    {...props}
  />
));
SheetTitle.displayName = DialogPrimitive.Title.displayName;

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-[0.8125rem] text-muted-foreground', className)}
    {...props}
  />
));
SheetDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetDescription,
};
