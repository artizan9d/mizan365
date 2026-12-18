import { isEmptyLedger, parseBackupFile, type RemoteSnapshot } from './storage';
import type { LedgerData } from './ledger';

// A missing or unreadable payload is not evidence that cloud storage is empty.
export function decodeCloudResponse(response: unknown): RemoteSnapshot | null {
  if (!response || typeof response !== 'object' || !('payload' in response)) {
    throw new Error('Missing cloud payload');
  }
  const raw = response.payload;
  if (raw === null) return null;
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(parsed.updatedAt)) ||
    !Array.isArray(parsed.accounts) ||
    !Array.isArray(parsed.transactions) ||
    !parseBackupFile(JSON.stringify(parsed))
  ) {
    throw new Error('Invalid cloud ledger');
  }
  return parsed as RemoteSnapshot;
}

export type SyncAction = 'download' | 'upload' | 'current' | 'empty' | 'blocked';

export function reconcile(
  local: LedgerData,
  remote: RemoteSnapshot | null,
  options: {
    restore: boolean;
    explicitClear: boolean;
  },
): SyncAction {
  const localEmpty = isEmptyLedger(local);
  const remoteEmpty = !remote || isEmptyLedger(remote);
  if (options.restore) return remoteEmpty ? 'empty' : 'download';
  if (!remote) return localEmpty ? 'empty' : 'upload';
  const delta = Date.parse(remote.updatedAt) - Date.parse(local.updatedAt);
  if (!Number.isFinite(delta)) return 'blocked';
  if (localEmpty && options.explicitClear && delta < 0) return 'upload';
  if (remoteEmpty && !localEmpty) return 'upload';
  if (localEmpty && !remoteEmpty) return 'download';
  if (delta === 0) return 'current';
  if (delta > 0) return 'download';
  return localEmpty ? 'empty' : 'upload';
}
