import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  CloudCog,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  LifeBuoy,
  LogIn,
  LogOut,
  RefreshCw,
  ScrollText,
  Settings as SettingsIcon,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { AuthForm } from '@/components/AuthForm';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { InstallAppButton } from '@/components/InstallAppButton';
import { useLocalAccount } from '@/state/LocalAccountContext';
import { useAuth } from '@/contexts/AuthContext';
import { useLedger } from '@/state/LedgerContext';
import { useI18n } from '@/i18n';
import { toSnapshot } from '@/lib/storage';
import { fetchRemoteLedger, pushRemoteLedger } from '@/lib/sync';
import { cn } from '@/lib/utils';

/**
 * "My account" — Google sign-in is the default account surface; a device-local
 * email + PIN account (or simply using the app without any account) stays
 * available as a secondary option underneath.
 */
export default function ProfilePage() {
  const { t, formatDate } = useI18n();
  const { account, signedIn, signOut } = useLocalAccount();
  const { user, logout } = useAuth();
  const { data, applyRemote } = useLedger();

  const [revealed, setRevealed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [showLocalAccount, setShowLocalAccount] = useState(false);

  const hasGoogle = Boolean(user);
  const hasLocalSession = Boolean(account) && signedIn;
  const isSignedIn = hasGoogle || hasLocalSession;

  const displayName = user?.name || account?.name || data.settings.ownerName || t('account.defaultName');
  const displayEmail = user?.email || account?.email || '';

  const syncNow = async () => {
    setSyncing(true);
    try {
      const remote = await fetchRemoteLedger();
      if (remote) {
        applyRemote(remote);
        toast.success(t('account.toastSynced'));
      } else {
        await pushRemoteLedger(toSnapshot(data));
        toast.success(t('account.toastUploaded'));
      }
    } catch {
      toast.error(t('account.syncError'));
    } finally {
      setSyncing(false);
    }
  };

  const signOutAll = () => {
    if (hasLocalSession) signOut();
    if (hasGoogle) void logout();
    toast.success(t('account.toastSignedOut'));
  };

  const copyCode = async () => {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account.recoveryCode);
      toast.success(t('account.toastCodeCopied'));
    } catch {
      toast.error(t('account.copyError'));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">
          {t('account.title')}
        </h1>
        <p className="mt-1 text-[13px] text-muted-foreground">{t('account.subtitle')}</p>
      </div>

      {isSignedIn ? (
        <section className="overflow-hidden rounded-3xl border border-border bg-card">
          <div className="bg-primary p-5 text-primary-foreground md:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-primary-foreground/12 text-[18px] font-semibold">
                {user?.picture ? (
                  <img
                    src={user.picture}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 object-cover"
                  />
                ) : (
                  (displayName.trim().charAt(0) || t('account.avatarFallback')).toUpperCase()
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[17px] font-semibold">{displayName}</p>
                <p className="mt-0.5 truncate text-[12.5px] text-primary-foreground/75" dir="ltr">
                  {displayEmail || t('account.noEmail')}
                </p>
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/12 px-2.5 py-1 text-[11px]">
                  <CloudCog className="h-3.5 w-3.5" strokeWidth={2} />
                  {hasGoogle ? t('account.syncedGoogle') : t('account.storedOnDevice')}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3 p-5">
            {hasGoogle ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button
                  variant="outline"
                  onClick={syncNow}
                  disabled={syncing}
                  className="h-11 gap-2 rounded-xl text-[13px] font-medium"
                >
                  <RefreshCw className={cn('h-4 w-4', syncing && 'animate-spin')} strokeWidth={1.8} />
                  {syncing ? t('account.syncing') : t('account.syncNow')}
                </Button>
                <InstallAppButton />
                <Button
                  variant="outline"
                  onClick={signOutAll}
                  className="h-11 gap-2 rounded-xl text-[13px] font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.9} />
                  {t('account.signOut')}
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-secondary/50 p-4">
                <p className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                  <CloudCog className="h-4 w-4 text-primary" strokeWidth={1.9} />
                  {t('account.syncCardTitle')}
                </p>
                <p className="mt-1 text-[11.5px] leading-6 text-muted-foreground">
                  {t('account.syncCardDesc')}
                </p>
                <GoogleSignInButton className="mt-3 items-start" width={260} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <InstallAppButton />
                  <Button
                    variant="outline"
                    onClick={signOutAll}
                    className="h-11 gap-2 rounded-xl text-[13px] font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <LogOut className="h-4 w-4" strokeWidth={1.9} />
                    {t('account.signOut')}
                  </Button>
                </div>
              </div>
            )}

            {account && (
              <div className="rounded-xl border border-border bg-secondary/50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <KeyRound className="h-3.5 w-3.5" strokeWidth={1.9} />
                    {t('account.recoveryTitle')}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setRevealed((prev) => !prev)}
                      aria-label={revealed ? t('account.hideCode') : t('account.showCode')}
                      className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {revealed ? (
                        <EyeOff className="h-4 w-4" strokeWidth={1.8} />
                      ) : (
                        <Eye className="h-4 w-4" strokeWidth={1.8} />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={copyCode}
                      aria-label={t('account.copyCode')}
                      className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Copy className="h-4 w-4" strokeWidth={1.8} />
                    </button>
                  </div>
                </div>
                <p className="num mt-1.5 text-[20px] font-semibold tracking-[0.35em] text-foreground">
                  {revealed ? account.recoveryCode : '••••••'}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                  {t('account.memberSince', {
                    date: formatDate(new Date(`${account.createdAt.slice(0, 10)}T12:00:00`), {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    }),
                  })}
                </p>
              </div>
            )}

            <p className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-[hsl(var(--income))]" strokeWidth={2} />
              {t('account.storedFirst')}
            </p>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl border border-border bg-card p-5 md:p-6">
          <h2 className="text-[17px] font-semibold text-foreground">{t('account.googleTitle')}</h2>
          <p className="mt-1 text-[12px] leading-6 text-muted-foreground">
            {t('account.googleDesc')}
          </p>
          <GoogleSignInButton className="mt-4 items-start" width={300} />
          <p className="mt-3 flex items-start gap-1.5 text-[10.5px] leading-5 text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={2} />
            {t('account.googleNote')}
          </p>

          <div className="mt-5 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => setShowLocalAccount((prev) => !prev)}
              className="flex items-center gap-1.5 text-[12.5px] font-medium text-primary hover:underline"
            >
              <LogIn className="h-3.5 w-3.5" strokeWidth={2} />
              {showLocalAccount ? t('account.hide') : t('account.localToggle')}
            </button>
            <p className="mt-2 text-[11.5px] leading-6 text-muted-foreground">
              {t('account.localNote')}
            </p>

            {showLocalAccount && (
              <div className="mt-4 rounded-2xl border border-border bg-secondary/30 p-4">
                <AuthForm
                  initialMode={account ? 'signin' : 'register'}
                  showHeader={false}
                  reason={t('account.localReason')}
                  onDone={() => setShowLocalAccount(false)}
                />
              </div>
            )}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card p-2">
        <ProfileLink
          to="/statement"
          icon={<ScrollText className="h-4 w-4" strokeWidth={1.9} />}
          title={t('account.linkStatement')}
          hint={t('account.linkStatementHint')}
        />
        <ProfileLink
          to="/settings"
          icon={<SettingsIcon className="h-4 w-4" strokeWidth={1.9} />}
          title={t('account.linkSettings')}
          hint={t('account.linkSettingsHint')}
        />
        <ProfileLink
          to="/support"
          icon={<LifeBuoy className="h-4 w-4" strokeWidth={1.9} />}
          title={t('account.linkSupport')}
          hint={t('account.linkSupportHint')}
        />
        <ProfileLink
          to="/terms"
          icon={<FileText className="h-4 w-4" strokeWidth={1.9} />}
          title={t('account.linkTerms')}
          hint={t('account.linkTermsHint')}
        />
        <ProfileLink
          to="/privacy"
          icon={<ShieldCheck className="h-4 w-4" strokeWidth={1.9} />}
          title={t('account.linkPrivacy')}
          hint={t('account.linkPrivacyHint')}
        />
      </section>
    </div>
  );
}

function ProfileLink({
  to,
  icon,
  title,
  hint,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  hint: string;
}) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-medium text-foreground">{title}</span>
        <span className="mt-0.5 block text-[11.5px] text-muted-foreground">{hint}</span>
      </span>
      <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={2} />
    </Link>
  );
}
