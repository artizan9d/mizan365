import { useEffect, useRef, useState } from 'react';
import { CloudCog, LogOut, Loader2, RefreshCw, CloudOff } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useLedger } from '@/state/LedgerContext';
import { toSnapshot } from '@/lib/storage';
import { fetchRemoteLedger, pushRemoteLedger } from '@/lib/sync';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { InstallAppButton } from '@/components/InstallAppButton';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useI18n } from '@/i18n';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export function useSyncStatus(): SyncStatus {
  const { user } = useAuth();
  const { data, ready } = useLedger();
  const [status, setStatus] = useState<SyncStatus>('local');
  const snapshot = data.updatedAt;

  useEffect(() => {
    if (!user) {
      setStatus('local');
      return;
    }
    setStatus('synced');
  }, [user, snapshot]);

  return ready ? status : 'local';
}

export function AuthMenu({
  compact = false,
  placement = 'desktop',
}: {
  compact?: boolean;
  placement?: 'desktop' | 'mobile';
}) {
  const { user, loading, logout } = useAuth();
  const { data, applyRemote, startFresh } = useLedger();
  const { t } = useI18n();
  const { settings } = data;
  const isMobile = useIsMobile();
  const [manualSyncing, setManualSyncing] = useState(false);
  const mounted = useRef(true);

  useEffect(() => () => {
    mounted.current = false;
  }, []);

  const syncNow = async () => {
    setManualSyncing(true);
    try {
      const remote = await fetchRemoteLedger();
      if (remote) {
        applyRemote(remote);
        toast.success(t('auth.syncPullToast'));
      } else {
        await pushRemoteLedger(toSnapshot(data));
        toast.success(t('auth.syncPushToast'));
      }
    } catch {
      toast.error(t('auth.syncErrorToast'));
    } finally {
      if (mounted.current) setManualSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-[12px] text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {!compact && t('auth.checking')}
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className={cn(
          'flex items-center gap-2',
          placement === 'mobile' ? 'justify-center' : 'justify-end',
        )}
      >
        <GoogleSignInButton
          width={isMobile ? 200 : 220}
          className={placement === 'mobile' ? 'items-center' : 'items-end'}
        />
        <InstallAppButton compact />
      </div>
    );
  }

  const initial = (user.name || user.email).trim().charAt(0).toUpperCase();

  return (
    <div className="flex items-center gap-1.5">
      <InstallAppButton compact />
      <button
        type="button"
        onClick={syncNow}
        disabled={manualSyncing}
        title={t('auth.syncNow')}
        aria-label={t('auth.syncNow')}
        className={cn(
          'flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
        )}
      >
        {manualSyncing ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <CloudCog className="h-4 w-4 text-[hsl(var(--income))]" strokeWidth={1.9} />
        )}
        <span className="hidden sm:inline">{t('auth.synced')}</span>
      </button>

      <div className="group relative">
        <button
          type="button"
          aria-label={t('auth.accountAria', { email: user.email })}
          className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-primary text-[13px] font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {user.picture ? (
            <img
              src={user.picture}
              alt={user.name || user.email}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover"
            />
          ) : (
            initial
          )}
        </button>
        <div className="invisible absolute right-0 top-11 z-40 max-h-[calc(100dvh-5rem)] w-60 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl border border-border bg-card p-3 text-foreground opacity-0 shadow-[0_18px_40px_-18px_rgba(20,35,31,0.35)] transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
          <p className="truncate text-[13px] font-semibold text-foreground">
            {user.name || settings.ownerName || user.email}
          </p>
          <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">{user.email}</p>
          <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-secondary px-2 py-1.5 text-[11px] text-muted-foreground">
            <CloudCog className="h-3.5 w-3.5 text-[hsl(var(--income))]" />
            {t('auth.dataSynced')}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-[12px] text-muted-foreground">{t('language.label')}</span>
            <LanguageSwitcher compact className="flex-1" />
          </div>
          <div className="mt-2 space-y-1">
            <button
              type="button"
              onClick={syncNow}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-[12.5px] text-foreground hover:bg-secondary"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.9} />
              {t('auth.syncNow')}
            </button>
            <button
              type="button"
              onClick={() => {
                startFresh();
                toast.success(t('auth.freshToast'));
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-[12.5px] text-foreground hover:bg-secondary"
            >
              <CloudOff className="h-3.5 w-3.5" strokeWidth={1.9} />
              {t('auth.newEmptyLedger')}
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-[12.5px] text-destructive hover:bg-destructive/10"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.9} />
              {t('auth.logout')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}