import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useLedger } from '@/state/LedgerContext';
import { useI18n, type MessageKey } from '@/i18n';
import { loadSession } from "@/lib/auth";
import { isEmptyLedger, toSnapshot } from '@/lib/storage';
import {
  clearExplicitCloudClear,
  fetchRemoteLedgerWithRetry,
  getCloudSyncState,
  isExplicitCloudClearRequested,
  pushRemoteLedger,
  registerCloudPullHandler,
  registerCloudPushHandler,
  resetCloudSyncState,
  resetRemoteCache,
  setCloudSyncState,
  subscribeCloudSync,
  syncFailureFrom,
  type CloudPullResult,
  type CloudSyncState,
  type SyncFailure,
} from '@/lib/sync';

const PUSH_DEBOUNCE_MS = 1400;
const MAX_RETRIES = 6;
const BACKGROUND_REFRESH_MS = 60_000;

const FAILURE_KEY: Record<SyncFailure, MessageKey> = {
  offline: 'auth.syncOffline',
  session: 'auth.syncSessionExpired',
  network: 'auth.syncErrorToast',
};

/** Live cloud-sync state, shared by the header, settings and the dashboard. */
export function useCloudSyncState(): CloudSyncState {
  return useSyncExternalStore(subscribeCloudSync, getCloudSyncState, getCloudSyncState);
}

export function SyncBridge() {
  const { t } = useI18n();
  const { user, loading, refreshSession } = useAuth();
  const { data, ready, applyRemote } = useLedger();

  const dataRef = useRef(data);
  dataRef.current = data;
  const applyRemoteRef = useRef(applyRemote);
  applyRemoteRef.current = applyRemote;
  const refreshRef = useRef(refreshSession);
  refreshRef.current = refreshSession;
  const tRef = useRef(t);
  tRef.current = t;
  const userIdRef = useRef<string | null>(user?.id ?? null);
  userIdRef.current = user?.id ?? null;
  const readyRef = useRef(ready);
  readyRef.current = ready;

  /** The gate: no push may happen until the first cloud pull finished. */
  const initialPullCompleted = useRef(false);
  const remoteKnown = useRef(false);
  const remoteHasData = useRef(false);
  const pushedAt = useRef<string | null>(null);
  const uploading = useRef<Promise<boolean> | null>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (retryTimer.current !== null) window.clearTimeout(retryTimer.current);
    };
  }, []);
  const pulling = useRef<Promise<CloudPullResult> | null>(null);
  const retryTimer = useRef<number | null>(null);
  const retryAttempt = useRef(0);
  const failureToasted = useRef(false);
  // Bumped after every finished pull so the upload effect re-evaluates the
  // freshly hydrated ledger (a ref change alone would not re-run it).
  const [pullTick, setPullTick] = useState(0);

  const runPullRef = useRef<(options: { force: boolean; announce: boolean }) => Promise<CloudPullResult>>(
    async () => ({ ok: false, hasRemote: false, reason: 'network', accounts: 0, transactions: 0 }),
  );

  const scheduleRetry = useCallback(() => {
    if (retryTimer.current !== null || !userIdRef.current) return;
    if (retryAttempt.current >= MAX_RETRIES) return;
    const delay = Math.min(2000 * 2 ** retryAttempt.current, 30_000);
    retryAttempt.current += 1;
    retryTimer.current = window.setTimeout(() => {
      retryTimer.current = null;
      void runPullRef.current({ force: false, announce: false });
    }, delay);
  }, []);

  /** Downloads the cloud copy. With `force` it ignores the timestamp comparison. */
  const runPull = useCallback(
    async (options: { force: boolean; announce: boolean }): Promise<CloudPullResult> => {
      const pullUserId = userIdRef.current;
      if (!active.current || !readyRef.current || !pullUserId || loadSession()?.user.id !== pullUserId) {
        if (active.current && pullUserId) setCloudSyncState({phase:'error', hasFailed:true, lastFailure:'session'});
        return { ok: false, hasRemote: false, reason: 'session', accounts: 0, transactions: 0 };
      }
      if (pulling.current) return pulling.current;

      const startedWith = dataRef.current;
      const task = (async (): Promise<CloudPullResult> => {
        setCloudSyncState({ phase: 'pulling', lastFailure: null });
        try {
          const remote = await fetchRemoteLedgerWithRetry({
            refreshSession: () => refreshRef.current(),
          });
          if (!active.current || !readyRef.current || userIdRef.current !== pullUserId || loadSession()?.user.id !== pullUserId) {
            return { ok: false, hasRemote: false, reason: 'network', accounts: 0, transactions: 0 };
          }

          const local = dataRef.current;
          const localEmpty = isEmptyLedger(local);
          const remoteEmpty = remote ? isEmptyLedger(remote) : true;
          remoteKnown.current = true;
          remoteHasData.current = Boolean(remote) && !remoteEmpty;

          let applied = false;
          if (remote) {
            const remoteTime = new Date(remote.updatedAt ?? 0).getTime();
            const localTime = new Date(local.updatedAt ?? 0).getTime();
            const cloudWins = options.force
              ? true
              : remoteTime > localTime || (localEmpty && !remoteEmpty);
            // Hard protection: an empty cloud copy never replaces local data.
            const safeToApply = !(remoteEmpty && !localEmpty);
            if (cloudWins && safeToApply) {
              if (startedWith !== local || uploading.current ||
                  !applyRemoteRef.current(remote)) {
                remoteKnown.current = false;
                setCloudSyncState({ phase: 'error', hasFailed: true });
                toast.error('توقفت المزامنة لحماية تعديلاتك. راجع النسخة المحلية قبل الاستعادة.');
                return { ok:false, hasRemote:true, reason:'network', accounts:0, transactions:0 };
              }
              applied = true;
            }
            pushedAt.current = remote.updatedAt ?? local.updatedAt;
          } else {
            pushedAt.current = localEmpty ? local.updatedAt : null;
          }

          initialPullCompleted.current = true;
          retryAttempt.current = 0;
          failureToasted.current = false;
          setPullTick((tick) => tick + 1);
          setCloudSyncState({
            phase: 'synced',
            initialPullCompleted: true,
            hasFailed: false,
            lastFailure: null,
            lastSyncedAt: new Date().toISOString(),
          });

          const result: CloudPullResult = {
            ok: true,
            hasRemote: Boolean(remote),
            reason: remoteEmpty ? 'empty' : null,
            accounts: remote?.accounts?.length ?? 0,
            transactions: remote?.transactions?.length ?? 0,
          };

          if (options.announce) {
            if (!remote || remoteEmpty) {
              toast.success(tRef.current('auth.restoreEmptyCloud'));
            } else {
              toast.success(
                tRef.current('auth.restoreResult', {
                  accounts: result.accounts,
                  transactions: result.transactions,
                }),
              );
            }
          } else if (applied && !localEmpty) {
            toast.success(tRef.current('common.syncDownloaded'));
          }
          return result;
        } catch (error) {
          if (!active.current) return { ok:false, hasRemote:false, reason:'network', accounts:0, transactions:0 };
          const failure = syncFailureFrom(error);
          setCloudSyncState({ phase: 'error', hasFailed: true, lastFailure: failure });
          if (options.announce || !failureToasted.current) {
            failureToasted.current = true;
            toast.error(tRef.current(FAILURE_KEY[failure]));
          }
          scheduleRetry();
          return { ok: false, hasRemote: false, reason: failure, accounts: 0, transactions: 0 };
        } finally {
          pulling.current = null;
        }
      })();

      pulling.current = task;
      return task;
    },
    [scheduleRetry],
  );
  runPullRef.current = runPull;

  // Reset every flag when the signed-in user changes or signs out.
  useEffect(() => {
    initialPullCompleted.current = false;
    remoteKnown.current = false;
    remoteHasData.current = false;
    pushedAt.current = null;
    retryAttempt.current = 0;
    failureToasted.current = false;
    if (retryTimer.current !== null) {
      window.clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
    resetCloudSyncState();
    resetRemoteCache();
    clearExplicitCloudClear();
  }, [user?.id]);

  // Cloud-first hydration: pull as soon as auth + local ledger are ready.
  useEffect(() => {
    if (loading || !ready || !user) return;
    if (initialPullCompleted.current) return;
    void runPull({ force: false, announce: false });
  }, [loading, ready, user, runPull]);

  // Retry automatically when the app comes back to the foreground or online.
  useEffect(() => {
    if (!user) return;
    const refresh = () => {
      if (!userIdRef.current) return;
      const { initialPullCompleted: pulled, lastSyncedAt } = getCloudSyncState();
      if (!pulled || !remoteKnown.current) {
        void runPullRef.current({ force: false, announce: false });
        return;
      }
      const age = lastSyncedAt ? Date.now() - new Date(lastSyncedAt).getTime() : Infinity;
      if (age > BACKGROUND_REFRESH_MS) {
        void runPullRef.current({ force: false, announce: false });
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', refresh);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', refresh);
    };
  }, [user]);

  // Expose the forced pull to the header button and the settings restore button.
  useEffect(() => {
    registerCloudPullHandler(() => runPull({ force: true, announce: true }));
    return () => registerCloudPullHandler(null);
  }, [runPull]);

  // Immediate (non-debounced) push, e.g. right after saving settings so a quick
  // reload can never race the upload and restore an older cloud copy.
  const pushLatest = useCallback(async (): Promise<boolean> => {
    if (!active.current || pulling.current || loadSession()?.user.id !== userIdRef.current) return false;
    if (!readyRef.current || !userIdRef.current) return false;
    if (!initialPullCompleted.current || !remoteKnown.current) return false;
    const snapshot = dataRef.current;
    if (pushedAt.current === snapshot.updatedAt) return true;
    const empty = isEmptyLedger(snapshot);
    const explicitClear = isExplicitCloudClearRequested();
    if (empty && !explicitClear) return false;
    if (remoteHasData.current && empty && !explicitClear) return false;
    try {
      await pushRemoteLedger(toSnapshot(snapshot));
      if (!active.current || loadSession()?.user.id !== userIdRef.current) return false;
      pushedAt.current = snapshot.updatedAt;
      if (empty) {
        remoteHasData.current = false;
        if (explicitClear) clearExplicitCloudClear();
      } else {
        remoteHasData.current = true;
      }
      if (dataRef.current === snapshot) {
        setCloudSyncState({ phase: 'synced', lastFailure: null, lastSyncedAt: new Date().toISOString() });
      }
      return true;
    } catch (error) {
      if (!active.current) return false;
      setCloudSyncState({ phase: 'error', lastFailure: syncFailureFrom(error) });
      toast.error(tRef.current('common.syncUploadFailed'));
      return false;
    }
  }, []);

  const pushNow = useCallback(async (): Promise<boolean> => {
    while (uploading.current) await uploading.current;
    const request = pushLatest();
    uploading.current = request;
    try {
      return await request;
    } finally {
      uploading.current = null;
    }
  }, [pushLatest]);

  useEffect(() => {
    registerCloudPushHandler(pushNow);
    return () => registerCloudPushHandler(null);
  }, [pushNow]);

  // Upload local edits only after the first pull, and never send an empty
  // ledger over real cloud data unless the user explicitly cleared it.
  useEffect(() => {
    if (!ready || !user) return;
    if (!initialPullCompleted.current || !remoteKnown.current) return;
    if (pushedAt.current === data.updatedAt) return;

    const empty = isEmptyLedger(data);
    const explicitClear = isExplicitCloudClearRequested();
    if (empty && !explicitClear) return;
    if (remoteHasData.current && empty && !explicitClear) return;

    setCloudSyncState({ phase: 'pushing' });
    const timer = window.setTimeout(async () => {
      await pushNow();
    }, PUSH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [data, ready, user, pullTick, pushNow]);

  return null;
}
