import { Download, Share } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

interface Props {
  className?: string;
  /** Icon-only variant for the tight header bar. */
  compact?: boolean;
  /** Full-width button styling used inside account / settings cards. */
  block?: boolean;
}

/**
 * "Install as an app" button. Fires the native install prompt on Chrome, Edge
 * and Android, shows clear iOS Safari instructions, and hides itself when the
 * site already runs as an installed (standalone) app.
 */
export function InstallAppButton({ className, compact = false, block = false }: Props) {
  const { t } = useI18n();
  const { canInstall, isIOS, promptInstall } = usePWAInstall();

  if (!canInstall) return null;

  const handleClick = async () => {
    const outcome = await promptInstall();
    if (outcome === 'ios-hint') {
      toast(t('account.installIosTitle'), {
        description: t('account.installIosDesc'),
        duration: 9000,
      });
      return;
    }
    if (outcome === 'unavailable') {
      toast(t('account.installFailTitle'), {
        description: t('account.installFailDesc'),
      });
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleClick}
        title={t('account.installTitle')}
        aria-label={t('account.installTitle')}
        className={cn(
          'flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
          className,
        )}
      >
        {isIOS ? (
          <Share className="h-4 w-4" strokeWidth={1.9} />
        ) : (
          <Download className="h-4 w-4" strokeWidth={1.9} />
        )}
        <span className="hidden sm:inline">{t('account.installShort')}</span>
      </button>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleClick}
      className={cn(
        'h-11 gap-2 rounded-xl text-[13px] font-medium',
        block && 'w-full',
        className,
      )}
    >
      {isIOS ? (
        <Share className="h-4 w-4" strokeWidth={1.9} />
      ) : (
        <Download className="h-4 w-4" strokeWidth={1.9} />
      )}
      {t('account.installTitle')}
    </Button>
  );
}
