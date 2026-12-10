import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Scale, X } from 'lucide-react';
import { AuthForm, type AuthMode } from '@/components/AuthForm';
import { useI18n } from '@/i18n';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: AuthMode;
  reason?: string;
}

/** Centered login modal (Portal) that wraps the shared auth form. */
export function LoginScreen({ open, onOpenChange, initialMode = 'signin', reason }: Props) {
  const { t } = useI18n();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-foreground/50 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t('loginModal.signInAria')}
      onClick={(event) => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <div className="my-auto w-full max-w-sm overflow-hidden rounded-3xl border border-border bg-card shadow-[0_30px_70px_-30px_rgba(20,35,31,0.55)]">
        <div className="relative bg-primary px-5 pb-4 pt-5 text-primary-foreground">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="absolute end-3 top-3 grid h-9 w-9 place-items-center rounded-full border border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground transition-colors hover:bg-primary-foreground hover:text-primary focus-visible:ring-2 focus-visible:ring-primary-foreground"
            aria-label={t('loginModal.closeAria')}
          >
            <X className="h-4 w-4" strokeWidth={2.2} />
          </button>
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-foreground/12">
              <Scale className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <div>
              <p className="text-[15px] font-semibold leading-tight">{t('footer.brand')}</p>
              <p className="text-[11px] text-primary-foreground/70">{t('footer.tagline')}</p>
            </div>
          </div>
        </div>

        <div className="px-5 py-5">
          <AuthForm
            initialMode={initialMode}
            reason={reason}
            onDone={() => onOpenChange(false)}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}