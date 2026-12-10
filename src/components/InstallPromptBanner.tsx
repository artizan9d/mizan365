import { useEffect, useState } from 'react';
import { Download, Share, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { useI18n } from '@/i18n';

const DISMISS_KEY = 'mizan.pwa.installPromptDismissedAt';
const DISMISS_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
const SHOW_DELAY_MS = 2000; // show automatically 2s after opening the site

function wasDismissedRecently(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_WINDOW_MS;
  } catch {
    return false;
  }
}

/**
 * A tidy notification card that invites the visitor to install the app. It
 * appears automatically a couple of seconds after opening the site (never in
 * standalone mode, and not again for 24h after being dismissed).
 */
export function InstallPromptBanner() {
  const { t } = useI18n();
  const { canInstall, isIOS, promptInstall } = usePWAInstall();
  const [delayPassed, setDelayPassed] = useState(false);
  const [dismissed, setDismissed] = useState(() => wasDismissedRecently());
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    if (dismissed || !canInstall) return;
    const timer = window.setTimeout(() => setDelayPassed(true), SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [dismissed, canInstall]);

  const visible = !dismissed && delayPassed && canInstall;
  if (!visible) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* storage unavailable: just hide for this session */
    }
  };

  const install = async () => {
    const outcome = await promptInstall();
    if (outcome === 'ios-hint') setShowSteps(true);
    if (outcome === 'prompted' || outcome === 'unavailable') dismiss();
  };

  return (
    <div className="fixed inset-x-3 bottom-24 z-50 md:inset-x-auto md:bottom-6 md:right-6 md:w-[380px]">
      <div className="animate-in fade-in slide-in-from-bottom-4 rounded-2xl border border-border bg-card p-4 shadow-[0_20px_45px_-20px_rgba(20,35,31,0.45),0_2px_10px_-4px_rgba(20,35,31,0.18)] duration-300">
        <div className="flex items-start gap-3">
          <img
            src="/favicon.svg?v=2"
            alt={t('common.appLogoAlt')}
            width={44}
            height={44}
            className="h-11 w-11 shrink-0 rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[14px] font-semibold text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" strokeWidth={2} />
              {t('common.installBannerTitle')}
            </p>
            {showSteps ? (
              <p className="mt-1 text-[12px] leading-6 text-muted-foreground">
                {t('common.installBannerIosDesc')}
              </p>
            ) : (
              <p className="mt-1 text-[12px] leading-6 text-muted-foreground">
                {t('common.installBannerBenefit')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label={t('common.close')}
            className="-me-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {!showSteps && (
          <div className="mt-3 flex items-center gap-2">
            <Button
              onClick={install}
              className="h-10 flex-1 gap-2 rounded-xl text-[13px] font-semibold"
            >
              {isIOS ? (
                <Share className="h-4 w-4" strokeWidth={2} />
              ) : (
                <Download className="h-4 w-4" strokeWidth={2} />
              )}
              {t('common.installNow')}
            </Button>
            <Button
              variant="ghost"
              onClick={dismiss}
              className="h-10 rounded-xl px-3 text-[13px] font-medium text-muted-foreground"
            >
              {t('common.later')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
