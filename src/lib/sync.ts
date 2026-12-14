import { getSessionToken } from './auth';
import type { RemoteSnapshot } from './storage';

const SYNC_API_URL = import.meta.env.VITE_SYNC_API_URL || 'https://api.mizan365.com';
const SYNC_PATH = '/api/sync';

let inFlight: Promise<boolean> | null = null;

export class SyncAuthError extends Error {}
export class SyncOfflineError extends Error {}

function syncEndpoint(): string {
  return `${SYNC_API_URL.replace(/\/$/, '')}${SYNC_PATH}`;
}

function authHeaders(): Record<string, string> {
  const token = getSessionToken();
  if (!token) throw new SyncAuthError('unauthorized');
  return { Authorization: `Bearer ${token}` };
}

/** The Worker returns `{ payload }`, where payload may be an object or a JSON string. */
function parsePayload(payload: unknown): RemoteSnapshot | null {
  if (!payload) return null;
  try {
    const parsed = typeof payload === 'string' ? JSON.parse(payload) : payload;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as RemoteSnapshot;
  } catch {
    return null;
  }
}

function normalizeError(error: unknown): never {
  if (error instanceof SyncAuthError || error instanceof SyncOfflineError) throw error;
  const status =
    (error as { response?: { status?: number }; status?: number; statusCode?: number })?.response
      ?.status ??
    (error as { status?: number })?.status ??
    (error as { statusCode?: number })?.statusCode;
  if (status === 401 || status === 403) throw new SyncAuthError('unauthorized');
  throw error instanceof Error ? error : new Error(String(error));
}

function assertOnline(): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new SyncOfflineError('offline');
  }
}

export async function fetchRemoteLedger(): Promise<RemoteSnapshot | null> {
  try {
    assertOnline();
    const response = await fetch(syncEndpoint(), {
      method: 'GET',
      headers: authHeaders(),
    });
    if (response.status === 401 || response.status === 403) {
      throw new SyncAuthError('unauthorized');
    }
    if (!response.ok) {
      throw new Error(`Sync fetch failed with status ${response.status}`);
    }
    const data = (await response.json()) as { payload?: unknown } | null;
    return parsePayload(data?.payload);
  } catch (error) {
    return normalizeError(error);
  }
}

export async function pushRemoteLedger(snapshot: RemoteSnapshot): Promise<void> {
  try {
    assertOnline();
    const response = await fetch(syncEndpoint(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({ payload: snapshot }),
    });
    if (response.status === 401 || response.status === 403) {
      throw new SyncAuthError('unauthorized');
    }
    if (!response.ok) {
      throw new Error(`Sync push failed with status ${response.status}`);
    }
  } catch (error) {
    normalizeError(error);
  }
}

/** Serialises pushes so a fast sequence of edits cannot interleave writes. */
export function queuePush(snapshot: RemoteSnapshot): Promise<boolean> {
  if (inFlight) return inFlight;
  inFlight = pushRemoteLedger(snapshot)
    .then(() => true)
    .catch(() => false)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export function resetRemoteCache(): void {
  inFlight = null;
}

/** Why a cloud pull could not be completed, mapped to a translation key. */
export type SyncFailure = 'offline' | 'session' | 'network';

export interface CloudPullResult {
  ok: boolean;
  /** True when the cloud holds a copy at all. */
  hasRemote: boolean;
  reason: SyncFailure | 'empty' | null;
  accounts: number;
  transactions: number;
}

export type CloudSyncPhase = 'idle' | 'pulling' | 'pushing' | 'synced' | 'error';

export interface CloudSyncState {
  phase: CloudSyncPhase;
  /** Set once the first cloud download finished for the signed-in user. */
  initialPullCompleted: boolean;
  /** Stays true after a failed pull, so the UI can stop showing a loader. */
  hasFailed: boolean;
  lastFailure: SyncFailure | null;
  lastSyncedAt: string | null;
}

const INITIAL_STATE: CloudSyncState = {
  phase: 'idle',
  initialPullCompleted: false,
  hasFailed: false,
  lastFailure: null,
  lastSyncedAt: null,
};

let cloudState: CloudSyncState = INITIAL_STATE;
const cloudListeners = new Set<() => void>();

export function getCloudSyncState(): CloudSyncState {
  return cloudState;
}

export function subscribeCloudSync(listener: () => void): () => void {
  cloudListeners.add(listener);
  return () => {
    cloudListeners.delete(listener);
  };
}

export function setCloudSyncState(patch: Partial<CloudSyncState>): void {
  cloudState = { ...cloudState, ...patch };
  cloudListeners.forEach((listener) => listener());
}

/** Drops every sync flag when the signed-in user changes (or signs out). */
export function resetCloudSyncState(): void {
  cloudState = INITIAL_STATE;
  cloudListeners.forEach((listener) => listener());
}

type CloudPullHandler = () => Promise<CloudPullResult>;
let cloudPullHandler: CloudPullHandler | null = null;

/** SyncBridge registers the real (ledger-aware) force pull implementation. */
export function registerCloudPullHandler(handler: CloudPullHandler | null): void {
  cloudPullHandler = handler;
}

/** Immediate, forced download that ignores the local timestamp comparison. */
export async function pullFromCloudNow(): Promise<CloudPullResult> {
  if (!cloudPullHandler) {
    return { ok: false, hasRemote: false, reason: 'network', accounts: 0, transactions: 0 };
  }
  return cloudPullHandler();
}

type CloudPushHandler = () => Promise<boolean>;
let cloudPushHandler: CloudPushHandler | null = null;

/** SyncBridge registers the real (ledger-aware) immediate push implementation. */
export function registerCloudPushHandler(handler: CloudPushHandler | null): void {
  cloudPushHandler = handler;
}

/**
 * Flushes the current ledger to the cloud without waiting for the debounce.
 * Returns false when signed out or when the initial cloud pull is not done yet
 * (the regular upload effect will push once hydration completes).
 */
export async function pushToCloudNow(): Promise<boolean> {
  if (!cloudPushHandler) return false;
  try {
    return await cloudPushHandler();
  } catch {
    return false;
  }
}

/**
 * Set when the user explicitly asked to clear the ledger, so the one automatic
 * guard that blocks empty uploads can let that single intentional clear pass.
 */
let explicitClearRequested = false;

export function markExplicitCloudClear(): void {
  explicitClearRequested = true;
}

export function isExplicitCloudClearRequested(): boolean {
  return explicitClearRequested;
}

export function clearExplicitCloudClear(): void {
  explicitClearRequested = false;
}

export function syncFailureFrom(error: unknown): SyncFailure {
  if (error instanceof SyncOfflineError) return 'offline';
  if (error instanceof SyncAuthError) return 'session';
  return 'network';
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * Downloads the cloud copy, retrying transient network failures with an
 * exponential backoff. An expired session is refreshed once through
 * `refreshSession` before the next attempt.
 */
export async function fetchRemoteLedgerWithRetry(options: {
  attempts?: number;
  baseDelayMs?: number;
  refreshSession?: () => Promise<boolean>;
} = {}): Promise<RemoteSnapshot | null> {
  const { attempts = 3, baseDelayMs = 800, refreshSession } = options;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fetchRemoteLedger();
    } catch (error) {
      lastError = error;
      if (error instanceof SyncOfflineError) throw error;
      if (error instanceof SyncAuthError) {
        const refreshed = refreshSession ? await refreshSession() : false;
        if (!refreshed) throw error;
        continue;
      }
      if (attempt < attempts - 1) await wait(baseDelayMs * 2 ** attempt);
    }
  }

  throw lastError ?? new Error('sync fetch failed');
}
