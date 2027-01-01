import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, RefreshCw } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/button';
import { useI18n } from '../i18n';

export function PwaUpdateBanner() {
  const { t } = useI18n();
  const [reloading, setReloading] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration ?? null;
    },
  });

  // Check for app updates when returning to the foreground while online.
  useEffect(() => {
    function checkForUpdate() {
      if (document.hidden || !navigator.onLine) return;
      void registrationRef.current?.update().catch(() => {});
    }

    document.addEventListener('visibilitychange', checkForUpdate);
    window.addEventListener('online', checkForUpdate);
    return () => {
      document.removeEventListener('visibilitychange', checkForUpdate);
      window.removeEventListener('online', checkForUpdate);
    };
  }, []);

  if (!needRefresh) {
    return null;
  }

  async function handleReload() {
    if (reloading) return;
    setReloading(true);
    try {
      await updateServiceWorker(true);
    } catch {
      window.location.reload();
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-50 px-4 pt-3 pb-1"
    >
      <div className="max-w-lg mx-auto rounded-[20px] bg-money-bg text-money-fg shadow-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[0.9375rem] font-bold leading-snug break-words">
          {t('pwa.newVersionReady')}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            disabled={reloading}
            onClick={() => void handleReload()}
            className="px-4"
          >
            <RefreshCw className={`w-4 h-4 ${reloading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{reloading ? t('pwa.reloading') : t('pwa.reload')}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={reloading}
            onClick={() => setNeedRefresh(false)}
            aria-label={t('pwa.closeNotice')}
            title={t('pwa.closeNotice')}
            className="text-money-fg hover-surface-subtle"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={2.2} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
