import { ThemeProvider } from 'next-themes';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { I18nProvider, useI18n } from '@/i18n';
import { AuthProvider } from '@/contexts/AuthContext';
import { LedgerProvider } from '@/state/LedgerContext';
import { LocalAccountProvider } from '@/state/LocalAccountContext';
import { AppShell } from '@/components/AppShell';
import { ScrollToTop } from '@/components/ScrollToTop';
import { SeoHead } from '@/components/SeoHead';
import ProtectedAdminRoute from '@/components/ProtectedAdminRoute';
import Index from './pages/Index';
import TransactionsPage from './pages/TransactionsPage';
import AccountsPage from './pages/AccountsPage';
import AccountDetailPage from './pages/AccountDetailPage';
import StatementPage from './pages/StatementPage';
import CommitmentsPage from './pages/CommitmentsPage';
import RecurringPage from './pages/RecurringPage';
import BillsPage from './pages/BillsPage';
import BudgetsPage from './pages/BudgetsPage';
import SettingsPage from './pages/SettingsPage';
import ProfilePage from './pages/ProfilePage';
import SupportPage from './pages/SupportPage';
import LegalPage from './pages/LegalPage';
import AdminPage from './pages/AdminPage';
import PlatformSettingsPage from './pages/PlatformSettingsPage';
import AuthCallback from './pages/AuthCallback';
import AuthError from './pages/AuthError';

const queryClient = new QueryClient();

const wrap = (page: JSX.Element) => <AppShell>{page}</AppShell>;

const AppRoutes = () => (
  <Routes>
    <Route path="/" element={wrap(<Index />)} />
    <Route path="/transactions" element={wrap(<TransactionsPage />)} />
    <Route path="/accounts" element={wrap(<AccountsPage />)} />
    <Route path="/accounts/:accountId" element={wrap(<AccountDetailPage />)} />
    <Route path="/statement" element={wrap(<StatementPage />)} />
    <Route path="/commitments" element={wrap(<CommitmentsPage />)} />
    <Route path="/recurring" element={wrap(<RecurringPage />)} />
    <Route path="/bills" element={wrap(<BillsPage />)} />
    <Route path="/budgets" element={wrap(<BudgetsPage />)} />
    <Route path="/settings" element={wrap(<SettingsPage />)} />
    <Route path="/platform-settings" element={wrap(<PlatformSettingsPage />)} />
    <Route path="/profile" element={wrap(<ProfilePage />)} />
    <Route path="/support" element={wrap(<SupportPage />)} />
    <Route path="/terms" element={wrap(<LegalPage />)} />
    <Route path="/privacy" element={wrap(<LegalPage />)} />
    
    <Route
      path="/admin"
      element={wrap(
        <ProtectedAdminRoute>
          <AdminPage />
        </ProtectedAdminRoute>,
      )}
    />
    <Route path="/auth/callback" element={<AuthCallback />} />
    <Route path="/auth/error" element={<AuthError />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

/** Toaster follows the active language direction (rtl/ltr). */
const AppToaster = () => {
  const { dir } = useI18n();
  return <Toaster position="top-center" dir={dir} />;
};

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="system" storageKey="mizan.appearance" disableTransitionOnChange>
  <I18nProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppToaster />
        <BrowserRouter>
          <SeoHead />
          <ScrollToTop />
          <AuthProvider>
            <LocalAccountProvider>
              <LedgerProvider>
                <AppRoutes />
              </LedgerProvider>
            </LocalAccountProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </I18nProvider>
  </ThemeProvider>
);

export default App;
export { AppRoutes };