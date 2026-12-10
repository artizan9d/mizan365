import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  createAccount,
  deleteAccount,
  loadAccount,
  resetPin,
  updateProfile,
  verifyAccount,
  type LocalAccount,
} from '@/lib/localAccount';

interface LocalAccountContextValue {
  account: LocalAccount | null;
  signedIn: boolean;
  /** Registers the device account and signs in immediately. */
  register: (email: string, pin: string, name?: string) => Promise<void>;
  signIn: (email: string, pin: string) => Promise<boolean>;
  signOut: () => void;
  remove: () => void;
  recover: (email: string, code: string, newPin: string) => Promise<void>;
  saveProfile: (patch: { name?: string; email?: string }) => Promise<void>;
}

const LocalAccountContext = createContext<LocalAccountContextValue | null>(null);

const SESSION_KEY = 'mizan.account.session.v1';

export function LocalAccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<LocalAccount | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    setAccount(loadAccount());
    try {
      setSignedIn(window.localStorage.getItem(SESSION_KEY) === '1');
    } catch {
      setSignedIn(false);
    }
  }, []);

  const remember = useCallback((value: boolean) => {
    try {
      if (value) window.localStorage.setItem(SESSION_KEY, '1');
      else window.localStorage.removeItem(SESSION_KEY);
    } catch {
      /* storage unavailable */
    }
    setSignedIn(value);
  }, []);

  const register = useCallback(
    async (email: string, pin: string, name?: string) => {
      const next = await createAccount(email, pin, name);
      setAccount(next);
      remember(true);
    },
    [remember],
  );

  const signIn = useCallback(
    async (email: string, pin: string) => {
      const ok = await verifyAccount(email, pin);
      if (ok) remember(true);
      return ok;
    },
    [remember],
  );

  const signOut = useCallback(() => {
    remember(false);
  }, [remember]);

  const remove = useCallback(() => {
    deleteAccount();
    setAccount(null);
    remember(false);
  }, [remember]);

  const recover = useCallback(async (email: string, code: string, newPin: string) => {
    const next = await resetPin(email, code, newPin);
    setAccount(next);
  }, []);

  const saveProfile = useCallback(async (patch: { name?: string; email?: string }) => {
    const next = await updateProfile(patch);
    setAccount(next);
  }, []);

  const value = useMemo<LocalAccountContextValue>(
    () => ({ account, signedIn, register, signIn, signOut, remove, recover, saveProfile }),
    [account, signedIn, register, signIn, signOut, remove, recover, saveProfile],
  );

  return <LocalAccountContext.Provider value={value}>{children}</LocalAccountContext.Provider>;
}

export function useLocalAccount(): LocalAccountContextValue {
  const context = useContext(LocalAccountContext);
  if (!context) throw new Error('useLocalAccount must be used inside LocalAccountProvider');
  return context;
}