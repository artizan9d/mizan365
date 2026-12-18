import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRightLeft, Check, CloudCog, CreditCard, Database, Download, Info, Languages, Pencil, Plus, RefreshCw, ShieldCheck, Smartphone, Tags, Trash2, Upload, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { useAuth } from '@/contexts/AuthContext';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { InstallAppButton } from '@/components/InstallAppButton';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useI18n } from '@/i18n';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { AlertSettingsCard } from '@/components/AlertSettingsCard';
import { CardMigrationDialog } from '@/components/CardMigrationDialog';
import { CategoryFormDialog } from '@/components/CategoryFormDialog';
import { categoryIcon } from '@/lib/icons';
import {
  CURRENCIES,
  CURRENCY_ORDER,
  DEFAULT_CATEGORIES,
  getCategoryDisplayName,
  type Category,
  type CurrencyCode,
  type TxType,
} from '@/lib/ledger';
import { buildBackupFile, parseBackupFile } from '@/lib/storage';
import { pullFromCloudNow } from '@/lib/sync';
import { syncLabel, useCloudSyncState } from '@/components/SyncBridge';
import { isPlatformOwnerEmail, platformApi } from '@/lib/platform';

const DEFAULT_CATEGORY_IDS = new Set(DEFAULT_CATEGORIES.map((category) => category.id));

export default function SettingsPage() {
  const { data, updateSettings, resetAll, loadDemo, startFresh, previous, restore, deleteCategory } = useLedger();
  const { settings } = data;
  const [candidate, setCandidate] = useState<typeof data | null>(null);
  const [undo, setUndo] = useState<typeof data | null>(null);
  useEffect(() => { setUndo(previous()); }, [previous, data]);
  const { user, loading, logout } = useAuth();
  const { t, formatDate } = useI18n();
  const { canInstall, isIOS } = usePWAInstall();
  const [name, setName] = useState(settings.ownerName);
  const [appName, setAppName] = useState(settings.appName);
  const [confirmReset, setConfirmReset] = useState(false);
  const sync = useCloudSyncState();
  const [syncing, setSyncing] = useState(false);
  const busy = syncing || sync.phase === 'pulling' || sync.phase === 'pushing';
  const [categoryTab, setCategoryTab] = useState<TxType>('expense');
  const [categoryAddOpen, setCategoryAddOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<Category | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [migrationOpen, setMigrationOpen] = useState(false);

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

  const [confirmRestore, setConfirmRestore] = useState(false);
  const syncNow = async (force = false) => {
    setSyncing(true);
    try {
      await pullFromCloudNow(force);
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
      toast.success(t('settings.toast.backupDownloaded'));
    } catch {
      toast.error(t('settings.toast.backupError'));
    }
  };

  const importBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const restored = parseBackupFile(await file.text());
      if (!restored) {
        toast.error(t('settings.toast.invalidBackup'));
        return;
      }
      setCandidate(restored);
    } catch {
      toast.error(t('settings.toast.readError'));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">{t('settings.title')}</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">{t('settings.subtitle')}</p>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Languages className="h-4 w-4 text-primary" strokeWidth={1.9} />
          <h2 className="text-[15px] font-semibold text-foreground">{t('language.label')}</h2>
        </div>
        <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
          {t('language.description')}
        </p>
        <div className="mt-3 max-w-sm">
          <LanguageSwitcher />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <CloudCog className="h-4 w-4 text-primary" strokeWidth={1.9} />
          <h2 className="text-[15px] font-semibold text-foreground">{t('settings.syncTitle')}</h2>
        </div>

        {loading ? (
          <p className="mt-3 text-[13px] text-muted-foreground">{t('settings.checkingLogin')}</p>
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
              <span
                className={cn(
                  'ms-auto shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium',
                  sync.phase === 'error'
                    ? 'bg-destructive/10 text-destructive'
                    : 'bg-[hsl(var(--income))]/10 text-[hsl(var(--income))]',
                )}
              >
                {t(syncLabel(sync.phase))}
              </span>
            </div>
            <div className="mt-3 space-y-1 rounded-xl border p-3 text-xs text-muted-foreground" role="status">
              <p>{t('sync.lastChange')} · {Date.parse(data.updatedAt) > 0 ? formatDate(data.updatedAt, {dateStyle:'short',timeStyle:'short'}) : '—'}</p>
              <p>{t('sync.lastSuccess')} · {sync.lastSyncedAt ? formatDate(sync.lastSyncedAt,{dateStyle:'short',timeStyle:'short'}) : '—'}</p>
              {sync.phase === 'error' && !sync.lastFailure && <p className="text-destructive">{t('sync.conflict')}</p>}
            </div>
            <ConfirmDeleteDialog open={confirmRestore} onOpenChange={setConfirmRestore}
              title={t('sync.restore')} description={t('sync.restoreWarning')}
              confirmLabel={t('sync.restore')} onConfirm={() => {if (!busy) void syncNow(true);}} />
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button
                variant="outline"
                onClick={() => syncNow()}
                disabled={busy}
                className="h-11 gap-2 rounded-xl text-[13px] font-medium"
              >
                <RefreshCw className={cn('h-4 w-4', busy && 'animate-spin')} strokeWidth={1.8} />
                {busy ? t('settings.syncing') : t('settings.syncNow')}
              </Button>
              <Button variant="outline" onClick={() => setConfirmRestore(true)} disabled={busy} className="h-11 rounded-xl text-[13px]">
                {t('sync.restore')}
              </Button>
              <Button
                variant="outline"
                onClick={() => logout()}
                className="h-11 gap-2 rounded-xl text-[13px] font-medium"
              >
                {t('settings.logout')}
              </Button>
            </div>
            <p className="mt-3 text-[11.5px] leading-6 text-muted-foreground">
              {sync.lastFailure === 'offline'
                ? t('auth.syncOffline')
                : sync.lastFailure === 'session'
                  ? t('auth.syncSessionExpired')
                  : t('settings.syncHint')}
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
              {t('settings.signInHint')}
            </p>
            <GoogleSignInButton className="mt-3 w-full" />
          </>
        )}
      </section>

      <AlertSettingsCard />

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-primary" strokeWidth={1.9} />
          <h2 className="text-[15px] font-semibold text-foreground">{t('migration.title')}</h2>
        </div>
        <p className="mt-1 text-[13px] leading-6 text-muted-foreground">{t('migration.desc')}</p>
        <Button
          variant="outline"
          onClick={() => setMigrationOpen(true)}
          className="mt-4 h-11 gap-2 rounded-xl text-[13px] font-medium"
        >
          <ArrowRightLeft className="h-4 w-4" strokeWidth={1.8} />
          {t('migration.button')}
        </Button>
      </section>

      <CardMigrationDialog open={migrationOpen} onOpenChange={setMigrationOpen} />

      {isOwner && (
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" strokeWidth={1.9} />
            <h2 className="text-[15px] font-semibold text-foreground">{t('settings.adminTitle')}</h2>
          </div>
          <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
            {t('settings.adminDesc')}
          </p>
          <Button
            asChild
            className="mt-4 h-11 w-full gap-2 rounded-xl text-[13px] font-semibold sm:w-auto"
          >
            <Link to="/admin">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.9} />
              {t('settings.adminButton')}
            </Link>
          </Button>
        </section>
      )}

      {canInstall && (
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-primary" strokeWidth={1.9} />
            <h2 className="text-[15px] font-semibold text-foreground">{t('settings.installTitle')}</h2>
          </div>
          <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
            {isIOS ? t('settings.installIos') : t('settings.installOther')}
          </p>
          <div className="mt-3">
            <InstallAppButton />
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <UserRound className="h-4 w-4 text-primary" strokeWidth={1.9} />
          <h2 className="text-[15px] font-semibold text-foreground">{t('settings.profileTitle')}</h2>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="set-name" className="text-[13px] text-muted-foreground">
              {t('settings.nameLabel')}
            </Label>
            <Input
              id="set-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('settings.namePlaceholder')}
              className="h-11 rounded-xl"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="set-app" className="text-[13px] text-muted-foreground">
              {t('settings.appNameLabel')}
            </Label>
            <Input
              id="set-app"
              value={appName}
              onChange={(event) => setAppName(event.target.value)}
              placeholder={t('settings.appNamePlaceholder')}
              className="h-11 rounded-xl"
            />
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <span className="block text-[13px] text-muted-foreground">
            {t('settings.currencyLabel', { count: CURRENCY_ORDER.length })}
          </span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CURRENCY_ORDER.map((code: CurrencyCode) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  updateSettings({ currency: code });
                  toast.success(
                    t('settings.toast.currencyChanged', { currency: CURRENCIES[code].label }),
                  );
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
            updateSettings({ ownerName: name.trim(), appName: appName.trim() || t('common.appDefaultName') });
            toast.success(t('settings.toast.profileSaved'));
          }}
          className="mt-5 h-11 rounded-xl px-5 text-sm font-semibold"
        >
          {t('settings.saveChanges')}
        </Button>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Tags className="h-4 w-4 text-primary" strokeWidth={1.9} />
          <h2 className="text-[15px] font-semibold text-foreground">{t('settings.categoriesTitle')}</h2>
          <Link
            to="/budgets"
            className="mr-auto inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline"
          >
            {t('settings.budgetsLink')}
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>
        <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
          {t('settings.categoriesDesc')}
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
              {value === 'expense'
                ? t('settings.tab.expenseCategories')
                : t('settings.tab.incomeCategories')}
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
            {t('settings.newCategory')}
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
                  <p className="truncate text-[14px] font-medium text-foreground">{getCategoryDisplayName(category)}</p>
                  <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                    {isCustom ? t('settings.customCategory') : t('settings.defaultCategory')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCategory(category)}
                  aria-label={t('settings.editCategoryAria', { name: getCategoryDisplayName(category) })}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteCategory(category)}
                    aria-label={t('settings.deleteCategoryAria', { name: getCategoryDisplayName(category) })}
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
          <h2 className="text-[15px] font-semibold text-foreground">{t('settings.dataTitle')}</h2>
        </div>
        <p className="mt-1 text-[13px] leading-6 text-muted-foreground">
          {t('settings.dataSummary', {
            transactions: data.transactions.length,
            accounts: data.accounts.length,
            recurring: data.recurring.length,
            debts: data.debts.length,
          })}
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Button
            variant="outline"
            onClick={() => {
              loadDemo();
              toast.success(t('settings.toast.demoLoaded'));
            }}
            className="h-11 gap-2 rounded-xl text-[13px] font-medium"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.8} />
            {t('settings.loadDemo')}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              if (!window.confirm(t('settings.reset.desc')) || !startFresh()) return;
              toast.success(t('settings.toast.freshStarted'));
            }}
            className="h-11 gap-2 rounded-xl text-[13px] font-medium"
          >
            {t('settings.startFresh')}
          </Button>
          <Button
            variant="outline"
            onClick={() => setConfirmReset(true)}
            className="h-11 gap-2 rounded-xl border-destructive/40 text-[13px] font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.8} />
            {t('settings.deleteAll')}
          </Button>
        </div>

        <section className="mt-5 space-y-3 rounded-2xl bg-gradient-to-br from-[#101d32] to-[#075c56] p-5 text-white">
          <h3 className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="size-5 text-teal-200" /> نقطة الاستعادة المحلية
          </h3>
          <p className="text-xs leading-6 text-teal-50">
            {user ? 'هذا السجل خاص بالحساب الحالي. لنقل بيانات قديمة، صدّرها من وضع الضيف ثم استورد الملف هنا.' :
              'أنت في وضع الضيف. صدّر بياناتك قبل تسجيل الدخول لنقلها إلى حسابك.'}
          </p>
          {undo ? <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/10 p-3 text-sm">
              <div>
                <p>{new Date(undo.updatedAt).toLocaleString('ar-EG')}</p>
                <p className="mt-1 text-xs text-teal-100">{undo.transactions.length} حركة · {undo.bills.length} فاتورة</p>
              </div>
              <Button variant="secondary" onClick={() => setCandidate(undo)}>استعادة النسخة السابقة</Button>
            </div>
          </> : <p className="text-xs text-teal-100">ستظهر نسخة سابقة بعد تعديل السجل المحفوظ.</p>}
          <p className="text-xs leading-5 text-teal-100">نحتفظ بنسخة واحدة على هذا الجهاز. مسح بيانات المتصفح أو حذف جميع البيانات يزيلها. احتفظ بملف التصدير في مكان آمن.</p>
        </section>
        <ConfirmDeleteDialog
          open={!!candidate}
          onOpenChange={open => { if (!open) setCandidate(null); }}
          title="استعادة السجل المالي"
          description={`ستحل النسخة المختارة (${candidate?.transactions.length} حركة، ${candidate?.bills.length} فاتورة) محل السجل الحالي وقد تتم مزامنتها مع أجهزتك. هل تريد المتابعة؟`}
          confirmLabel="تأكيد الاستعادة"
          onConfirm={() => {
            if (candidate && restore(candidate)) toast.success(t('settings.toast.importedBackup'));
            setCandidate(null);
          }}
        />
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Button
            variant="outline"
            onClick={exportBackup}
            className="h-11 gap-2 rounded-xl text-[13px] font-medium"
          >
            <Download className="h-4 w-4" strokeWidth={1.8} />
            {t('settings.exportBackup')}
          </Button>
          <Button
            variant="outline"
            onClick={() => importInputRef.current?.click()}
            className="h-11 gap-2 rounded-xl text-[13px] font-medium"
          >
            <Upload className="h-4 w-4" strokeWidth={1.8} />
            {t('settings.importBackup')}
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
          {t('settings.dataNote')}
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-primary" strokeWidth={1.8} />
          <h2 className="text-[15px] font-semibold text-foreground">{t('settings.calcTitle')}</h2>
        </div>
        <ul className="mt-3 space-y-2 text-[13px] leading-6 text-muted-foreground">
          <li>{t('settings.calc1')}</li>
          <li>{t('settings.calc2')}</li>
          <li>{t('settings.calc3')}</li>
          <li>{t('settings.calc4')}</li>
          <li>{t('settings.calc5')}</li>
        </ul>
      </section>

      <ConfirmDeleteDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t('settings.reset.title')}
        description={t('settings.reset.desc')}
        confirmLabel={t('settings.reset.confirm')}
        onConfirm={() => {
          if (!resetAll()) return;
          setConfirmReset(false);
          setName('');
          setAppName(t('common.appDefaultName'));
          toast.success(t('settings.toast.dataDeleted'));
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
        title={t('settings.deleteCategory.title')}
        description={t('settings.deleteCategory.desc', { name: pendingDeleteCategory?.name ?? '' })}
        confirmLabel={t('settings.deleteCategory.confirm')}
        onConfirm={() => {
          if (pendingDeleteCategory) {
            const ok = deleteCategory(pendingDeleteCategory.id);
            toast[ok ? 'success' : 'error'](
              ok ? t('settings.toast.categoryDeleted') : t('settings.toast.lastCategory'),
            );
          }
          setPendingDeleteCategory(null);
        }}
      />
    </div>
  );
}