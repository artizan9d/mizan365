import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, CloudCog, Database, Download, Info, Pencil, Plus, RefreshCw, ShieldCheck, Smartphone, Tags, Trash2, Upload, UserRound } from 'lucide-react';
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
import { CategoryFormDialog } from '@/components/CategoryFormDialog';
import { categoryIcon } from '@/lib/icons';
import {
  CURRENCIES,
  CURRENCY_ORDER,
  DEFAULT_CATEGORIES,
  type Category,
  type CurrencyCode,
  type TxType,
} from '@/lib/ledger';
import { buildBackupFile, parseBackupFile, toSnapshot } from '@/lib/storage';
import { fetchRemoteLedger, pushRemoteLedger } from '@/lib/sync';
import { isPlatformOwnerEmail, platformApi } from '@/lib/platform';

const DEFAULT_CATEGORY_IDS = new Set(DEFAULT_CATEGORIES.map((category) => category.id));

export default function SettingsPage() {
  const { data, updateSettings, resetAll, loadDemo, startFresh, applyRemote, deleteCategory } = useLedger();
  const { settings } = data;
  const { user, loading, logout } = useAuth();
  const { canInstall, isIOS } = usePWAInstall();
  const [name, setName] = useState(settings.ownerName);
  const [appName, setAppName] = useState(settings.appName);
  const [confirmReset, setConfirmReset] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [categoryTab, setCategoryTab] = useState<TxType>('expense');
  const [categoryAddOpen, setCategoryAddOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<Category | null>(null);
  const [isOwner, setIsOwner] = useState(false);

  const tabCategories = data.categories.filter((category) => category.type === categoryTab);

  // Reveal the platform management entry only to the verified owner.
  useEffect(() => {
    let alive = true;
    if (!user) {
      setIsOwner(false);
      return;
    }
    const emailOwner = isPlatformOwnerEmail(user.email);
    platformApi
      .identity()
      .then((identity) => {
        if (alive) setIsOwner(Boolean(identity?.is_owner) || emailOwner);
      })
      .catch(() => {
        if (alive) setIsOwner(emailOwner);
      });
    return () => {
      alive = false;
    };
  }, [user]);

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

  const importInputRef = useRef<HTMLInputElement>(null);

  const exportBackup = () => {
    try {
      const blob = new Blob([JSON.stringify(buildBackupFile(data), null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `mizan365-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('تم تنزيل النسخة الاحتياطية');
    } catch {
      toast.error('تعذّر إنشاء النسخة الاحتياطية');
    }
  };

  const importBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const restored = parseBackupFile(await file.text());
      if (!restored) {
        toast.error('ملف النسخة الاحتياطية غير صالح');
        return;
      }
      applyRemote(restored);
      toast.success('تم استيراد النسخة الاحتياطية');
    } catch {
      toast.error('تعذّر قراءة الملف');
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

      {isOwner && (
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" strokeWidth={1.9} />
            <h2 className="text-[15px] font-semibold text-foreground">إدارة المنصة</h2>
          </div>
          <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
            إحصاءات المنصة، مواضع الإعلانات، تذاكر الدعم، ونصوص الصفحات العامة — متاحة لبريد المالك
            المعتمد فقط.
          </p>
          <Button
            asChild
            className="mt-4 h-11 w-full gap-2 rounded-xl text-[13px] font-semibold sm:w-auto"
          >
            <Link to="/admin">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.9} />
              إدارة المنصة
            </Link>
          </Button>
        </section>
      )}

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
          <Tags className="h-4 w-4 text-primary" strokeWidth={1.9} />
          <h2 className="text-[15px] font-semibold text-foreground">إدارة الفئات</h2>
          <Link
            to="/budgets"
            className="mr-auto inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline"
          >
            إدارة سقف الميزانية
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>
        <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
          أضف فئاتك وعدّل أسماءها وأيقوناتها، واحذف المضافة منها مع نقل حركاتها إلى فئة افتراضية
          من النوع نفسه.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
          {(['expense', 'income'] as TxType[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setCategoryTab(value)}
              aria-pressed={categoryTab === value}
              className={cn(
                'h-10 rounded-lg text-[13px] font-semibold transition-colors',
                categoryTab === value
                  ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(20,35,31,0.08)]'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {value === 'expense' ? 'فئات المصروف' : 'فئات الدخل'}
            </button>
          ))}
        </div>

        <div className="mt-3 flex justify-end">
          <Button
            variant="outline"
            onClick={() => setCategoryAddOpen(true)}
            className="h-9 gap-1.5 rounded-lg px-3 text-[12px] font-medium"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            فئة جديدة
          </Button>
        </div>

        <ul className="mt-3 divide-y divide-border">
          {tabCategories.map((category) => {
            const Icon = categoryIcon(category.icon);
            const isCustom = !DEFAULT_CATEGORY_IDS.has(category.id);
            return (
              <li key={category.id} className="flex items-center gap-3 py-3">
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                  style={{ backgroundColor: `${category.color}14`, color: category.color }}
                  aria-hidden
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium text-foreground">{category.name}</p>
                  <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                    {isCustom ? 'فئة مخصّصة' : 'فئة افتراضية'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCategory(category)}
                  aria-label={`تعديل ${category.name}`}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteCategory(category)}
                    aria-label={`حذف ${category.name}`}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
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

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Button
            variant="outline"
            onClick={exportBackup}
            className="h-11 gap-2 rounded-xl text-[13px] font-medium"
          >
            <Download className="h-4 w-4" strokeWidth={1.8} />
            تصدير نسخة احتياطية (JSON)
          </Button>
          <Button
            variant="outline"
            onClick={() => importInputRef.current?.click()}
            className="h-11 gap-2 rounded-xl text-[13px] font-medium"
          >
            <Upload className="h-4 w-4" strokeWidth={1.8} />
            استيراد نسخة احتياطية
          </Button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={importBackup}
          />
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

      <CategoryFormDialog
        open={categoryAddOpen || Boolean(editingCategory)}
        onOpenChange={(open) => {
          if (!open) {
            setCategoryAddOpen(false);
            setEditingCategory(null);
          }
        }}
        type={editingCategory?.type ?? categoryTab}
        category={editingCategory}
        onSaved={() => {
          setCategoryAddOpen(false);
          setEditingCategory(null);
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(pendingDeleteCategory)}
        onOpenChange={(open) => !open && setPendingDeleteCategory(null)}
        title="حذف الفئة؟"
        description={`ستُحذف الفئة «${pendingDeleteCategory?.name ?? ''}» وتُنقل حركاتها السابقة تلقائيًا إلى فئة افتراضية من النوع نفسه. لا يمكن التراجع.`}
        confirmLabel="حذف الفئة"
        onConfirm={() => {
          if (pendingDeleteCategory) {
            const ok = deleteCategory(pendingDeleteCategory.id);
            toast[ok ? 'success' : 'error'](
              ok ? 'تم حذف الفئة ونقل حركاتها' : 'لا يمكن حذف آخر فئة في هذا النوع',
            );
          }
          setPendingDeleteCategory(null);
        }}
      />
    </div>
  );
}