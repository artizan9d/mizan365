import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, matchPath, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  HandCoins,
  LayoutDashboard,
  Landmark,
  Plus,
  Repeat,
  Scale,
  Settings as SettingsIcon,
  Target,
  UserRound,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { TransactionDialog } from '@/components/TransactionDialog';
import { AuthMenu } from '@/components/AuthMenu';
import { SyncBridge } from '@/components/SyncBridge';
import { InstallPromptBanner } from '@/components/InstallPromptBanner';
import { SiteFooter } from '@/components/SiteFooter';
import type { Transaction, TxType } from '@/lib/ledger';

interface ComposeApi {
  openNew: (type?: TxType, accountId?: string | null) => void;
  openEdit: (tx: Transaction) => void;
}

const ComposeContext = createContext<ComposeApi | null>(null);

export function useCompose(): ComposeApi {
  const ctx = useContext(ComposeContext);
  if (!ctx) throw new Error('useCompose must be used inside AppShell');
  return ctx;
}

const NAV = [
  { to: '/', label: 'الرئيسية', icon: LayoutDashboard },
  { to: '/transactions', label: 'الحركات', icon: ArrowLeftRight },
  { to: '/accounts', label: 'الحسابات', icon: Landmark },
  { to: '/commitments', label: 'الالتزامات', icon: HandCoins },
  { to: '/recurring', label: 'المتكررة', icon: Repeat },
  { to: '/budgets', label: 'الميزانية', icon: Target },
  { to: '/settings', label: 'الإعدادات', icon: SettingsIcon },
  { to: '/profile', label: 'حسابي', icon: UserRound },
];

const MOBILE_NAV = [NAV[0], NAV[1], NAV[3], NAV[2], NAV[5], NAV[7]];

interface DialogState {
  open: boolean;
  transaction: Transaction | null;
  type: TxType;
  accountId: string | null;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data } = useLedger();
  const navigate = useNavigate();
  const location = useLocation();
  const [dialog, setDialog] = useState<DialogState>({
    open: false,
    transaction: null,
    type: 'expense',
    accountId: null,
  });

  // When the user is inside an account's page, new movements default to it.
  const routeAccountId =
    matchPath('/accounts/:accountId', location.pathname)?.params.accountId ?? null;
  const routeAccountRef = useRef(routeAccountId);
  routeAccountRef.current = routeAccountId;

  const compose = useMemo<ComposeApi>(
    () => ({
      openNew: (type = 'expense', accountId) =>
        setDialog({ open: true, transaction: null, type, accountId: accountId ?? routeAccountRef.current }),
      openEdit: (tx) => setDialog({ open: true, transaction: tx, type: tx.type, accountId: null }),
    }),
    [],
  );

  return (
    <ComposeContext.Provider value={compose}>
      <SyncBridge />
      <div className="min-h-screen bg-background">
        <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-[2px]">
          <div className="mx-auto flex h-16 max-w-[1180px] items-center gap-3 px-5 md:px-8">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex shrink-0 items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              aria-label={`${data.settings.appName} — الصفحة الرئيسية`}
            >
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground">
                <Scale className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <span className="text-start leading-tight">
                <span className="block text-[17px] font-semibold text-foreground">
                  {data.settings.appName}
                </span>
                <span className="hidden text-[11px] text-muted-foreground sm:block">
                  مصاريفك ببساطة
                </span>
              </span>
            </button>

            <nav className="mr-auto hidden items-center gap-0.5 lg:flex" aria-label="التنقل الرئيسي">
              {NAV.filter((item) => item.to !== '/settings' && item.to !== '/profile').map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors duration-150',
                      isActive
                        ? 'bg-secondary text-foreground'
                        : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                    )
                  }
                >
                  <item.icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="mr-auto flex items-center gap-2 lg:mr-0">
              <NavLink
                to="/settings"
                aria-label="الإعدادات"
                className={({ isActive }) =>
                  cn(
                    'grid h-10 w-10 place-items-center rounded-xl border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
                    isActive && 'bg-secondary text-foreground',
                  )
                }
              >
                <SettingsIcon className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </NavLink>
              <div className="hidden md:block">
                <AuthMenu />
              </div>
              <Button
                onClick={() => compose.openNew('expense')}
                className="h-10 gap-1.5 rounded-xl px-3 text-[13px] font-semibold"
              >
                <Plus className="h-4 w-4" strokeWidth={2.2} />
                <span className="hidden sm:inline">أضف حركة</span>
                <span className="sm:hidden">إضافة</span>
              </Button>
            </div>
          </div>

          <div className="border-t border-border/70 px-5 py-2 md:hidden">
            <AuthMenu compact placement="mobile" />
          </div>
        </header>

        <main className="mx-auto max-w-[1180px] px-5 pb-32 pt-6 md:px-8 md:pb-14">
          {children}
          <SiteFooter />
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] md:hidden"
          aria-label="التنقل السفلي"
        >
          <div className="relative mx-auto max-w-md rounded-[26px] border border-[hsl(var(--primary)/0.14)] bg-[hsl(var(--background)/0.72)] shadow-[0_20px_45px_-20px_rgba(20,35,31,0.45),0_2px_10px_-4px_rgba(20,35,31,0.18)] backdrop-blur-2xl backdrop-saturate-150">
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-8 top-0 h-px rounded-full bg-[hsl(0_0%_100%/0.85)]"
            />
            <div className="grid grid-cols-6 gap-1 p-1.5">
              {MOBILE_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-1 rounded-[20px] px-0.5 text-[10px] font-semibold transition-all duration-200 ease-out',
                      isActive
                        ? 'bg-primary text-primary-foreground shadow-[0_10px_20px_-12px_rgba(20,35,31,0.8)]'
                        : 'text-muted-foreground hover:bg-[hsl(var(--secondary)/0.7)] hover:text-foreground active:scale-[0.97]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.icon
                        className={cn(
                          'h-4 w-4 transition-transform duration-200',
                          isActive && 'scale-105',
                        )}
                        strokeWidth={isActive ? 2.1 : 1.8}
                      />
                      <span className="leading-none whitespace-nowrap">{item.label}</span>
                      <span
                        aria-hidden
                        className={cn(
                          'absolute bottom-1.5 h-1 w-1 rounded-full bg-primary-foreground transition-opacity duration-200',
                          isActive ? 'opacity-90' : 'opacity-0',
                        )}
                      />
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        </nav>

        <TransactionDialog
          open={dialog.open}
          transaction={dialog.transaction}
          defaultType={dialog.type}
          defaultAccountId={dialog.accountId}
          onOpenChange={(open) => setDialog((prev) => ({ ...prev, open }))}
        />

        <InstallPromptBanner />
      </div>
    </ComposeContext.Provider>
  );
}