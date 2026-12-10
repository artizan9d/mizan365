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

interface GooglePromptNotification {
  isNotDisplayed?: () => boolean;
  isSkippedMoment?: () => boolean;
  isDismissedMoment?: () => boolean;
  getNotDisplayedReason?: () => string;
}

interface GoogleIdentityServices {
  accounts: {
    id: {
      initialize: (config: GoogleIdConfiguration) => void;
      prompt: (callback?: (notification: GooglePromptNotification) => void) => void;
      disableAutoSelect: () => void;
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

/** Runs the Google One Tap / FedCM flow and resolves with the signed-in user. */
async function signInWithGoogle(): Promise<AppUser> {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error('تسجيل الدخول عبر Google غير مهيّأ: يلزم ضبط VITE_GOOGLE_CLIENT_ID');
  }

  await loadGoogleIdentityScript();
  const google = window.google;
  if (!google?.accounts?.id) {
    throw new Error('تعذّر تهيئة خدمة تسجيل الدخول من Google');
  }

  return new Promise<AppUser>((resolve, reject) => {
    let settled = false;
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      reject(new Error(message));
    };

    try {
      google.accounts.id.initialize({
        client_id: clientId,
        auto_select: false,
        cancel_on_tap_outside: true,
        callback: (response) => {
          if (settled) return;
          if (!response?.credential) {
            fail('لم يتم استلام بيانات الدخول من Google');
            return;
          }
          try {
            const user = decodeGoogleCredential(response.credential);
            saveSession({
              token: response.credential,
              user,
              issuedAt: new Date().toISOString(),
            });
            settled = true;
            resolve(user);
          } catch (error) {
            fail(error instanceof Error ? error.message : 'بيانات الدخول من Google غير صالحة');
          }
        },
      });

      google.accounts.id.prompt((notification) => {
        if (settled) return;
        if (notification?.isSkippedMoment?.() || notification?.isDismissedMoment?.()) {
          fail('تم إلغاء تسجيل الدخول عبر Google');
        }
      });
    } catch (error) {
      fail(error instanceof Error ? error.message : 'تعذّر بدء تسجيل الدخول عبر Google');
    }
  });
}

export const authApi = {
  /** Reads the persisted Google session — never invents a signed-in user. */
  async getCurrentUser(): Promise<AppUser | null> {
    return loadSession()?.user ?? null;
  },

  /** Opens the Google sign-in flow and persists the resulting session. */
  async login(): Promise<AppUser | null> {
    return signInWithGoogle();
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
