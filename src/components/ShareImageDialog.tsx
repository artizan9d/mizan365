import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { downloadBlob, renderShareCard, shareCard, type ShareCardOptions } from '@/lib/shareImage';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: ShareCardOptions;
  filename: string;
  shareText?: string;
}

export function ShareImageDialog({ open, onOpenChange, options, filename, shareText }: Props) {
  const [preview, setPreview] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setBusy(true);
    setPreview(null);
    setBlob(null);

    renderShareCard(options)
      .then((result) => {
        if (cancelled) return;
        setBlob(result);
        setPreview(URL.createObjectURL(result));
      })
      .catch(() => {
        if (!cancelled) toast.error('تعذّر إنشاء الصورة، حاول مرة أخرى');
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });

    return () => {
      cancelled = true;
    };
    // options is a fresh object per render; the dialog only re-renders on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  if (!open) return null;

  const handleDownload = () => {
    if (!blob) return;
    downloadBlob(blob, filename);
    toast.success('تم حفظ الصورة على جهازك');
  };

  const handleShare = async () => {
    if (!blob) return;
    const result = await shareCard(blob, filename, shareText ?? 'من تطبيق ميزان');
    if (result === 'unsupported') {
      downloadBlob(blob, filename);
      toast.success('جهازك لا يدعم المشاركة المباشرة — حُفظت الصورة');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="مشاركة كصورة"
      onClick={(event) => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-[15px] font-semibold text-foreground">مشاركة كصورة</h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="grid h-9 w-9 place-items-center rounded-full border border-border bg-secondary text-muted-foreground transition-colors hover:bg-foreground hover:text-background focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" strokeWidth={2.2} />
            <span className="sr-only">إغلاق</span>
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto bg-secondary/40 p-4">
          {preview ? (
            <img
              src={preview}
              alt="معاينة بطاقة المشاركة"
              className="mx-auto w-full rounded-2xl border border-border shadow-sm"
            />
          ) : (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-border text-[13px] text-muted-foreground">
              {busy ? 'جارٍ تجهيز الصورة...' : 'لا معاينة متاحة'}
            </div>
          )}
        </div>

        <div className="space-y-2 p-4">
          <Button
            onClick={handleDownload}
            disabled={!blob}
            className={cn('h-11 w-full gap-2 rounded-xl text-sm font-semibold')}
          >
            <Download className="h-4 w-4" strokeWidth={2.1} />
            حفظ الصورة (PNG)
          </Button>
          <Button
            onClick={handleShare}
            disabled={!blob}
            variant="outline"
            className="h-11 w-full gap-2 rounded-xl text-sm font-semibold"
          >
            <Share2 className="h-4 w-4" strokeWidth={2.1} />
            مشاركة عبر التطبيقات
          </Button>
          <p className="pt-1 text-center text-[11px] text-muted-foreground">
            صورة عالية الدقة تحمل شعار «ميزان» — جاهزة للمشاركة أو الحفظ.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}