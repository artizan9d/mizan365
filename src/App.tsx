import { Suspense, lazy } from 'react';
import { LoadFailure } from '@/components/LoadFailure';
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
import AuthCallback from './pages/AuthCallback';
import AuthError from './pages/AuthError';

const TransactionsPage = lazy(() => import('./pages/TransactionsPage').catch(() => ({ default: LoadFailure })));
const AccountsPage = lazy(() => import('./pages/AccountsPage').catch(() => ({ default: LoadFailure })));
const AccountDetailPage = lazy(() => import('./pages/AccountDetailPage').catch(() => ({ default: LoadFailure })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').catch(() => ({ default: LoadFailure })));
const CalendarPage = lazy(() => import("./pages/CalendarPage").catch(() => ({ default: LoadFailure })));
const StatementPage = lazy(() => import('./pages/StatementPage').catch(() => ({ default: LoadFailure })));
const CommitmentsPage = lazy(() => import('./pages/CommitmentsPage').catch(() => ({ default: LoadFailure })));
const RecurringPage = lazy(() => import('./pages/RecurringPage').catch(() => ({ default: LoadFailure })));
const BillsPage = lazy(() => import('./pages/BillsPage').catch(() => ({ default: LoadFailure })));
const BudgetsPage = lazy(() => import('./pages/BudgetsPage').catch(() => ({ default: LoadFailure })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').catch(() => ({ default: LoadFailure })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').catch(() => ({ default: LoadFailure })));
const SupportPage = lazy(() => import('./pages/SupportPage').catch(() => ({ default: LoadFailure })));
const LegalPage = lazy(() => import('./pages/LegalPage').catch(() => ({ default: LoadFailure })));
const AdminPage = lazy(() => import('./pages/AdminPage').catch(() => ({ default: LoadFailure })));
const PlatformSettingsPage = lazy(() => import('./pages/PlatformSettingsPage').catch(() => ({ default: LoadFailure })));
const queryClient = new QueryClient();

function PageSkeleton() {
  const { t } = useI18n();
  return (
    <div role="status" className="space-y-5 motion-safe:animate-pulse">
      <span className="sr-only">{t('support.loading')}</span>
      <div className="h-9 w-48 rounded-xl bg-muted" />
      <div className="h-48 rounded-3xl bg-muted" />
      <div className="h-64 rounded-2xl border bg-card" />
    </div>
  );
}

const wrap = (page: JSX.Element) => (
  <AppShell>
    <Suspense fallback={<PageSkeleton />}>{page}</Suspense>
  </AppShell>
);

const AppRoutes = () => (
  <Routes>
    <Route path="/" element={wrap(<Index />)} />
    <Route path="/transactions" element={wrap(<TransactionsPage />)} />
    <Route path="/accounts" element={wrap(<AccountsPage />)} />
    <Route path="/accounts/:accountId" element={wrap(<AccountDetailPage />)} />
    <Route path="/reports" element={wrap(<ReportsPage />)} />
    <Route path="/calendar" element={wrap(<CalendarPage />)} />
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