import { useEffect, useState } from 'react';
import { Check, Loader2, Megaphone, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';
import { fetchAnnouncement, publishAnnouncement } from '@/lib/announcementApi';

/** Owner-only card to compose and publish the visitor pop-up announcement. */
export function AnnouncementAdminCard() {
  const { t } = useI18n();
  const [announcementId, setAnnouncementId] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [ctaText, setCtaText] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchAnnouncement()
      .then((remote) => {
        if (!alive || !remote) return;
        setAnnouncementId(remote.id || '');
        setEnabled(Boolean(remote.enabled));
        setTitle(remote.title || '');
        setBody(remote.body || '');
        setImageUrl(remote.imageUrl || '');
        setCtaText(remote.ctaText || '');
        setCtaUrl(remote.ctaUrl || '');
      })
      .catch(() => {
        /* leave the form empty when the announcement cannot be loaded */
      });
    return () => {
      alive = false;
    };
  }, []);

  const onPublish = async () => {
    setSaving(true);
    const result = await publishAnnouncement({
      id: announcementId || `ann_${Date.now().toString(36)}`,
      enabled,
      title: title.trim(),
      body: body.trim(),
      imageUrl: imageUrl.trim(),
      ctaText: ctaText.trim(),
      ctaUrl: ctaUrl.trim(),
      updatedAt: new Date().toISOString(),
    });
    setSaving(false);
    if (result.ok) {
      if (result.announcement?.id) setAnnouncementId(result.announcement.id);
      toast.success(t('announcement.saved'));
    } else {
      toast.error(t('announcement.saveError', { reason: result.error ?? 'network_error' }));
    }
  };

  const previewTitle = title.trim();
  const previewBody = body.trim();
  const previewImage = imageUrl.trim();
  const previewCta = ctaText.trim();

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <Megaphone className="h-4 w-4 text-primary" strokeWidth={1.9} />
        <h2 className="text-[15px] font-semibold text-foreground">{t('announcement.settingsTitle')}</h2>
      </div>
      <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
        {t('announcement.settingsDesc')}
      </p>

      <button
        type="button"
        id="ann-enabled"
        role="switch"
        aria-checked={enabled}
        onClick={() => setEnabled((prev) => !prev)}
        className={cn(
          'mt-4 flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-start transition-colors',
          enabled ? 'border-primary/50 bg-primary/5' : 'border-border hover:bg-secondary/50',
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5 text-[13px] font-medium text-foreground">
          <span
            aria-hidden
            className={cn(
              'grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors',
              enabled
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-transparent',
            )}
          >
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
          <span className="min-w-0">{t('announcement.enabledLabel')}</span>
        </span>
        <span
          aria-hidden
          className={cn(
            'relative inline-block h-6 w-11 shrink-0 rounded-full transition-colors',
            enabled ? 'bg-primary' : 'bg-muted',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-200',
              enabled ? 'end-0.5' : 'start-0.5',
            )}
          />
        </span>
      </button>

      <div className="mt-4 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="ann-title" className="text-[13px] text-muted-foreground">
            {t('announcement.titleLabel')}
          </Label>
          <Input
            id="ann-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t('announcement.titlePlaceholder')}
            className="h-11 rounded-xl"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="ann-body" className="text-[13px] text-muted-foreground">
            {t('announcement.bodyLabel')}
          </Label>
          <Textarea
            id="ann-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={t('announcement.bodyPlaceholder')}
            rows={4}
            className="rounded-xl bg-background text-sm"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="ann-image" className="text-[13px] text-muted-foreground">
            {t('announcement.imageUrlLabel')}
          </Label>
          <Input
            id="ann-image"
            type="url"
            dir="ltr"
            value={imageUrl}
            onChange={(event) => setImageUrl(event.target.value)}
            placeholder={t('announcement.imageUrlPlaceholder')}
            className="h-11 rounded-xl"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="ann-cta-text" className="text-[13px] text-muted-foreground">
              {t('announcement.ctaTextLabel')}
            </Label>
            <Input
              id="ann-cta-text"
              value={ctaText}
              onChange={(event) => setCtaText(event.target.value)}
              placeholder={t('announcement.ctaTextPlaceholder')}
              className="h-11 rounded-xl"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ann-cta-url" className="text-[13px] text-muted-foreground">
              {t('announcement.ctaUrlLabel')}
            </Label>
            <Input
              id="ann-cta-url"
              type="url"
              dir="ltr"
              value={ctaUrl}
              onChange={(event) => setCtaUrl(event.target.value)}
              placeholder={t('announcement.ctaUrlPlaceholder')}
              className="h-11 rounded-xl"
            />
          </div>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-dashed border-border bg-secondary/30 p-3">
        <p className="mb-2 text-[11.5px] font-semibold text-muted-foreground">
          {t('announcement.preview')}
        </p>
        {previewTitle || previewBody || previewImage ? (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {previewImage && (
              <img src={previewImage} alt="" className="h-32 w-full object-cover" loading="lazy" />
            )}
            <div className="p-3">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                <Megaphone className="h-3 w-3" strokeWidth={1.9} />
                {t('announcement.popupBadge')}
              </span>
              {previewTitle && (
                <p className="mt-1.5 text-[14px] font-semibold text-foreground">{previewTitle}</p>
              )}
              {previewBody && (
                <p className="mt-1 whitespace-pre-line text-[12px] leading-5 text-muted-foreground">
                  {previewBody}
                </p>
              )}
              {previewCta && (
                <span className="mt-3 inline-flex h-8 items-center rounded-lg bg-primary px-3 text-[12px] font-semibold text-primary-foreground">
                  {previewCta}
                </span>
              )}
            </div>
          </div>
        ) : (
          <p className="rounded-xl bg-card px-3 py-6 text-center text-[12px] text-muted-foreground">
            {t('announcement.emptyPreview')}
          </p>
        )}
      </div>

      <Button
        onClick={onPublish}
        disabled={saving}
        className="mt-4 h-11 gap-2 rounded-xl px-5 text-[13px] font-semibold"
      >
        {saving ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} />
        ) : (
          <Send className="h-4 w-4" strokeWidth={1.8} />
        )}
        {saving ? t('announcement.saving') : t('announcement.save')}
      </Button>
    </section>
  );
}
