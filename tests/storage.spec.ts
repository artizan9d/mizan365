import { test, expect } from '@playwright/test';
import { ledgerStore, parseBackupFile, buildBackupFile } from '../src/lib/storage';
import { EMPTY_LEDGER } from '../src/lib/ledger';

function memory() {
  const entries = new Map<string,string>();
  return {
    getItem: (key:string) => entries.get(key) ?? null,
    setItem: (key:string, value:string) => entries.set(key, value),
    removeItem: (key:string) => entries.delete(key),
  } as unknown as Storage;
}

const record = (ownerName: string, day: number) => ({
  ...EMPTY_LEDGER,
  settings: {...EMPTY_LEDGER.settings, ownerName},
  updatedAt: new Date(2026,0,day).toISOString(),
});

test('guest, accounts and their undo records remain separate', () => {
  const db = memory();
  for (const owner of [null, 'a', 'b']) {
    const store = ledgerStore(owner, () => db);
    expect(store.load().settings.ownerName).toBeFalsy();
    expect(store.previous()).toBeNull();
    expect(store.save(record(String(owner),1))).toBe('saved');
    expect(store.save(record(String(owner)+'2',2))).toBe('saved');
  }
  const store = ledgerStore('a', () => db);
  expect(store.load().settings.ownerName).toBe('a2');
  expect(store.previous()?.settings.ownerName).toBe('a');
  expect(store.save(EMPTY_LEDGER,true)).toBe('saved');
  expect(store.previous()).toBeNull();
  expect(ledgerStore(null,()=>db).load().settings.ownerName).toBe('null2');
});

test('a stale tab cannot overwrite the latest save', () => {
  const db = memory();
  const a = ledgerStore(null,()=>db), b = ledgerStore(null,()=>db);
  a.load(); b.load();
  expect(a.save(record('first',1))).toBe('saved');
  expect(b.save(record('second',2))).toBe('conflict');
  expect(b.load().settings.ownerName).toBe('first');
});

test('corrupt records and failed backup writes leave primary data untouched', () => {
  const db = memory();
  const store = ledgerStore(null,()=>db);
  db.setItem('mizan.ledger.v3','{');
  store.load();
  expect(store.save(EMPTY_LEDGER)).toBe('damaged');
  expect(db.getItem('mizan.ledger.v3')).toBe('{');
  db.removeItem('mizan.ledger.v3');
  store.load();
  store.save(record('safe',1));
  db.setItem = () => {throw new Error('quota')};
  expect(store.save(record('other',2))).toBe('unavailable');
  expect(store.load().settings.ownerName).toBe('safe');
});

test('reject unknown backup versions and duplicate records', () => {
  const file = buildBackupFile(record('original',1));
  expect(parseBackupFile(JSON.stringify(file))?.settings.ownerName).toBe('original');
  expect(parseBackupFile(JSON.stringify({...file,version:99}))).toBeNull();
  expect(parseBackupFile(JSON.stringify({...file.data, accounts:[{id:'x'},{id:'x'}]}))).toBeNull();
});

test('opening a second tab does not invalidate a clean first tab', () => {
  const db = memory();
  const a = ledgerStore(null,()=>db), b = ledgerStore(null,()=>db);
  expect(a.save(a.load())).toBe('saved');
  expect(b.save(b.load())).toBe('saved');
  expect(a.save(record('first',1))).toBe('saved');
  expect(b.save(record('second',2))).toBe('conflict');
});
