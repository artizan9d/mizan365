/**
 * Authentication backed by Google Identity Services (GIS).
 *
 * The app never fabricates a session: users start signed out and a real
 * Google `id_token` (credential) together with the profile must be present in
 * localStorage before anyone is treated as signed in.
 */

export interface AppUser {
  id: string;
  email: string;
  name?: string;
  picture?: string;
  role: string;
  last_login?: string;
}

export interface AuthSession {
  /** The Google credential — the JWT `id_token` — used as the sync bearer token. */
  token: string;
  user: AppUser;
  issuedAt: string;
}

const SESSION_KEY = 'mizan.auth.session.v1';
const GOOGLE_GIS_SRC = 'https://accounts.google.com/gsi/client';

interface GoogleIdConfiguration {
  client_id: string;
  callback: (response: { credential?: string }) => void;
  auto_select?: boolean;
  cancel_on_tap_outside?: boolean;
}

interface GoogleButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number | string;
}

interface GoogleIdentityServices {
  accounts: {
    id: {
      initialize: (config: GoogleIdConfiguration) => void;
      renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void;
      disableAutoSelect: () => void;
      /** One Tap prompt; used to silently renew an expired credential. */
      prompt?: (momentListener?: (notification: { getMomentType?: () => string }) => void) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityServices;
  }
}

export function loadSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed?.user?.id || !parsed?.user?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    /* storage unavailable: keep the in-memory session only */
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/** The bearer token used to authenticate cloud-sync requests. */
export function getSessionToken(): string | null {
  return loadSession()?.token ?? null;
}

/** Reads the JWT expiry (seconds since epoch) without verifying the token. */
function tokenExpiry(credential: string): number | null {
  try {
    const segment = credential.split('.')[1];
    if (!segment) return null;
    const payload = JSON.parse(base64UrlDecode(segment)) as { exp?: number };
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

/** True when the stored Google credential is missing or past its expiry. */
export function isSessionExpired(session: AuthSession | null = loadSession()): boolean {
  if (!session) return true;
  const expiry = tokenExpiry(session.token);
  // Unknown expiry: keep using the token and let the API decide.
  if (expiry === null) return false;
  return expiry * 1000 <= Date.now();
}

/**
 * Silently asks Google for a fresh credential (One Tap without user gesture is
 * not guaranteed, so this resolves to `null` when no credential arrives).
 */
function requestSilentCredential(timeoutMs = 6000): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !import.meta.env.VITE_GOOGLE_CLIENT_ID) {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (credential: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(credential);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);

    void loadGoogleIdentityScript()
      .then(() => {
        const id = window.google?.accounts?.id;
        if (!id) {
          finish(null);
          return;
        }
        id.initialize({
          client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
          auto_select: true,
          cancel_on_tap_outside: true,
          callback: (response) => finish(response?.credential ?? null),
        });
        try {
          id.prompt?.();
        } catch {
          finish(null);
        }
      })
      .catch(() => finish(null));
  });
}

/**
 * Re-validates the signed-in session. Returns the user when the stored
 * credential is still valid, or when Google silently re-issues a new one.
 */
export async function refreshSession(): Promise<AppUser | null> {
  const existing = loadSession();
  if (existing && !isSessionExpired(existing)) return existing.user;

  const credential = await requestSilentCredential();
  if (!credential) return null;
  try {
    return handleGoogleCredential(credential);
  } catch {
    return null;
  }
}

function base64UrlDecode(input: string): string {
  const padded = input + '='.repeat((4 - (input.length % 4)) % 4);
  const base64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  const decoded = atob(base64);
  try {
    return decodeURIComponent(
      Array.from(decoded)
        .map((char) => `%${`00${char.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join(''),
    );
  } catch {
    return decoded;
  }
}

/** Reads the signed-in profile straight out of the Google credential (JWT). */
function decodeGoogleCredential(credential: string): AppUser {
  const segment = credential.split('.')[1];
  if (!segment) throw new Error('بيانات الدخول من Google غير صالحة');
  const payload = JSON.parse(base64UrlDecode(segment)) as {
    sub?: string;
    email?: string;
    name?: string;
    picture?: string;
  };
  if (!payload?.sub || !payload?.email) {
    throw new Error('بيانات الدخول من Google غير مكتملة');
  }
  return {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
    picture: payload.picture,
    role: 'user',
    last_login: new Date().toISOString(),
  };
}

function loadGoogleIdentityScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      reject(new Error('تسجيل الدخول عبر Google غير متاح في هذه البيئة'));
      return;
    }
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GOOGLE_GIS_SRC}"]`,
    );
    const script = existing ?? document.createElement('script');
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () =>
      reject(new Error('تعذّر تحميل خدمة تسجيل الدخول من Google')),
    );
    if (!existing) {
      script.src = GOOGLE_GIS_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });
}

/**
 * Finalises a Google sign-in from the raw `credential` (id_token): validates
 * it, persists the session in localStorage and returns the signed-in user so
 * callers can update UI state immediately.
 */
export function handleGoogleCredential(credential: string): AppUser {
  if (!credential) throw new Error('لم يتم استلام بيانات الدخول من Google');
  const user = decodeGoogleCredential(credential);
  saveSession({
    token: credential,
    user,
    issuedAt: new Date().toISOString(),
  });
  return user;
}

function getGoogleClientId(): string {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error('تسجيل الدخول عبر Google غير مهيّأ: يلزم ضبط VITE_GOOGLE_CLIENT_ID');
  }
  return clientId;
}

/**
 * Loads Google Identity Services and wires its callback to `onCredential`.
 * Safe to call from multiple components — GIS keeps one global callback.
 */
export async function initializeGoogleIdentity(
  onCredential: (credential: string) => void,
): Promise<void> {
  const clientId = getGoogleClientId();
  await loadGoogleIdentityScript();
  const id = window.google?.accounts?.id;
  if (!id) throw new Error('تعذّر تهيئة خدمة تسجيل الدخول من Google');

  id.initialize({
    client_id: clientId,
    auto_select: false,
    cancel_on_tap_outside: true,
    callback: (response) => {
      if (response?.credential) onCredential(response.credential);
    },
  });
}

/**
 * Renders the official Google button into a real, visible container so the
 * visitor clicks Google's own button (works on Safari, Edge, Firefox, Brave
 * and Chrome — unlike programmatic clicks or `prompt()` on their own).
 */
export function renderGoogleButton(
  parent: HTMLElement,
  options: GoogleButtonOptions = {},
): boolean {
  const id = window.google?.accounts?.id;
  if (!id) return false;
  id.renderButton(parent, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text: 'continue_with',
    shape: 'pill',
    logo_alignment: 'left',
    width: 280,
    ...options,
  });
  return true;
}

export const authApi = {
  /** Reads the persisted Google session — never invents a signed-in user. */
  async getCurrentUser(): Promise<AppUser | null> {
    return loadSession()?.user ?? null;
  },

  async logout(): Promise<void> {
    try {
      window.google?.accounts?.id?.disableAutoSelect();
    } catch {
      /* ignore: GIS may not be loaded */
    }
    clearSession();
  },
};
