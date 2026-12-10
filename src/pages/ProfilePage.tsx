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
  LogOut,
  ScrollText,
  Settings as SettingsIcon,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { AuthForm } from '@/components/AuthForm';
import { useLocalAccount } from '@/state/LocalAccountContext';
import { useAuth } from '@/contexts/AuthContext';
import { useLedger } from '@/state/LedgerContext';
import { shortDate } from '@/lib/ledger';

/**
 * «حسابي» — one source of truth for identity: an Atoms/Google session, a
 * device-local email + PIN account, or nobody signed in (unified login form).
 */
export default function ProfilePage() {
  const { account, signedIn, signOut } = useLocalAccount();
  const { user, logout } = useAuth();
  const { data } = useLedger();

  const [revealed, setRevealed] = useState(false);

  const hasLocalSession = Boolean(account) && signedIn;
  const isSignedIn = Boolean(user) || hasLocalSession;

  const displayName = account?.name || user?.name || data.settings.ownerName || 'مستخدم ميزان';
  const displayEmail = account?.email || user?.email || '';
  const syncLabel = user ? 'متزامن عبر Google' : 'محفوظ على هذا الجهاز';

  const signOutAll = () => {
    if (hasLocalSession) signOut();
    if (user) logout();
    toast.success('تم تسجيل الخروج');
  };

  const copyCode = async () => {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account.recoveryCode);
      toast.success('تم نسخ رمز الاستعادة');
    } catch {
      toast.error('تعذّر النسخ، اكتبه يدويًا');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">حسابي</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          حسابك على هذا الجهاز، ومزامنة اختيارية عبر Google بين أجهزتك.
        </p>
      </div>

      {isSignedIn ? (
        <section className="overflow-hidden rounded-3xl border border-border bg-card">
          <div className="bg-primary p-5 text-primary-foreground md:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary-foreground/12">
                <UserRound className="h-6 w-6" strokeWidth={1.8} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[17px] font-semibold">{displayName}</p>
                <p className="mt-0.5 truncate text-[12.5px] text-primary-foreground/75" dir="ltr">
                  {displayEmail || 'بدون بريد مسجّل'}
                </p>
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/12 px-2.5 py-1 text-[11px]">
                  <CloudCog className="h-3.5 w-3.5" strokeWidth={2} />
                  {syncLabel}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3 p-5">
            {account && (
              <div className="rounded-xl border border-border bg-secondary/50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <KeyRound className="h-3.5 w-3.5" strokeWidth={1.9} />
                    رمز الاستعادة
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setRevealed((prev) => !prev)}
                      aria-label={revealed ? 'إخفاء الرمز' : 'إظهار الرمز'}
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
                      aria-label="نسخ رمز الاستعادة"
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
                  عضو منذ {shortDate(account.createdAt.slice(0, 10))} — استخدم الرمز في «نسيت كلمة
                  السر؟» لتعيين رمز سري جديد.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={signOutAll}
                className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.9} />
                تسجيل الخروج
              </Button>
              <span className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-[hsl(var(--income))]" strokeWidth={2} />
                بياناتك محفوظة على جهازك أولًا.
              </span>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl border border-border bg-card p-5 md:p-6">
          <AuthForm initialMode={account ? 'signin' : 'register'} onDone={() => undefined} />
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card p-2">
        <ProfileLink
          to="/statement"
          icon={<ScrollText className="h-4 w-4" strokeWidth={1.9} />}
          title="كشف حساب"
          hint="فلترة بالحساب والنوع والفترة"
        />
        <ProfileLink
          to="/settings"
          icon={<SettingsIcon className="h-4 w-4" strokeWidth={1.9} />}
          title="الإعدادات"
          hint="العملة، الفئات، والبيانات التجريبية"
        />
        <ProfileLink
          to="/support"
          icon={<LifeBuoy className="h-4 w-4" strokeWidth={1.9} />}
          title="الدعم الفني"
          hint="افتح تذكرة وتابع حالتها"
        />
        <ProfileLink
          to="/terms"
          icon={<FileText className="h-4 w-4" strokeWidth={1.9} />}
          title="الشروط والأحكام"
          hint="استخدام الخدمة وإخلاء المسؤولية المالية"
        />
        <ProfileLink
          to="/privacy"
          icon={<ShieldCheck className="h-4 w-4" strokeWidth={1.9} />}
          title="سياسة الخصوصية"
          hint="حماية البيانات المالية وحقوقك"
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