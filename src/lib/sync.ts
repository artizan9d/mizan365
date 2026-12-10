import { client } from './api';
import type { RemoteSnapshot } from './storage';

const ENTITY = 'mizan_ledgers';
const SCHEMA_VERSION = 3;

interface RemoteRow {
  id: number;
  payload: string | null;
  schema_version: number | null;
}

let remoteRowId: number | null = null;
let inFlight: Promise<boolean> | null = null;

export class SyncAuthError extends Error {}

function parseRow(row: RemoteRow | undefined): RemoteSnapshot | null {
  if (!row?.payload) return null;
  try {
    const parsed = JSON.parse(row.payload) as RemoteSnapshot;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function normalizeError(error: unknown): never {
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
    const response = await client.entities[ENTITY].query({
      query: {},
      sort: '-updated_at',
      limit: 1,
      fields: ['id', 'payload', 'schema_version'],
    });
    const items = (response?.data?.items ?? []) as RemoteRow[];
    const row = items[0];
    if (!row) {
      remoteRowId = null;
      return null;
    }
    remoteRowId = row.id;
    return parseRow(row);
  } catch (error) {
    return normalizeError(error);
  }
}

export async function pushRemoteLedger(snapshot: RemoteSnapshot): Promise<void> {
  const payload = JSON.stringify(snapshot);
  try {
    if (remoteRowId === null) {
      const existing = await fetchRemoteLedger();
      if (existing === null) {
        const created = await client.entities[ENTITY].create({
          data: { payload, schema_version: SCHEMA_VERSION },
        });
        const createdRow = created?.data as RemoteRow | undefined;
        if (createdRow?.id) remoteRowId = createdRow.id;
        return;
      }
    }

    if (remoteRowId === null) return;
    await client.entities[ENTITY].update({
      id: String(remoteRowId),
      data: { payload, schema_version: SCHEMA_VERSION },
    });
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
  remoteRowId = null;
  inFlight = null;
}