import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { platformApi, type AdSlot } from '@/lib/platform';

/** Renders an owner-controlled ad slot; nothing appears until it is activated. */
export function AdSlotBanner({
  placement,
  className,
}: {
  placement: string;
  className?: string;
}) {
  const [slot, setSlot] = useState<AdSlot | null>(null);

  useEffect(() => {
    let cancelled = false;
    platformApi
      .publicAds()
      .then((slots) => {
        if (cancelled) return;
        setSlot(slots.find((item) => item.placement === placement && item.active) ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [placement]);

  if (!slot) return null;

  const hasHtml = Boolean(slot.html_code?.trim());
  const hasContent = Boolean(slot.content?.trim() || slot.title?.trim());
  if (!hasHtml && !hasContent) return null;

  return (
    <aside
      className={cn(
        'rounded-2xl border border-dashed border-border bg-secondary/40 p-4',
        className,
      )}
      aria-label="إعلان"
    >
      <p className="mb-2 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
        إعلان
      </p>
      {hasHtml ? (
        <div
          className="overflow-hidden text-[13px] leading-7 text-foreground"
          dangerouslySetInnerHTML={{ __html: slot.html_code ?? '' }}
        />
      ) : (
        <div className="space-y-1">
          {slot.title && <p className="text-[14px] font-semibold text-foreground">{slot.title}</p>}
          {slot.content && (
            <p className="text-[12.5px] leading-7 text-muted-foreground">{slot.content}</p>
          )}
          {slot.link_url && (
            <a
              href={slot.link_url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-block text-[12.5px] font-medium text-primary underline underline-offset-4"
            >
              معرفة المزيد
            </a>
          )}
        </div>
      )}
    </aside>
  );
}