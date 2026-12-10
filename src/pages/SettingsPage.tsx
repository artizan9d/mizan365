import { useState } from 'react';
import { Check, CloudCog, Database, Info, RefreshCw, Smartphone, Trash2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { useAuth } from '@/contexts/AuthContext';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { InstallAppButton } from '@/components/InstallAppButton';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { CURRENCIES, CURRENCY_ORDER, type CurrencyCode } from '@/lib/ledger';
import { toSnapshot } from '@/lib/storage';
import { fetchRemoteLedger, pushRemoteLedger } from '@/lib/sync';

export default function SettingsPage() {
  const { data, updateSettings, resetAll, loadDemo, startFresh, applyRemote } = useLedger();
  const { settings } = data;
  const { user, loading, logout } = useAuth();
  const { canInstall, isIOS } = usePWAInstall();
  const [name, setName] = useState(settings.ownerName);
  const [appName, setAppName] = useState(settings.appName);
  const [confirmReset, setConfirmReset] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const syncNow = async () => {
    setSyncing(true);
    try {
      const remote = await fetchRemoteLedger();
      if (remote) {
        applyRemote(remote);
        toast.success('تم تحديث البيانات من السحابة');
      } else {
        await pushRemoteLedger(toSnapshot(data));
        toast.success('تم رفع بياناتك إلى السحابة');
      }
    } catch {
      toast.error('تعذّرت المزامنة الآن، حاول مرة أخرى');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">الإعدادات</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          حسابك، عملتك، وبياناتك — في مكان واحد.
        </p>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <CloudCog className="h-4 w-4 text-primary" strokeWidth={1.9} />
          <h2 className="text-[15px] font-semibold text-foreground">المزامنة عبر Google</h2>
        </div>

        {loading ? (
          <p className="mt-3 text-[13px] text-muted-foreground">جارٍ التحقق من حالة الدخول...</p>
        ) : user ? (
          <>
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-secondary/60 p-3">
              {user.picture ? (
                <img
                  src={user.picture}
                  alt={user.name || user.email}
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-[13px] font-semibold text-primary-foreground">
                  {(user.name || user.email).trim().charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-foreground">
                  {user.name || settings.ownerName || user.email}
                </p>
                <p className="truncate text-[11.5px] text-muted-foreground">{user.email}</p>
              </div>
              <span className="ms-auto shrink-0 rounded-full bg-[hsl(var(--income))]/10 px-2.5 py-1 text-[11px] font-medium text-[hsl(var(--income))]">
                مُزامَن
              </span>
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                onClick={syncNow}
                disabled={syncing}
                className="h-11 gap-2 rounded-xl text-[13px] font-medium"
              >
                <RefreshCw className={cn('h-4 w-4', syncing && 'animate-spin')} strokeWidth={1.8} />
                {syncing ? 'جارٍ المزامنة...' : 'مزامنة الآن'}
              </Button>
              <Button
                variant="outline"
                onClick={() => logout()}
                className="h-11 gap-2 rounded-xl text-[13px] font-medium"
              >
                تسجيل الخروج
              </Button>
            </div>
            <p className="mt-3 text-[11.5px] leading-6 text-muted-foreground">
              كل تعديل يُرفع تلقائيًا. وعند تسجيل الدخول على جهاز آخر، ينزل أحدث نسخة من دفترك.
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
              سجّل الدخول بحساب Google لمزامنة مصاريفك بين الهاتف والحاسوب تلقائيًا. بياناتك
              الحالية سترتبط بحسابك عند أول دخول.
            </p>
            <GoogleSignInButton className="mt-3 w-full" />
          </>
        )}
      </section>

      {canInstall && (
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-primary" strokeWidth={1.9} />
            <h2 className="text-[15px] font-semibold text-foreground">تثبيت التطبيق</h2>
          </div>
          <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
            {isIOS
              ? 'على iPhone / iPad: اضغط زر «مشاركة» في المتصفح ثم اختر «إضافة إلى الشاشة الرئيسية».'
              : 'ثبّت «ميزان» كتطبيق على جهازك لتفتحه بسرعة من الشاشة الرئيسية.'}
          </p>
          <div className="mt-3">
            <InstallAppButton />
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <UserRound className="h-4 w-4 text-primary" strokeWidth={1.9} />
          <h2 className="text-[15px] font-semibold text-foreground">ملفك</h2>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="set-name" className="text-[13px] text-muted-foreground">
              اسمك
            </Label>
            <Input
              id="set-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="مثال: أحمد"
              className="h-11 rounded-xl"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="set-app" className="text-[13px] text-muted-foreground">
              اسم التطبيق
            </Label>
            <Input
              id="set-app"
              value={appName}
              onChange={(event) => setAppName(event.target.value)}
              placeholder="ميزان"
              className="h-11 rounded-xl"
            />
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <span className="block text-[13px] text-muted-foreground">
            العملة ({CURRENCY_ORDER.length} عملة)
          </span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CURRENCY_ORDER.map((code: CurrencyCode) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  updateSettings({ currency: code });
                  toast.success(`تم تغيير العملة إلى ${CURRENCIES[code].label}`);
                }}
                aria-pressed={settings.currency === code}
                className={cn(
                  'flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-[12.5px] font-medium transition-colors',
                  settings.currency === code
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-foreground hover:bg-secondary',
                )}
              >
                {settings.currency === code && <Check className="h-3.5 w-3.5" strokeWidth={2.4} />}
                <span className="truncate">{CURRENCIES[code].label}</span>
              </button>
            ))}
          </div>
        </div>

        <Button
          onClick={() => {
            updateSettings({ ownerName: name.trim(), appName: appName.trim() || 'ميزان' });
            toast.success('تم حفظ بياناتك');
          }}
          className="mt-5 h-11 rounded-xl px-5 text-sm font-semibold"
        >
          حفظ التغييرات
        </Button>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-primary" strokeWidth={1.9} />
          <h2 className="text-[15px] font-semibold text-foreground">البيانات</h2>
        </div>
        <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
          لديك {data.transactions.length} حركة، {data.accounts.length} حسابات،{' '}
          {data.recurring.length} قاعدة متكررة، و{data.debts.length} التزام.
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Button
            variant="outline"
            onClick={() => {
              loadDemo();
              toast.success('تم تحميل البيانات التجريبية');
            }}
            className="h-11 gap-2 rounded-xl text-[13px] font-medium"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.8} />
            تحميل بيانات تجريبية
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              startFresh();
              toast.success('بدأت بدفتر فارغ');
            }}
            className="h-11 gap-2 rounded-xl text-[13px] font-medium"
          >
            دفتر فارغ
          </Button>
          <Button
            variant="outline"
            onClick={() => setConfirmReset(true)}
            className="h-11 gap-2 rounded-xl border-destructive/40 text-[13px] font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.8} />
            حذف كل البيانات
          </Button>
        </div>

        <p className="mt-3 text-[11.5px] leading-6 text-muted-foreground">
          تُحفظ نسخة على هذا المتصفح دائمًا، ونسخة سحابية عند تسجيل الدخول.
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-primary" strokeWidth={1.8} />
          <h2 className="text-[15px] font-semibold text-foreground">كيف تُحسب الأرقام؟</h2>
        </div>
        <ul className="mt-3 space-y-2 text-[13px] leading-6 text-muted-foreground">
          <li>• رصيد الحساب = الرصيد الافتتاحي + الدخل − المصروف + التحويلات الداخلة − الخارجة.</li>
          <li>• رصيد الشهر = دخل الشهر − مصروف الشهر (التحويلات لا تُحسب مصروفًا).</li>
          <li>• نسبة التوفير = رصيد الشهر ÷ دخل الشهر.</li>
          <li>• الميزانية تخص كل شهر على حدة ولا تُرحّل للشهر التالي.</li>
          <li>• المتبقي في الالتزام = المبلغ الإجمالي − مجموع الدفعات.</li>
        </ul>
      </section>

      <ConfirmDeleteDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="حذف كل البيانات؟"
        description="ستُحذف كل الحركات والحسابات والقواعد المتكررة والالتزامات نهائيًا، وتعود الفئات الافتراضية. لا يمكن التراجع."
        confirmLabel="حذف الكل"
        onConfirm={() => {
          resetAll();
          setConfirmReset(false);
          setName('');
          setAppName('ميزان');
          toast.success('تم حذف البيانات');
        }}
      />
    </div>
  );
}