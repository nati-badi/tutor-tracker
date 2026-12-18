import { useRegisterSW } from 'virtual:pwa-register/react';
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
      className="bg-[#FEF3C7] text-[#92400E] border-b border-[#F59E0B]/40 px-4 py-3"
    >
      <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
        <p className="text-[16px] font-bold leading-snug">
          {t('pwa.newVersionReady')}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="min-h-[48px] px-4 rounded-xl bg-[#1F3A3D] text-white text-[16px] font-semibold cursor-pointer"
          >
            {t('pwa.reload')}
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label={t('pwa.closeNotice')}
            className="min-h-[48px] min-w-[44px] px-2 rounded-xl border border-[#92400E]/30 text-[#92400E] text-[14px] font-semibold cursor-pointer"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
