/**
 * Local device account: email + secret PIN stored only on this device.
 * Cloud synchronisation still runs through the Google/Atoms session.
 */

const KEY = 'mizan.account.v1';

export interface LocalAccount {
  email: string;
  name: string;
  pinHash: string;
  salt: string;
  createdAt: string;
  recoveryCode: string;
}

export class AccountError extends Error {}

function bytesToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function randomHex(length = 16): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(digest);
}

export function isPinValid(pin: string): boolean {
  return /^\d{4,8}$/.test(pin.trim());
}

export function isEmailValid(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function loadAccount(): LocalAccount | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalAccount;
    if (!parsed?.email || !parsed?.pinHash) return null;
    return parsed;
  } catch {
    return null;
  }
}

function persist(account: LocalAccount): void {
  window.localStorage.setItem(KEY, JSON.stringify(account));
  window.dispatchEvent(new Event('mizan:account'));
}

export async function createAccount(email: string, pin: string, name = ''): Promise<LocalAccount> {
  if (!isEmailValid(email)) throw new AccountError('صيغة البريد الإلكتروني غير صحيحة');
  if (!isPinValid(pin)) throw new AccountError('الرمز السري من 4 إلى 8 أرقام');
  const salt = randomHex();
  const account: LocalAccount = {
    email: email.trim().toLowerCase(),
    name: name.trim(),
    salt,
    pinHash: await hashPin(pin.trim(), salt),
    createdAt: new Date().toISOString(),
    recoveryCode: String(Math.floor(100000 + Math.random() * 900000)),
  };
  persist(account);
  return account;
}

export async function verifyAccount(email: string, pin: string): Promise<boolean> {
  const account = loadAccount();
  if (!account) throw new AccountError('لا يوجد حساب على هذا الجهاز بعد');
  if (account.email !== email.trim().toLowerCase()) return false;
  return (await hashPin(pin.trim(), account.salt)) === account.pinHash;
}

export async function resetPin(email: string, code: string, newPin: string): Promise<LocalAccount> {
  const account = loadAccount();
  if (!account) throw new AccountError('لا يوجد حساب على هذا الجهاز');
  if (account.email !== email.trim().toLowerCase()) throw new AccountError('البريد غير مطابق');
  if (account.recoveryCode !== code.trim()) throw new AccountError('رمز الاستعادة غير صحيح');
  if (!isPinValid(newPin)) throw new AccountError('الرمز السري من 4 إلى 8 أرقام');
  const salt = randomHex();
  const next: LocalAccount = {
    ...account,
    salt,
    pinHash: await hashPin(newPin.trim(), salt),
    recoveryCode: String(Math.floor(100000 + Math.random() * 900000)),
  };
  persist(next);
  return next;
}

export async function updateProfile(patch: { name?: string; email?: string }): Promise<LocalAccount> {
  const account = loadAccount();
  if (!account) throw new AccountError('لا يوجد حساب على هذا الجهاز');
  const next = { ...account, ...patch };
  if (patch.email && !isEmailValid(patch.email)) {
    throw new AccountError('صيغة البريد الإلكتروني غير صحيحة');
  }
  next.email = next.email.trim().toLowerCase();
  persist(next);
  return next;
}

export function signOutLocal(): void {
  window.dispatchEvent(new Event('mizan:account-signed-out'));
}

export function deleteAccount(): void {
  window.localStorage.removeItem(KEY);
  window.dispatchEvent(new Event('mizan:account'));
}