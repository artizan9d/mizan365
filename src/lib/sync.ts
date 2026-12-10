import { getSessionToken } from './auth';
import type { RemoteSnapshot } from './storage';

const SYNC_API_URL = import.meta.env.VITE_SYNC_API_URL || 'https://api.mizan365.com';
const SYNC_PATH = '/api/sync';

let inFlight: Promise<boolean> | null = null;

export class SyncAuthError extends Error {}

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
  if (error instanceof SyncAuthError) throw error;
  const status =
    (error as { response?: { status?: number }; status?: number; statusCode?: number })?.response
      ?.status ??
    (error as { status?: number })?.status ??
    (error as { statusCode?: number })?.statusCode;
  if (status === 401 || status === 403) throw new SyncAuthError('unauthorized');
  throw error instanceof Error ? error : new Error(String(error));
}

export async function fetchRemoteLedger(): Promise<RemoteSnapshot | null> {
  try {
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
