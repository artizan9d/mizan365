import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, matchPath, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  HandCoins,
  LayoutDashboard,
  Landmark,
  Plus,
  Receipt,
  Repeat,
  Scale,
  Settings as SettingsIcon,
  Settings2,
  Target,
  UserRound,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useI18n, type MessageKey } from '@/i18n';
import { useLedger } from '@/state/LedgerContext';
import { useAuth } from '@/contexts/AuthContext';
import { isPlatformOwnerEmail } from '@/lib/platform';
import { TransactionDialog } from '@/components/TransactionDialog';
import { AuthMenu } from '@/components/AuthMenu';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { SyncBridge } from '@/components/SyncBridge';
import { InstallPromptBanner } from '@/components/InstallPromptBanner';
import { AnnouncementPopup } from '@/components/AnnouncementPopup';
import { SiteFooter } from '@/components/SiteFooter';
import type { Transaction, TxType } from '@/lib/ledger';

interface ComposeApi {
  openNew: (type?: TxType, accountId?: string | null, date?: string | null) => void;
  openEdit: (tx: Transaction) => void;
  /** Defaults the next new movement to a given month (dashboard month bar). */
  setDefaultDate: (date: string | null) => void;
}

const ComposeContext = createContext<ComposeApi | null>(null);

export function useCompose(): ComposeApi {
  const ctx = useContext(ComposeContext);
  if (!ctx) throw new Error('useCompose must be used inside AppShell');
  return ctx;
}

const NAV: { to: string; labelKey: MessageKey; icon: typeof LayoutDashboard }[] = [
  { to: '/', labelKey: 'nav.home', icon: LayoutDashboard },
  { to: '/transactions', labelKey: 'nav.transactions', icon: ArrowLeftRight },
  { to: '/accounts', labelKey: 'nav.accounts', icon: Landmark },
  { to: '/commitments', labelKey: 'nav.commitments', icon: HandCoins },
  { to: '/recurring', labelKey: 'nav.recurring', icon: Repeat },
  { to: '/bills', labelKey: 'nav.bills', icon: Receipt },
  { to: '/budgets', labelKey: 'nav.budgets', icon: Target },
  { to: '/settings', labelKey: 'nav.settings', icon: SettingsIcon },
  { to: '/profile', labelKey: 'nav.profile', icon: UserRound },
];

const MOBILE_NAV_PATHS = ['/', '/transactions', '/bills', '/commitments', '/accounts', '/budgets', '/profile'];
const MOBILE_NAV = NAV.filter((item) => MOBILE_NAV_PATHS.includes(item.to));

interface DialogState {
  open: boolean;
  transaction: Transaction | null;
  type: TxType;
  accountId: string | null;
  date: string | null;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data } = useLedger();
  const { user } = useAuth();
  const platformAdmin = isPlatformOwnerEmail(user?.email);
  const { t } = useI18n();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  const navigate = useNavigate();
  const location = useLocation();
  const [dialog, setDialog] = useState<DialogState>({
    open: false,
    transaction: null,
    type: 'expense',
    accountId: null,
    date: null,
  });

  // When the user is inside an account's page, new movements default to it.
  const routeAccountId =
    matchPath('/accounts/:accountId', location.pathname)?.params.accountId ?? null;
  const routeAccountRef = useRef(routeAccountId);
  routeAccountRef.current = routeAccountId;

  // Month currently being viewed on the dashboard, used as the default date.
  const defaultDateRef = useRef<string | null>(null);

  const compose = useMemo<ComposeApi>(
    () => ({
      openNew: (type = 'expense', accountId, date) =>
        setDialog({
          open: true,
          transaction: null,
          type,
          accountId: accountId ?? routeAccountRef.current,
          date: date !== undefined ? date : defaultDateRef.current,
        }),
      openEdit: (tx) =>
        setDialog({ open: true, transaction: tx, type: tx.type, accountId: null, date: null }),
      setDefaultDate: (date) => {
        defaultDateRef.current = date;
      },
    }),
    [],
  );

  return (
    <ComposeContext.Provider value={compose}>
      <SyncBridge />
      <div className="min-h-screen w-full max-w-full overflow-x-clip bg-background">
        <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-xl">
          <div className="mx-auto flex min-h-16 w-full min-w-0 max-w-[1320px] flex-wrap items-center gap-2 py-2 px-3 sm:px-5">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex min-w-0 shrink items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              aria-label={t('header.homeAria', { app: data.settings.appName })}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                <Scale className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <span className="min-w-0 text-start leading-tight">
                <span className="block [overflow-wrap:anywhere] text-[17px] font-semibold text-foreground">
                  {data.settings.appName}
                </span>
                <span className="hidden truncate text-[11px] text-muted-foreground sm:block">
                  {t('header.tagline')}
                </span>
              </span>
            </button>

            <nav className="order-last hidden w-full flex-wrap items-center justify-center gap-1 border-t pt-2 xl:flex" aria-label={t('header.mainNavAria')}>
              {NAV.filter((item) => item.to !== '/settings' && item.to !== '/profile').map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-1.5 text-[13px] font-medium transition-colors duration-150',
                      isActive
                        ? 'bg-secondary text-primary'
                        : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                    )
                  }
                >
                  <item.icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
                  {t(item.labelKey)}
                </NavLink>
              ))}
              {platformAdmin && (
                <NavLink
                  to="/platform-settings"
                  className={({ isActive }) =>
                    cn(
                      'flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-1.5 text-[13px] font-medium transition-colors duration-150',
                      isActive
                        ? 'bg-secondary text-primary'
                        : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                    )
                  }
                >
                  <Settings2 className="h-[17px] w-[17px]" strokeWidth={1.8} />
                  {t('nav.platformSettings')}
                </NavLink>
              )}
            </nav>

            <div className="ms-auto flex shrink-0 items-center gap-1.5">
              <LanguageSwitcher compact className="hidden w-[116px] md:flex" />
              <button type="button" onClick={() => setTheme(dark ? 'light' : 'dark')}
                aria-label={t(dark ? 'common.day' : 'common.night')}
                title={t(dark ? 'common.day' : 'common.night')}
                className="grid size-10 place-items-center rounded-xl border bg-card text-foreground transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring">
                {dark ? <Sun size={18} className="text-amber-300" /> : <Moon size={18} />}
              </button>
              <NavLink
                to="/settings"
                aria-label={t('nav.settings')}
                className={({ isActive }) =>
                  cn(
                    'grid h-10 w-10 place-items-center rounded-xl border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
                    isActive && 'bg-secondary text-primary',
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
                className="h-10 shrink-0 gap-1.5 rounded-xl px-3 text-[13px] font-semibold whitespace-nowrap"
              >
                <Plus className="h-4 w-4" strokeWidth={2.2} />
                <span className="hidden sm:inline">{t('header.addMovement')}</span>
                <span className="sm:hidden">{t('header.addShort')}</span>
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border/70 px-5 py-2 md:hidden">
            <div className="min-w-0 flex-1">
              <AuthMenu compact placement="mobile" />
            </div>
            {platformAdmin && (
              <NavLink
                to="/platform-settings"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <Settings2 className="h-3.5 w-3.5" strokeWidth={1.9} />
                {t('nav.platformSettings')}
              </NavLink>
            )}
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1180px] px-5 pb-32 pt-6 md:px-8 xl:pb-14">
          {children}
          <SiteFooter />
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-background via-background/85 to-transparent px-2 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-3 xl:hidden"
          aria-label={t('header.bottomNavAria')}
        >
          <div className="relative mx-auto max-w-xl rounded-[26px] border border-[hsl(var(--primary)/0.14)] bg-card shadow-[0_20px_45px_-20px_rgba(20,35,31,0.45),0_2px_10px_-4px_rgba(20,35,31,0.18)]">
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-8 top-0 h-px rounded-full bg-white/20"
            />
            <div className="grid grid-cols-7 gap-0.5 p-1.5">
              {MOBILE_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[20px] px-0.5 transition-all duration-200 ease-out',
                      isActive
                        ? 'text-primary'
                        : 'text-muted-foreground hover:text-foreground active:scale-[0.97]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cn(
                          'grid place-items-center rounded-full px-2.5 py-1 transition-all duration-200',
                          isActive &&
                            'bg-primary text-primary-foreground shadow-[0_10px_20px_-12px_rgba(20,35,31,0.8)]',
                        )}
                      >
                        <item.icon
                          className={cn(
                            'h-4 w-4 transition-transform duration-200',
                            isActive && 'scale-105',
                          )}
                          strokeWidth={isActive ? 2.1 : 1.8}
                        />
                      </span>
                      <span className="text-[9.5px] font-semibold leading-tight whitespace-nowrap">
                        {t(item.labelKey)}
                      </span>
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
          defaultDate={dialog.date}
          onOpenChange={(open) => setDialog((prev) => ({ ...prev, open }))}
        />

        <InstallPromptBanner />
        <AnnouncementPopup />
      </div>
    </ComposeContext.Provider>
  );
}