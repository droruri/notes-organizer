import { useTranslation } from 'react-i18next';
import { useOnline } from './useOnline';

/**
 * `docked` (signed in): on desktop the banner stays at the top beside the sidebar, and the panes
 * start below it. Its height there is `--banner-h`, set on `<body>` while a docked banner shows.
 */
export function OfflineBanner({ docked = false }: { docked?: boolean }) {
  const { t } = useTranslation();
  if (useOnline()) return null;
  return (
    <div
      role="status"
      data-docked-banner={docked ? '' : undefined}
      className={`border-b border-line bg-[color-mix(in_srgb,var(--marker)_40%,var(--bg))] px-4 py-2 text-sm ${docked ? 'lg:sticky lg:top-0 lg:z-10 lg:h-(--banner-h) lg:ps-68' : ''}`}
    >
      <p className="mx-auto flex max-w-3xl items-center gap-2">
        <span aria-hidden="true" className="size-2 rounded-full bg-warn" />
        {t(navigator.onLine ? 'offline.serverBanner' : 'offline.banner')}
      </p>
    </div>
  );
}
