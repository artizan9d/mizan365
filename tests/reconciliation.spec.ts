import { expect, test } from '@playwright/test';
import { EMPTY_LEDGER } from '../src/lib/ledger';
import { toSnapshot } from '../src/lib/storage';
import { decodeCloudResponse, reconcile } from '../src/lib/reconciliation';

const local = {
  ...EMPTY_LEDGER,
  settings: { ...EMPTY_LEDGER.settings, ownerName: 'Test' },
  updatedAt: '2026-02-01T00:00:00.000Z',
};
const older = { ...toSnapshot(local), updatedAt: '2026-01-01T00:00:00.000Z' };
const newer = { ...toSnapshot(local), updatedAt: '2026-03-01T00:00:00.000Z' };
const sync = { restore: false, explicitClear: false };
const restore = { ...sync, restore: true };

test('normal sync never replaces newer local records with an older copy', () => {
  expect(reconcile(local, older, sync)).toBe('upload');
  expect(reconcile(local, newer, sync)).toBe('download');
  expect(reconcile(local, toSnapshot(local), sync)).toBe('current');
  expect(reconcile(local, older, restore)).toBe('download');
});

test('an empty cloud cannot erase the device, even with explicit restore', () => {
  for (const cloud of [null, toSnapshot(EMPTY_LEDGER)]) {
    expect(reconcile(local, cloud, restore)).toBe('empty');
    expect(reconcile(local, cloud, sync)).toBe('upload');
  }
});

test('a blank device downloads records unless a newer clear was requested', () => {
  const blank = { ...EMPTY_LEDGER, updatedAt: local.updatedAt };
  expect(reconcile(blank, older, sync)).toBe('download');
  expect(reconcile(blank, older, { ...sync, explicitClear: true })).toBe('upload');
  expect(reconcile(blank, newer, { ...sync, explicitClear: true })).toBe('download');
});

test('cloud decoding distinguishes missing data from damaged responses', () => {
  expect(decodeCloudResponse({ payload: null })).toBeNull();
  expect(decodeCloudResponse({ payload: JSON.stringify(older) })).toEqual(older);
  expect(decodeCloudResponse({ payload: newer })).toEqual(newer);
  for (const bad of [
    null,
    {},
    { payload: '{' },
    { payload: {} },
    { payload: { ...older, updatedAt: 'invalid' } },
    { payload: { ...older, transactions: [{}] } },
  ]) {
    expect(() => decodeCloudResponse(bad)).toThrow();
  }
});
