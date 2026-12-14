import { useEffect, useState } from 'react';
import { ExternalLink, Megaphone, X } from 'lucide-react';
import { fetchAnnouncement, type SiteAnnouncement } from '@/lib/announcementApi';
import { useI18n } from '@/i18n';

/** localStorage key holding the id of the last announcement the visitor dismissed. */
export const ANNOUNCEMENT_DISMISSED_KEY = 'mizan.announcement.dismissed.v1';

/**
 * Fetches the active pop-up announcement and shows it once per announcement id
 * for every visitor (no sign-in required).
 */
export function AnnouncementPopup() {
  const { t } = useI18n();
  const [announcement, setAnnouncement] = useState<SiteAnnouncement | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAnnouncement()
      .then((data) => {
        if (!alive || !data || !data.enabled || !data.title?.trim()) return;
        let dismissed: string | null = null;
        try {
          dismissed = window.localStorage.getItem(ANNOUNCEMENT_DISMISSED_KEY);
        } catch {
          /* storage unavailable: show it */
        }
        if (dismissed && dismissed === data.id) return;
        setAnnouncement(data);
      })
      .catch(() => {
        /* announcements are best-effort */
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!announcement) return null;

  const close = () => {
    try {
      window.localStorage.setItem(ANNOUNCEMENT_DISMISSED_KEY, announcement.id);
    } catch {
      /* ignore */
    }
    setAnnouncement(null);
  };

  const imageUrl = announcement.imageUrl?.trim();
  const ctaUrl = announcement.ctaUrl?.trim();
  const ctaText = announcement.ctaText?.trim();
  const external = /^https?:\/\//i.test(ctaUrl || '');

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={announcement.title}
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-[0_30px_70px_-30px_rgba(4,28,21,0.7)]">
        <button
          type="button"
          onClick={close}
          aria-label={t('announcement.popupClose')}
          className="absolute end-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full border border-border bg-background/90 text-muted-foreground shadow-sm transition-colors hover:bg-foreground hover:text-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <X className="h-4 w-4" strokeWidth={2.2} />
        </button>

        {imageUrl && (
          <img src={imageUrl} alt="" className="h-44 w-full object-cover" loading="lazy" />
        )}

        <div className="p-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
            <Megaphone className="h-3.5 w-3.5" strokeWidth={1.9} />
            {t('announcement.popupBadge')}
          </span>
          <h2 className="mt-2.5 text-[18px] font-semibold leading-7 text-foreground">
            {announcement.title}
          </h2>
          {announcement.body?.trim() && (
            <p className="mt-2 whitespace-pre-line text-[13px] leading-6 text-muted-foreground">
              {announcement.body}
            </p>
          )}

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            {ctaUrl && ctaText && (
              <a
                href={ctaUrl}
                {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                onClick={close}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                {ctaText}
                {external && <ExternalLink className="h-4 w-4 shrink-0" strokeWidth={1.9} />}
              </a>
            )}
            <button
              type="button"
              onClick={close}
              className="h-11 rounded-xl border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
            >
              {t('announcement.popupClose')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
