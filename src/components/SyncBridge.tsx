import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useLedger } from '@/state/LedgerContext';
import { useI18n } from '@/i18n';
import { backupLedger, isEmptyLedger, toSnapshot } from '@/lib/storage';
import { fetchRemoteLedger, pushRemoteLedger, resetRemoteCache } from '@/lib/sync';

const PUSH_DEBOUNCE_MS = 1400;

export function SyncBridge() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const { data, ready, applyRemote } = useLedger();
  const [status, setStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const bootstrappedFor = useRef<string | null>(null);
  const pushedAt = useRef<string | null>(null);
  // Whether the cloud already holds real data — blocks empty overwrites.
  const remoteHasData = useRef(false);

  useEffect(() => {
    if (!user) {
      bootstrappedFor.current = null;
      pushedAt.current = null;
      remoteHasData.current = false;
      resetRemoteCache();
      setStatus('local');
    }
  }, [user]);

  useEffect(() => {
    if (loading || !ready || !user) return;
    if (bootstrappedFor.current === user.id) return;
    bootstrappedFor.current = user.id;

    let cancelled = false;
    setStatus('syncing');

    (async () => {
      try {
        // Always read the cloud first, so we never overwrite it blindly.
        const remote = await fetchRemoteLedger();
        if (cancelled) return;

        const localEmpty = isEmptyLedger(data);
        remoteHasData.current = remote ? !isEmptyLedger(remote) : false;

        if (!remote) {
          // No cloud copy yet: seed it from the local ledger, but skip uploading
          // a completely empty one — there is nothing worth storing.
          if (!localEmpty) {
            await pushRemoteLedger(toSnapshot(data));
          }
          pushedAt.current = data.updatedAt;
          setStatus('synced');
          toast.success(t('common.syncEnabled'));
          return;
        }

        const remoteTime = new Date(remote.updatedAt ?? 0).getTime();
        const localTime = new Date(data.updatedAt ?? 0).getTime();

        // A freshly installed, empty ledger must never win over real cloud data,
        // even when its timestamp happens to be newer.
        const adoptRemote = (localEmpty && remoteHasData.current) || remoteTime > localTime;

        if (adoptRemote) {
          // Keep a local safety copy before the cloud data replaces it.
          backupLedger(data);
          applyRemote(remote);
          pushedAt.current = remote.updatedAt ?? null;
          toast.success(t('common.syncDownloaded'));
        } else if (localEmpty && !remoteHasData.current) {
          pushedAt.current = data.updatedAt; // both sides empty — nothing to sync
        } else {
          await pushRemoteLedger(toSnapshot(data));
          pushedAt.current = data.updatedAt;
        }
        setStatus('synced');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
    };
    // `data` intentionally omitted: bootstrap runs once per signed-in user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyRemote, data.settings.ownerName, loading, ready, user]);

  useEffect(() => {
    if (!ready || !user) return;
    if (bootstrappedFor.current !== user.id) return;
    if (pushedAt.current === data.updatedAt) return;
    // Never overwrite real cloud data with an empty local ledger.
    if (remoteHasData.current && isEmptyLedger(data)) return;

    setStatus('syncing');
    const timer = window.setTimeout(async () => {
      try {
        await pushRemoteLedger(toSnapshot(data));
        pushedAt.current = data.updatedAt;
        if (!isEmptyLedger(data)) remoteHasData.current = true;
        setStatus('synced');
      } catch {
        setStatus('error');
        toast.error(t('common.syncUploadFailed'));
      }
    }, PUSH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [data, ready, user]);

  return null;
}
