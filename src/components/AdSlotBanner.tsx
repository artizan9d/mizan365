import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';
import { platformApi, type AdSlot } from '@/lib/platform';

/** True when today falls inside the optional start/end window. */
function isWithinWindow(slot: AdSlot): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (slot.start_date && today < slot.start_date.slice(0, 10)) return false;
  if (slot.end_date && today > slot.end_date.slice(0, 10)) return false;
  return true;
}

/**
 * The ad body may live under any of these fields depending on how it was
 * published, so read them all in order. A text-only ad (no image, no HTML)
 * must still render its text.
 */
function adText(slot: AdSlot): string {
  return (slot.description ?? slot.text ?? slot.body ?? slot.content ?? '').trim();
}

/** Renders an owner-controlled ad slot; nothing appears until it is activated. */
export function AdSlotBanner({
  placement,
  className,
}: {
  placement: string;
  className?: string;
}) {
  const { t } = useI18n();
  const [slot, setSlot] = useState<AdSlot | null>(null);

  useEffect(() => {
    let cancelled = false;
    platformApi
      .publicAds()
      .then((slots) => {
        if (cancelled) return;
        const list = Array.isArray(slots) ? slots : [];
        setSlot(
          list.find(
            (item) => item.placement === placement && item.active && isWithinWindow(item),
          ) ?? null,
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [placement]);

  if (!slot) return null;

  const text = adText(slot);
  const hasHtml = Boolean(slot.html_code?.trim());
  const hasImage = Boolean(slot.image_url?.trim());
  // The text is what must survive: an ad with only body text is valid.
  const hasContent = Boolean(text || slot.title?.trim());
  if (!hasHtml && !hasImage && !hasContent) return null;

  const body = hasHtml ? (
    <div
      className="overflow-hidden text-[13px] leading-7 text-foreground"
      dangerouslySetInnerHTML={{ __html: slot.html_code ?? '' }}
    />
  ) : (
    <div className="space-y-2">
      {hasImage && (
        <a href={slot.link_url ?? undefined} target="_blank" rel="noreferrer noopener">
          <img
            src={slot.image_url ?? ''}
            alt={slot.title ?? t('common.ad')}
            loading="lazy"
            className="w-full rounded-xl object-cover"
          />
        </a>
      )}
      {slot.title && <p className="text-[14px] font-semibold text-foreground">{slot.title}</p>}
      {text && <p className="text-[12.5px] leading-7 text-muted-foreground">{text}</p>}
      {slot.link_url && (
        <a
          href={slot.link_url}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-block text-[12.5px] font-medium text-primary underline underline-offset-4"
        >
          {t('common.learnMore')}
        </a>
      )}
    </div>
  );

  return (
    <aside
      className={cn(
        'rounded-2xl border border-dashed border-border bg-secondary/40 p-4',
        className,
      )}
      aria-label={t('common.ad')}
    >
      <p className="mb-2 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
        {t('common.ad')}
      </p>
      {body}
    </aside>
  );
}
