import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import { toast } from 'sonner';
import { authApi, handleGoogleCredential } from '../lib/auth';
import { isPlatformOwnerEmail } from '../lib/platform';
import { useI18n } from '../i18n';

interface User {
  id: string;
  email: string;
  name?: string;
  picture?: string;
  role: string;
  last_login?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  /** Called by the Google button with the raw id_token credential. */
  completeGoogleLogin: (credential: string) => void;
  logout: () => Promise<void>;
  refetch: () => Promise<void>;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const { t } = useI18n();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkAuthStatus = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      // Reads the persisted Google session only — no fabricated logins.
      const userData = await authApi.getCurrentUser();
      setUser(userData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const completeGoogleLogin = useCallback((credential: string) => {
    try {
      const signedIn = handleGoogleCredential(credential);
      setError(null);
      setUser(signedIn);
      toast.success(t('common.welcomeUser', { name: signedIn.name || signedIn.email }));
    } catch (err) {
      const message = err instanceof Error ? err.message : t('common.googleLoginFailed');
      setError(message);
      toast.error(message);
    }
  }, [t]);

  const logout = useCallback(async () => {
    try {
      setError(null);
      await authApi.logout();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logout failed');
    } finally {
      // Clear the UI immediately, regardless of what the provider did.
      setUser(null);
    }
  }, []);

  useEffect(() => {
    void checkAuthStatus();
  }, [checkAuthStatus]);

  const value: AuthContextType = {
    user,
    loading,
    error,
    completeGoogleLogin,
    logout,
    refetch: checkAuthStatus,
    isAdmin: user?.role === 'admin' || isPlatformOwnerEmail(user?.email),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
