import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useLedger } from '@/state/LedgerContext';
import { toSnapshot } from '@/lib/storage';
import { fetchRemoteLedger, pushRemoteLedger, resetRemoteCache } from '@/lib/sync';

const PUSH_DEBOUNCE_MS = 1400;

export function SyncBridge() {
  const { user, loading } = useAuth();
  const { data, ready, applyRemote } = useLedger();
  const [status, setStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const bootstrappedFor = useRef<string | null>(null);
  const pushedAt = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      bootstrappedFor.current = null;
      pushedAt.current = null;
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
        const remote = await fetchRemoteLedger();
        if (cancelled) return;

        if (!remote) {
          await pushRemoteLedger(toSnapshot(data));
          pushedAt.current = data.updatedAt;
          setStatus('synced');
          toast.success('تم تفعيل المزامنة السحابية لهذا الحساب');
          return;
        }

        const remoteTime = new Date(remote.updatedAt ?? 0).getTime();
        const localTime = new Date(data.updatedAt ?? 0).getTime();

        if (remoteTime > localTime) {
          applyRemote(remote);
          pushedAt.current = remote.updatedAt ?? null;
          toast.success('تم تنزيل بياناتك من السحابة');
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

    setStatus('syncing');
    const timer = window.setTimeout(async () => {
      try {
        await pushRemoteLedger(toSnapshot(data));
        pushedAt.current = data.updatedAt;
        setStatus('synced');
      } catch {
        setStatus('error');
        toast.error('تعذّر رفع التغييرات إلى السحابة');
      }
    }, PUSH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [data, ready, user]);

  return null;
}