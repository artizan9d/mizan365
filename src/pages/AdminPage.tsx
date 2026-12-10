import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  FileText,
  LayoutDashboard,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  TicketIcon,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import {
  platformApi,
  errorMessage,
  isPlatformOwnerEmail,
  TICKET_STATUS_LABELS,
  type AdSlot,
  type LegalPage,
  type PlatformStats,
  type SupportTicket,
  type TicketStatus,
} from '@/lib/platform';

type Tab = 'overview' | 'ads' | 'tickets' | 'legal';

const TABS: { value: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { value: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
  { value: 'ads', label: 'الإعلانات', icon: Megaphone },
  { value: 'tickets', label: 'الدعم', icon: TicketIcon },
  { value: 'legal', label: 'النصوص القانونية', icon: FileText },
];

const LEGAL_SLUGS = [
  { slug: 'terms', label: 'الشروط والأحكام' },
  { slug: 'privacy', label: 'سياسة الخصوصية' },
  { slug: 'support', label: 'نص صفحة الدعم' },
];

const PLACEMENTS = [
  { value: 'home_summary', label: 'أسفل ملخص الرئيسية' },
  { value: 'reports_top', label: 'أعلى صفحة التقارير' },
  { value: 'support_footer', label: 'أسفل صفحة الدعم' },
];

interface AdDraft {
  id?: number;
  slot_key: string;
  title: string;
  placement: string;
  content: string;
  html_code: string;
  link_url: string;
  active: boolean;
  sort_order: number;
}

const EMPTY_DRAFT: AdDraft = {
  slot_key: '',
  title: '',
  placement: PLACEMENTS[0].value,
  content: '',
  html_code: '',
  link_url: '',
  active: false,
  sort_order: 10,
};

const STATS_KEYS: (keyof PlatformStats)[] = [
  'total_users',
  'active_users',
  'synced_ledgers',
  'open_tickets',
  'reviewing_tickets',
  'closed_tickets',
  'active_ads',
  'updates_last_30d',
];

/** Coerce any server value to a safe finite number. */
const num = (value: unknown): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Never trust the server shape: return null unless it looks like real stats. */
const toStats = (value: unknown): PlatformStats | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!STATS_KEYS.some((key) => key in record)) return null;
  return {
    total_users: num(record.total_users),
    active_users: num(record.active_users),
    synced_ledgers: num(record.synced_ledgers),
    open_tickets: num(record.open_tickets),
    reviewing_tickets: num(record.reviewing_tickets),
    closed_tickets: num(record.closed_tickets),
    active_ads: num(record.active_ads),
    updates_last_30d: num(record.updates_last_30d),
  };
};

/** Guard list endpoints so a 401/403/partial payload never crashes the page. */
const toArray = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();

  const [tab, setTab] = useState<Tab>('overview');
  const [isOwner, setIsOwner] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [ads, setAds] = useState<AdSlot[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [legal, setLegal] = useState<LegalPage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      // The owner email is a guaranteed fallback, so a failing identity call
      // never locks the real owner out of the panel.
      let owner = isPlatformOwnerEmail(user?.email);
      try {
        const identity = await platformApi.identity();
        owner = Boolean(identity?.is_owner) || owner;
      } catch {
        // Server unreachable or rejected: keep the email-based fallback.
      }
      setIsOwner(owner);
      if (!owner) return;

      const [statsResult, adsResult, ticketsResult, legalResult] = await Promise.allSettled([
        platformApi.stats(),
        platformApi.adminAds(),
        platformApi.allTickets(),
        platformApi.legal(),
      ]);

      setStats(statsResult.status === 'fulfilled' ? toStats(statsResult.value) : null);
      setAds(adsResult.status === 'fulfilled' ? toArray<AdSlot>(adsResult.value) : []);
      setTickets(ticketsResult.status === 'fulfilled' ? toArray<SupportTicket>(ticketsResult.value) : []);
      setLegal(legalResult.status === 'fulfilled' ? toArray<LegalPage>(legalResult.value) : []);

      const failures = [statsResult, adsResult, ticketsResult, legalResult].filter(
        (result): result is PromiseRejectedResult => result.status === 'rejected',
      );
      if (failures.length > 0) {
        setError(
          errorMessage(failures[0].reason, 'تعذّر تحميل بيانات الإدارة من الخادم'),
        );
      }
    } catch (caught) {
      setError(errorMessage(caught, 'تعذّر تحميل لوحة الإدارة'));
    } finally {
      setBusy(false);
      setChecking(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setChecking(false);
      setIsOwner(false);
      return;
    }
    void loadAll();
  }, [authLoading, user, loadAll]);

  if (authLoading || checking) {
    return (
      <div className="flex items-center gap-2 py-16 text-[13px] text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        جارٍ التحقق من صلاحيات المالك…
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-border bg-card p-7 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary">
          <ShieldCheck className="h-6 w-6" strokeWidth={1.8} />
        </span>
        <h1 className="mt-3 text-[18px] font-semibold text-foreground">لوحة مالك المنصة</h1>
        <p className="mt-1.5 text-[12.5px] leading-7 text-muted-foreground">
          هذه المنطقة مخصّصة لبريد المالك المعتمد. سجّل الدخول بالحساب الصحيح للوصول إلى الإحصاءات
          والإعلانات وتذاكر الدعم.
        </p>
        {user ? (
          <p className="mt-3 rounded-lg bg-secondary px-3 py-2 text-[12px] text-muted-foreground" dir="ltr">
            {user.email}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {!user && (
            <GoogleSignInButton className="w-full" />
          )}
          <Button asChild variant="outline" className="h-10 rounded-xl px-4 text-[12.5px] font-medium">
            <Link to="/">العودة للرئيسية</Link>
          </Button>
        </div>
        {error && <p className="mt-3 text-[12px] text-destructive">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[22px] font-semibold text-foreground md:text-[26px]">
            لوحة مالك المنصة
            <BadgeCheck className="h-5 w-5 text-primary" strokeWidth={2} />
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            إحصاءات المنصة، مواضع الإعلانات، تذاكر الدعم، ونصوص الصفحات العامة.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => void loadAll()}
          disabled={busy}
          className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" strokeWidth={1.9} />
          )}
          تحديث
        </Button>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/10 px-3 py-2.5">
          <p className="flex min-w-0 items-start gap-2 text-[12.5px] leading-6 text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span className="min-w-0">{error}</span>
          </p>
          <Button
            variant="outline"
            onClick={() => void loadAll()}
            disabled={busy}
            className="h-8 shrink-0 gap-1.5 rounded-lg px-3 text-[12px] font-medium"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.9} />
            )}
            إعادة المحاولة
          </Button>
        </div>
      )}

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-secondary p-1">
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setTab(item.value)}
            aria-pressed={tab === item.value}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors',
              tab === item.value
                ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(20,35,31,0.08)]'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <item.icon className="h-4 w-4" strokeWidth={1.9} />
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && <OverviewTab stats={stats} />}
      {tab === 'ads' && (
        <AdsTab
          ads={ads}
          onChanged={(next) => setAds(next)}
          onError={setError}
        />
      )}
      {tab === 'tickets' && (
        <TicketsTab
          tickets={tickets}
          onChanged={(id, patch) =>
            setTickets((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)))
          }
          onError={setError}
        />
      )}
      {tab === 'legal' && (
        <LegalTab legal={legal} onSaved={(page) => setLegal((prev) => {
          const exists = prev.some((item) => item.slug === page.slug);
          return exists ? prev.map((item) => (item.slug === page.slug ? page : item)) : [...prev, page];
        })} onError={setError} />
      )}
    </div>
  );
}

function OverviewTab({ stats }: { stats: PlatformStats | null }) {
  if (!stats) {
    return <p className="text-[13px] text-muted-foreground">لا توجد إحصاءات بعد.</p>;
  }

  const cards = [
    {
      label: 'إجمالي المستخدمين',
      value: stats.total_users,
      hint: 'كل من سجّل الدخول للمنصة',
      icon: Users,
    },
    {
      label: 'نشطون آخر 30 يومًا',
      value: stats.active_users,
      hint: 'دخلوا خلال الشهر الأخير',
      icon: UserRound,
    },
    {
      label: 'دفاتر مزامَنة',
      value: stats.synced_ledgers,
      hint: 'نسخ سحابية محفوظة',
      icon: Database,
    },
    {
      label: 'تحديثات آخر 30 يومًا',
      value: stats.updates_last_30d,
      hint: 'دفاتر عُدّلت مؤخرًا',
      icon: RefreshCw,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-border bg-card p-4">
            <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <card.icon className="h-3.5 w-3.5 text-primary" strokeWidth={1.9} />
              {card.label}
            </p>
            <p className="num mt-1.5 text-[26px] font-semibold leading-tight text-foreground">
              {card.value.toLocaleString('en-US')}
            </p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
            <TicketIcon className="h-4 w-4 text-primary" strokeWidth={1.9} />
            حالة تذاكر الدعم
          </h2>
          <ul className="mt-3 space-y-2">
            {(
              [
                { key: 'open', label: 'مفتوحة', value: stats.open_tickets, tone: 'warn' },
                { key: 'reviewing', label: 'قيد المراجعة', value: stats.reviewing_tickets, tone: 'default' },
                { key: 'closed', label: 'مغلقة', value: stats.closed_tickets, tone: 'good' },
              ] as const
            ).map((row) => (
              <li key={row.key} className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2.5">
                <span className="flex items-center gap-2 text-[13px] text-foreground">
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      row.tone === 'warn'
                        ? 'bg-[hsl(var(--warn))]'
                        : row.tone === 'good'
                          ? 'bg-[hsl(var(--income))]'
                          : 'bg-primary',
                    )}
                  />
                  {row.label}
                </span>
                <span className="num text-[14px] font-semibold text-foreground">{row.value}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
            <Megaphone className="h-4 w-4 text-primary" strokeWidth={1.9} />
            حالة الإعلانات
          </h2>
          <p className="mt-3 flex items-baseline gap-2">
            <span className="num text-[32px] font-semibold text-foreground">{stats.active_ads}</span>
            <span className="text-[12.5px] text-muted-foreground">موضع إعلاني مفعّل الآن</span>
          </p>
          <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-secondary/60 px-3 py-2.5 text-[11.5px] leading-6 text-muted-foreground">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(var(--warn))]" strokeWidth={2} />
            لا يظهر أي إعلان للمستخدمين قبل تفعيله من تبويب «الإعلانات».
          </p>
        </section>
      </div>
    </div>
  );
}

function AdsTab({
  ads,
  onChanged,
  onError,
}: {
  ads: AdSlot[];
  onChanged: (next: AdSlot[]) => void;
  onError: (message: string) => void;
}) {
  const [draft, setDraft] = useState<AdDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);

  const sorted = useMemo(
    () => [...ads].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    [ads],
  );

  const save = async () => {
    if (!draft.slot_key.trim()) {
      onError('اكتب مفتاحًا للموضع الإعلاني');
      return;
    }
    setSaving(true);
    try {
      const saved = await platformApi.saveAd({
        slot_key: draft.slot_key.trim(),
        title: draft.title.trim() || null,
        placement: draft.placement,
        content: draft.content.trim() || null,
        html_code: draft.html_code.trim() || null,
        link_url: draft.link_url.trim() || null,
        active: draft.active,
        sort_order: Number(draft.sort_order) || 0,
      });
      const exists = ads.some((item) => item.slot_key === saved.slot_key);
      onChanged(exists ? ads.map((item) => (item.slot_key === saved.slot_key ? saved : item)) : [...ads, saved]);
      setDraft(EMPTY_DRAFT);
      toast.success('تم حفظ الموضع الإعلاني');
    } catch (caught) {
      onError(errorMessage(caught, 'تعذّر حفظ الإعلان'));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (slot: AdSlot) => {
    try {
      const saved = await platformApi.saveAd({ ...slot, active: !slot.active });
      onChanged(ads.map((item) => (item.id === slot.id ? saved : item)));
      toast.success(saved.active ? 'تم تفعيل الإعلان' : 'تم إيقاف الإعلان');
    } catch (caught) {
      onError(errorMessage(caught, 'تعذّر تحديث حالة الإعلان'));
    }
  };

  const remove = async (slot: AdSlot) => {
    try {
      await platformApi.deleteAd(slot.id);
      onChanged(ads.filter((item) => item.id !== slot.id));
      toast.success('تم حذف الموضع الإعلاني');
    } catch (caught) {
      onError(errorMessage(caught, 'تعذّر حذف الإعلان'));
    }
  };

  const edit = (slot: AdSlot) => {
    setDraft({
      id: slot.id,
      slot_key: slot.slot_key,
      title: slot.title ?? '',
      placement: slot.placement ?? PLACEMENTS[0].value,
      content: slot.content ?? '',
      html_code: slot.html_code ?? '',
      link_url: slot.link_url ?? '',
      active: Boolean(slot.active),
      sort_order: slot.sort_order ?? 0,
    });
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
          <Plus className="h-4 w-4 text-primary" strokeWidth={2} />
          إضافة أو تعديل موضع إعلاني
        </h2>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ad-key" className="text-[12.5px] text-muted-foreground">
              مفتاح الموضع (بالإنجليزية)
            </Label>
            <Input
              id="ad-key"
              dir="ltr"
              value={draft.slot_key}
              onChange={(event) => setDraft((prev) => ({ ...prev, slot_key: event.target.value }))}
              placeholder="home_summary"
              className="h-11 rounded-xl text-start"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ad-placement" className="text-[12.5px] text-muted-foreground">
              مكان الظهور
            </Label>
            <select
              id="ad-placement"
              value={draft.placement}
              onChange={(event) => setDraft((prev) => ({ ...prev, placement: event.target.value }))}
              className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
            >
              {PLACEMENTS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ad-title" className="text-[12.5px] text-muted-foreground">
              العنوان الظاهر
            </Label>
            <Input
              id="ad-title"
              value={draft.title}
              onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="مثال: عرض من متجر تجريبي"
              className="h-11 rounded-xl"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ad-link" className="text-[12.5px] text-muted-foreground">
              رابط الإعلان
            </Label>
            <Input
              id="ad-link"
              dir="ltr"
              value={draft.link_url}
              onChange={(event) => setDraft((prev) => ({ ...prev, link_url: event.target.value }))}
              placeholder="https://example.com"
              className="h-11 rounded-xl text-start"
            />
          </div>
        </div>

        <div className="mt-3 space-y-1.5">
          <Label htmlFor="ad-content" className="text-[12.5px] text-muted-foreground">
            النص الإعلاني
          </Label>
          <textarea
            id="ad-content"
            value={draft.content}
            onChange={(event) => setDraft((prev) => ({ ...prev, content: event.target.value }))}
            rows={3}
            className="w-full rounded-xl border border-input bg-card px-3 py-2.5 text-[13px] leading-7 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            placeholder="سطر أو سطران يظهران للمستخدم"
          />
        </div>

        <div className="mt-3 space-y-1.5">
          <Label htmlFor="ad-html" className="text-[12.5px] text-muted-foreground">
            كود إعلان HTML (اختياري — يُعرض بدل النص)
          </Label>
          <textarea
            id="ad-html"
            dir="ltr"
            value={draft.html_code}
            onChange={(event) => setDraft((prev) => ({ ...prev, html_code: event.target.value }))}
            rows={3}
            className="w-full rounded-xl border border-input bg-card px-3 py-2.5 text-[12px] leading-6 outline-none focus:ring-2 focus:ring-ring"
            placeholder="<a href='...'>...</a>"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-foreground">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(event) => setDraft((prev) => ({ ...prev, active: event.target.checked }))}
              className="h-4 w-4 rounded border-border"
            />
            مفعّل الآن
          </label>
          <Input
            type="number"
            value={draft.sort_order}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, sort_order: Number(event.target.value) || 0 }))
            }
            aria-label="ترتيب الظهور"
            className="num h-10 w-24 rounded-xl"
          />
          <Button onClick={save} disabled={saving} className="h-10 gap-1.5 rounded-xl px-4 text-[12.5px] font-semibold">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" strokeWidth={2} />}
            حفظ الموضع
          </Button>
          {draft.id && (
            <Button
              variant="ghost"
              onClick={() => setDraft(EMPTY_DRAFT)}
              className="h-10 rounded-xl px-3 text-[12.5px] text-muted-foreground"
            >
              إلغاء التعديل
            </Button>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-foreground">المواضع الإعلانية</h2>
        </div>
        {sorted.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">
            لا مواضع إعلانية بعد — أضف واحدًا من الأعلى.
          </p>
        ) : (
          <ul className="divide-y divide-border/70">
            {sorted.map((slot) => (
              <li key={slot.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[13.5px] font-medium text-foreground">
                    {slot.title || slot.slot_key}
                    {slot.active ? (
                      <span className="rounded-full bg-[hsl(var(--income))]/12 px-2 py-0.5 text-[10px] font-medium text-[hsl(var(--income))]">
                        مفعّل
                      </span>
                    ) : (
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        متوقف
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground" dir="ltr">
                    {slot.slot_key} · {slot.placement ?? '—'}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => edit(slot)}
                    className="rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-primary hover:bg-secondary"
                  >
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggle(slot)}
                    className={cn(
                      'flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium',
                      slot.active
                        ? 'text-[hsl(var(--warn))] hover:bg-[hsl(var(--warn))]/10'
                        : 'text-[hsl(var(--income))] hover:bg-[hsl(var(--income))]/10',
                    )}
                  >
                    {slot.active ? (
                      <Ban className="h-3.5 w-3.5" strokeWidth={2} />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                    )}
                    {slot.active ? 'إيقاف' : 'تفعيل'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(slot)}
                    aria-label="حذف الموضع"
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.9} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function TicketsTab({
  tickets,
  onChanged,
  onError,
}: {
  tickets: SupportTicket[];
  onChanged: (id: number, patch: Partial<SupportTicket>) => void;
  onError: (message: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | TicketStatus>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  const visible = tickets.filter((ticket) => (filter === 'all' ? true : ticket.status === filter));

  const update = async (ticket: SupportTicket, patch: { status?: TicketStatus; reply?: string }) => {
    setSavingId(ticket.id);
    try {
      const saved = await platformApi.updateTicket(ticket.id, patch);
      onChanged(ticket.id, saved);
      toast.success('تم تحديث التذكرة');
    } catch (caught) {
      onError(errorMessage(caught, 'تعذّر تحديث التذكرة'));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { value: 'all', label: 'الكل' },
            { value: 'open', label: 'مفتوحة' },
            { value: 'reviewing', label: 'قيد المراجعة' },
            { value: 'closed', label: 'مغلقة' },
          ] as const
        ).map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setFilter(item.value)}
            aria-pressed={filter === item.value}
            className={cn(
              'h-9 rounded-full border px-3 text-[12.5px] font-medium transition-colors',
              filter === item.value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border text-foreground hover:bg-secondary',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card px-5 py-12 text-center">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-secondary text-muted-foreground">
            <TicketIcon className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <p className="mt-2 text-[13.5px] font-medium text-foreground">لا تذاكر في هذا التصنيف</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((ticket) => (
            <li key={ticket.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-foreground">{ticket.subject}</p>
                  <p className="num mt-0.5 text-[11.5px] text-muted-foreground">
                    #{ticket.id}
                    {ticket.owner_email ? ` · ${ticket.owner_email}` : ''}
                    {ticket.created_at ? ` · ${new Date(ticket.created_at).toLocaleDateString('ar-EG-u-nu-latn')}` : ''}
                  </p>
                </div>
                <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-foreground">
                  {TICKET_STATUS_LABELS[ticket.status] ?? ticket.status}
                </span>
              </div>

              <p className="mt-2 whitespace-pre-line text-[12.5px] leading-7 text-muted-foreground">
                {ticket.message}
              </p>

              {ticket.reply && (
                <p className="mt-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-[12.5px] leading-7 text-foreground">
                  <span className="block text-[11px] font-medium text-primary">الرد الحالي</span>
                  {ticket.reply}
                </p>
              )}

              <textarea
                value={replyDrafts[ticket.id] ?? ''}
                onChange={(event) =>
                  setReplyDrafts((prev) => ({ ...prev, [ticket.id]: event.target.value }))
                }
                rows={2}
                placeholder="اكتب ردك على المستخدم…"
                className="mt-2.5 w-full rounded-xl border border-input bg-card px-3 py-2 text-[12.5px] leading-7 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Button
                  onClick={() =>
                    void update(ticket, { reply: replyDrafts[ticket.id] ?? ticket.reply ?? '' })
                  }
                  disabled={savingId === ticket.id}
                  className="h-9 gap-1.5 rounded-lg px-3 text-[12px] font-semibold"
                >
                  <Save className="h-3.5 w-3.5" strokeWidth={2} />
                  حفظ الرد
                </Button>
                {(['open', 'reviewing', 'closed'] as TicketStatus[]).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => void update(ticket, { status })}
                    disabled={savingId === ticket.id || ticket.status === status}
                    className={cn(
                      'h-9 rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors disabled:opacity-45',
                      ticket.status === status
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-foreground hover:bg-secondary',
                    )}
                  >
                    {TICKET_STATUS_LABELS[status]}
                  </button>
                ))}
                {savingId === ticket.id && (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LegalTab({
  legal,
  onSaved,
  onError,
}: {
  legal: LegalPage[];
  onSaved: (page: LegalPage) => void;
  onError: (message: string) => void;
}) {
  const [slug, setSlug] = useState(LEGAL_SLUGS[0].slug);
  const current = legal.find((item) => item.slug === slug);
  const [title, setTitle] = useState(current?.title ?? '');
  const [body, setBody] = useState(current?.body ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const found = legal.find((item) => item.slug === slug);
    setTitle(found?.title ?? LEGAL_SLUGS.find((item) => item.slug === slug)?.label ?? '');
    setBody(found?.body ?? '');
  }, [slug, legal]);

  const save = async () => {
    setSaving(true);
    try {
      const saved = await platformApi.saveLegal(slug, { title, body });
      onSaved(saved);
      toast.success('تم حفظ النص');
    } catch (caught) {
      onError(errorMessage(caught, 'تعذّر حفظ النص'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {LEGAL_SLUGS.map((item) => (
          <button
            key={item.slug}
            type="button"
            onClick={() => setSlug(item.slug)}
            aria-pressed={slug === item.slug}
            className={cn(
              'h-9 rounded-full border px-3 text-[12.5px] font-medium transition-colors',
              slug === item.slug
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border text-foreground hover:bg-secondary',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="space-y-1.5">
          <Label htmlFor="legal-title" className="text-[12.5px] text-muted-foreground">
            عنوان الصفحة
          </Label>
          <Input
            id="legal-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="h-11 rounded-xl"
          />
        </div>

        <div className="mt-3 space-y-1.5">
          <Label htmlFor="legal-body" className="text-[12.5px] text-muted-foreground">
            نص الصفحة (Markdown مدعوم: ## للعناوين و- للقوائم)
          </Label>
          <textarea
            id="legal-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={16}
            className="w-full rounded-xl border border-input bg-card px-3 py-2.5 text-[12.5px] leading-7 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button onClick={save} disabled={saving} className="h-10 gap-1.5 rounded-xl px-4 text-[12.5px] font-semibold">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" strokeWidth={2} />}
            حفظ النص
          </Button>
          <Button asChild variant="outline" className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium">
            <Link to={slug === 'support' ? '/support' : `/${slug}`}>
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.9} />
              معاينة الصفحة
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}