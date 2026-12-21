import { useRef, useState } from 'react';
import type * as React from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

export interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
  onSave?: () => void | Promise<void>;
  saveLabel?: string;
  cancelLabel?: string;
  saveDisabled?: boolean;
  saving?: boolean;
  showFooter?: boolean;
  ariaLabel?: string;
  className?: string;
  'data-testid'?: string;
}

export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  headerExtra,
  children,
  onSave,
  saveLabel,
  cancelLabel,
  saveDisabled = false,
  saving = false,
  showFooter = Boolean(onSave),
  ariaLabel,
  className,
  'data-testid': dataTestId,
}: BottomSheetProps) {
  const { t } = useI18n();
  const [internalSaving, setInternalSaving] = useState(false);
  const savingRef = useRef(false);
  const isSaving = saving || internalSaving;
  const resolvedSaveLabel =
    saveLabel ?? (isSaving ? t('common.saving') : t('common.save'));
  const resolvedCancelLabel = cancelLabel ?? t('common.cancel');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!onSave || saveDisabled || isSaving || savingRef.current) return;
    savingRef.current = true;
    setInternalSaving(true);
    try {
      await onSave();
    } finally {
      savingRef.current = false;
      setInternalSaving(false);
    }
  }

  const body = (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <SheetTitle>{title}</SheetTitle>
            {headerExtra}
          </div>
          {description ? (
            <SheetDescription className="mt-0.5">{description}</SheetDescription>
          ) : (
            <SheetDescription className="sr-only">
              {typeof title === 'string' ? title : ariaLabel ?? ''}
            </SheetDescription>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onOpenChange(false)}
          aria-label={t('common.close')}
          title={t('common.close')}
          className="rounded-full -mr-1 -mt-1 shrink-0"
        >
          <X className="w-5 h-5" />
        </Button>
      </div>

      {children}

      {showFooter && (
        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={isSaving}
            onClick={() => onOpenChange(false)}
          >
            {resolvedCancelLabel}
          </Button>
          <Button
            type={onSave ? 'submit' : 'button'}
            size="lg"
            disabled={saveDisabled || isSaving}
          >
            {resolvedSaveLabel}
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        aria-label={ariaLabel ?? (typeof title === 'string' ? title : undefined)}
        data-testid={dataTestId}
        className={cn(className)}
      >
        {onSave ? <form onSubmit={handleSubmit}>{body}</form> : body}
      </SheetContent>
    </Sheet>
  );
}
