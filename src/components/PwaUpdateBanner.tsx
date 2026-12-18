import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/button';
import { useI18n } from '../i18n';

export function PwaUpdateBanner() {
  const { t } = useI18n();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="px-4 pt-2"
    >
      <div className="max-w-lg mx-auto rounded-[20px] bg-money-bg text-money-fg px-4 py-3 flex items-center justify-between gap-3">
        <p className="text-[15px] font-bold leading-snug">
          {t('pwa.newVersionReady')}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={() => void updateServiceWorker(true)}
            className="px-4"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{t('pwa.reload')}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setNeedRefresh(false)}
            aria-label={t('pwa.closeNotice')}
            className="text-money-fg hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
