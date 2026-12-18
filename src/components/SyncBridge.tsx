import { reconcile } from '@/lib/reconciliation';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useLedger } from '@/state/LedgerContext';
import { useI18n, type MessageKey } from '@/i18n';
import { loadSession } from '@/lib/auth';
import { isEmptyLedger, toSnapshot } from '@/lib/storage';
import {
  clearExplicitCloudClear,
  fetchRemoteLedger,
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

export function syncLabel(phase: CloudSyncState['phase']): MessageKey {
  switch (phase) {
    case 'synced':
      return 'auth.synced';
    case 'idle':
      return 'account.storedOnDevice';
    case 'error':
      return 'auth.syncFailedShort';
    default:
      return 'settings.syncing';
  }
}

export function SyncBridge() {
  const { t } = useI18n();
  const { user, loading, refreshSession } = useAuth();
  const { data, ready, applyRemote } = useLedger();

  useEffect(() => {
    if (user && !ready) setCloudSyncState({ phase: 'error', hasFailed: true, lastFailure: null });
  }, [ready, user]);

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
  const paused = useRef(false);
  const cloudRevision = useRef<string | null>(null);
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

  const runPullRef = useRef<
    (options: { force: boolean; announce: boolean }) => Promise<CloudPullResult>
  >(async () => ({ ok: false, hasRemote: false, reason: 'network', accounts: 0, transactions: 0 }));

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

  // Automatic refresh and manual sync use the same comparison.
  const runPull = useCallback(
    async (options: { force: boolean; announce: boolean }): Promise<CloudPullResult> => {
      if (paused.current && !options.announce) {
        return { ok: false, hasRemote: true, reason: 'network', accounts: 0, transactions: 0 };
      }
      const pullUserId = userIdRef.current;
      if (!active.current || !readyRef.current || !pullUserId || loadSession()?.user.id !== pullUserId) {
        if (active.current && pullUserId)
          setCloudSyncState({ phase: 'error', hasFailed: true, lastFailure: 'session' });
        return { ok: false, hasRemote: false, reason: 'session', accounts: 0, transactions: 0 };
      }
      if (pulling.current) return pulling.current;

      if (uploading.current) await uploading.current;
      if (pulling.current) return pulling.current;
      if (!active.current || pullUserId !== userIdRef.current) {
        return { ok: false, hasRemote: false, reason: 'session', accounts: 0, transactions: 0 };
      }
      const startedWith = dataRef.current;
      const task = (async (): Promise<CloudPullResult> => {
        setCloudSyncState({ phase: 'pulling', lastFailure: null });
        try {
          const remote = await fetchRemoteLedgerWithRetry({
            refreshSession: () => refreshRef.current(),
          });
          if (
            !active.current ||
            !readyRef.current ||
            userIdRef.current !== pullUserId ||
            loadSession()?.user.id !== pullUserId
          ) {
            if (active.current)
              setCloudSyncState({ phase: 'error', hasFailed: true, lastFailure: 'session' });
            return { ok: false, hasRemote: false, reason: 'network', accounts: 0, transactions: 0 };
          }

          const local = dataRef.current;
          const localEmpty = isEmptyLedger(local);
          const remoteEmpty = !remote || isEmptyLedger(remote);
          const action = reconcile(local, remote, {
            restore: options.force,
            explicitClear: isExplicitCloudClearRequested(),
          });
          if (
            action === 'blocked' ||
            (action === 'download' &&
              (startedWith !== local || uploading.current || !remote || !applyRemoteRef.current(remote)))
          ) {
            paused.current = true;
            remoteKnown.current = false;
            setCloudSyncState({ phase: 'error', hasFailed: true });
            toast.error(tRef.current('sync.conflict'));
            return { ok: false, hasRemote: !!remote, reason: 'network', accounts: 0, transactions: 0 };
          }

          paused.current = false;
          cloudRevision.current = remote?.updatedAt ?? null;
          remoteKnown.current = true;
          remoteHasData.current = !remoteEmpty;
          pushedAt.current =
            action === 'upload' ? null : action === 'download' ? cloudRevision.current : local.updatedAt;
          initialPullCompleted.current = true;
          retryAttempt.current = 0;
          if (retryTimer.current !== null) {
            window.clearTimeout(retryTimer.current);
            retryTimer.current = null;
          }
          failureToasted.current = false;
          setPullTick((tick) => tick + 1);
          setCloudSyncState({
            phase: action === 'upload' ? 'pushing' : action === 'empty' ? 'idle' : 'synced',
            initialPullCompleted: true,
            hasFailed: false,
            lastFailure: null,
            ...(action === 'current' || action === 'download'
              ? { lastSyncedAt: new Date().toISOString() }
              : {}),
          });

          const result: CloudPullResult = {
            ok: true,
            hasRemote: Boolean(remote),
            reason: remoteEmpty ? 'empty' : null,
            accounts: remote?.accounts?.length ?? 0,
            transactions: remote?.transactions?.length ?? 0,
          };

          if (options.announce) {
            if (action === 'current') {
              toast.success(tRef.current('auth.synced'));
            } else if (action === 'upload') {
              toast.info(tRef.current('settings.syncing'));
            } else if (action === 'empty') {
              toast.success(tRef.current('auth.restoreEmptyCloud'));
            } else {
              toast.success(
                tRef.current('auth.restoreResult', {
                  accounts: result.accounts,
                  transactions: result.transactions,
                }),
              );
            }
          } else if (action === 'download' && !localEmpty) {
            toast.success(tRef.current('common.syncDownloaded'));
          }
          return result;
        } catch (error) {
          if (!active.current)
            return { ok: false, hasRemote: false, reason: 'network', accounts: 0, transactions: 0 };
          const failure = syncFailureFrom(error);
          setCloudSyncState({ phase: 'error', hasFailed: true, lastFailure: failure });
          if (options.announce || !failureToasted.current) {
            failureToasted.current = true;
            toast.error(tRef.current(FAILURE_KEY[failure]));
          }
          if (!paused.current) scheduleRetry();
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
    paused.current = false;
    initialPullCompleted.current = false;
    remoteKnown.current = false;
    remoteHasData.current = false;
    pushedAt.current = null;
    cloudRevision.current = null;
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
      if (!readyRef.current || uploading.current) return;
      if (!userIdRef.current) return;
      const { initialPullCompleted: pulled, lastSyncedAt } = getCloudSyncState();
      if (!pulled || !remoteKnown.current || getCloudSyncState().phase === 'error') {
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

  // Only Settings requests a forced restore, after confirmation.
  useEffect(() => {
    registerCloudPullHandler((restore) => runPull({ force: restore, announce: true }));
    return () => registerCloudPullHandler(null);
  }, [runPull]);

  // Immediate (non-debounced) push, e.g. right after saving settings so a quick
  // reload can never race the upload and restore an older cloud copy.
  const pushLatest = useCallback(async (): Promise<boolean> => {
    if (!active.current || paused.current || pulling.current) return false;
    if (loadSession()?.user.id !== userIdRef.current) {
      setCloudSyncState({ phase: 'error', hasFailed: true, lastFailure: 'session' });
      return false;
    }
    if (!readyRef.current || !userIdRef.current) return false;
    if (!initialPullCompleted.current || !remoteKnown.current) return false;
    const snapshot = dataRef.current;
    if (pushedAt.current === snapshot.updatedAt) return true;
    const empty = isEmptyLedger(snapshot);
    const explicitClear = isExplicitCloudClearRequested();
    if (empty && !explicitClear) return false;
    if (remoteHasData.current && empty && !explicitClear) return false;
    try {
      // Check for another device's update during the debounce window.
      const revision = (await fetchRemoteLedger())?.updatedAt ?? null;
      if (!active.current || !readyRef.current) return false;
      if (loadSession()?.user.id !== userIdRef.current) {
        setCloudSyncState({ phase: 'error', hasFailed: true, lastFailure: 'session' });
        return false;
      }
      if (revision !== cloudRevision.current) {
        paused.current = true;
        remoteKnown.current = false;
        setCloudSyncState({ phase: 'error', hasFailed: true, lastFailure: null });
        toast.error(tRef.current('sync.conflict'));
        return false;
      }
      if (snapshot !== dataRef.current) return false;
      await pushRemoteLedger(toSnapshot(snapshot));
      if (!active.current) return false;
      if (loadSession()?.user.id !== userIdRef.current) {
        setCloudSyncState({ phase: 'error', hasFailed: true, lastFailure: 'session' });
        return false;
      }
      cloudRevision.current = snapshot.updatedAt;
      pushedAt.current = snapshot.updatedAt;
      if (empty) {
        remoteHasData.current = false;
        if (explicitClear) clearExplicitCloudClear();
      } else {
        remoteHasData.current = true;
      }
      if (dataRef.current === snapshot) {
        setCloudSyncState({
          phase: 'synced',
          hasFailed: false,
          lastFailure: null,
          lastSyncedAt: new Date().toISOString(),
        });
      }
      return true;
    } catch (error) {
      if (!active.current) return false;
      setCloudSyncState({ phase: 'error', hasFailed: true, lastFailure: syncFailureFrom(error) });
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
    if (empty && !explicitClear) {
      setCloudSyncState({ phase: 'idle' });
      return;
    }
    if (remoteHasData.current && empty && !explicitClear) return;

    setCloudSyncState({ phase: 'pushing' });
    const timer = window.setTimeout(async () => {
      await pushNow();
    }, PUSH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [data, ready, user, pullTick, pushNow]);

  return null;
}
