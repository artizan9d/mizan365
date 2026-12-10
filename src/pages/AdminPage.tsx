import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  BadgeCheck,
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Eye,
  FileText,
  LayoutDashboard,
  Loader2,
  Megaphone,
  MousePointerClick,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  TicketIcon,
  Trash2,
  Upload,
  UserPlus,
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
  STAFF_ROLE_HINTS,
  STAFF_ROLE_LABELS,
  TICKET_STATUS_LABELS,
  type AdSlot,
  type LegalPage,
  type PlatformStats,
  type PlatformSubscriber,
  type StaffMember,
  type StaffRole,
  type SupportTicket,
  type TicketStatus,
} from '@/lib/platform';

type Tab = 'overview' | 'users' | 'ads' | 'tickets' | 'legal' | 'staff';

const TABS: { value: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { value: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
  { value: 'users', label: 'المشتركون', icon: Users },
  { value: 'ads', label: 'الإعلانات', icon: Megaphone },
  { value: 'tickets', label: 'الدعم', icon: TicketIcon },
  { value: 'legal', label: 'النصوص القانونية', icon: FileText },
  { value: 'staff', label: 'فريق الإدارة', icon: UserPlus },
];

const LEGAL_SLUGS = [
  { slug: 'terms', label: 'الشروط والأحكام' },
  { slug: 'privacy', label: 'سياسة الخصوصية' },
  { slug: 'support', label: 'نص صفحة الدعم' },
];

const PLACEMENTS = [
  { value: 'home_summary', label: 'أسفل ملخص الرئيسية' },
  { value: 'transactions_top', label: 'أعلى صفحة الحركات' },
  { value: 'budget_bottom', label: 'أسفل صفحة الميزانية' },
  { value: 'reports_top', label: 'أعلى صفحة التقارير' },
  { value: 'accounts_bottom', label: 'أسفل قائمة الحسابات' },
  { value: 'support_bottom', label: 'أسفل صفحة الدعم' },
  { value: 'support_footer', label: 'أسفل صفحة الدعم (موضع قديم)' },
];

interface AdDraft {
  id?: number;
  slot_key: string;
  title: string;
  placement: string;
  content: string;
  html_code: string;
  image_url: string;
  link_url: string;
  active: boolean;
  sort_order: number;
  start_date: string;
  end_date: string;
}

const EMPTY_DRAFT: AdDraft = {
  slot_key: '',
  title: '',
  placement: PLACEMENTS[0].value,
  content: '',
  html_code: '',
  image_url: '',
  link_url: '',
  active: false,
  sort_order: 10,
  start_date: '',
  end_date: '',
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

/** Render an archive timestamp (unix seconds, millis, or ISO string) as a date. */
const formatArchivedAt = (value: number | string | null | undefined): string => {
  if (value === null || value === undefined || value === '') return '';
  const date =
    typeof value === 'number' ? new Date(value < 1e12 ? value * 1000 : value) : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ar-EG-u-nu-latn');
};

/** The ad body may be stored under any of these fields depending on the backend. */
const adText = (slot: AdSlot): string =>
  (slot.description ?? slot.text ?? slot.body ?? slot.content ?? '').trim();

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

/** True when the server simply has not implemented the route yet (404/405). */
const isMissingRoute = (error: unknown): boolean => {
  const candidate = error as {
    status?: number;
    statusCode?: number;
    response?: { status?: number };
  };
  const status = candidate?.response?.status ?? candidate?.status ?? candidate?.statusCode;
  return status === 404 || status === 405;
};

/** A tab-scoped note: `disabled` marks a calm "not enabled yet" message. */
interface TabNote {
  text: string;
  disabled: boolean;
}

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();

  const [tab, setTab] = useState<Tab>('overview');
  const [isOwner, setIsOwner] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [subscribers, setSubscribers] = useState<PlatformSubscriber[]>([]);
  const [subscribersError, setSubscribersError] = useState<TabNote | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [staffError, setStaffError] = useState<TabNote | null>(null);
  const [ads, setAds] = useState<AdSlot[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [legal, setLegal] = useState<LegalPage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setBusy(true);
    setError('');
    setSubscribersError(null);
    setStaffError(null);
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

      const [
        statsResult,
        adsResult,
        ticketsResult,
        legalResult,
        usersResult,
        staffResult,
      ] = await Promise.allSettled([
        platformApi.stats(),
        platformApi.adminAds(),
        platformApi.allTickets(),
        platformApi.legal(),
        platformApi.subscribers(),
        platformApi.staff(),
      ]);

      setStats(statsResult.status === 'fulfilled' ? toStats(statsResult.value) : null);
      setAds(adsResult.status === 'fulfilled' ? toArray<AdSlot>(adsResult.value) : []);
      setTickets(ticketsResult.status === 'fulfilled' ? toArray<SupportTicket>(ticketsResult.value) : []);
      setLegal(legalResult.status === 'fulfilled' ? toArray<LegalPage>(legalResult.value) : []);
      setSubscribers(
        usersResult.status === 'fulfilled' ? toArray<PlatformSubscriber>(usersResult.value) : [],
      );
      setStaff(staffResult.status === 'fulfilled' ? toArray<StaffMember>(staffResult.value) : []);

      // Optional endpoints may not exist yet on the server: degrade gently.
      // A 404/405 means "not implemented yet", so we show a calm note inside
      // the tab instead of a red alert with a retry button at the top.
      if (usersResult.status === 'rejected') {
        setSubscribersError(
          isMissingRoute(usersResult.reason)
            ? { text: 'قسم المشتركين غير مفعّل بعد على الخادم — سيظهر تلقائيًا عند توفّره.', disabled: true }
            : {
                text: errorMessage(usersResult.reason, 'تعذّر تحميل قائمة المشتركين'),
                disabled: false,
              },
        );
      }
      if (staffResult.status === 'rejected') {
        setStaffError(
          isMissingRoute(staffResult.reason)
            ? { text: 'قسم فريق الإدارة غير مفعّل بعد على الخادم — سيظهر تلقائيًا عند توفّره.', disabled: true }
            : {
                text: errorMessage(staffResult.reason, 'تعذّر تحميل فريق الإدارة'),
                disabled: false,
              },
        );
      }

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

      <div className="flex gap-1 overflow-x-auto no-scrollbar rounded-xl bg-secondary px-1 py-1">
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
      {tab === 'users' && (
        <UsersTab subscribers={subscribers} note={subscribersError} />
      )}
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
      {tab === 'staff' && (
        <StaffTab
          staff={staff}
          onChanged={(next) => setStaff(next)}
          note={staffError}
          onError={setError}
        />
      )}
    </div>
  );
}

function TabNoteBanner({ note }: { note: TabNote | null }) {
  if (!note) return null;
  if (note.disabled) {
    return (
      <p className="flex items-start gap-2 rounded-xl bg-secondary/60 px-3 py-2.5 text-[12px] leading-6 text-muted-foreground">
        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
        {note.text}
      </p>
    );
  }
  return (
    <p className="flex items-start gap-2 rounded-xl bg-[hsl(var(--warn))]/10 px-3 py-2.5 text-[12px] leading-6 text-[hsl(var(--warn))]">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
      {note.text}
    </p>
  );
}

function UsersTab({
  subscribers,
  note,
}: {
  subscribers: PlatformSubscriber[];
  note: TabNote | null;
}) {
  const [query, setQuery] = useState('');

  const safeList = Array.isArray(subscribers) ? subscribers : [];

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return safeList;
    return safeList.filter((item) =>
      [item.name, item.email].some((value) => (value ?? '').toLowerCase().includes(needle)),
    );
  }, [safeList, query]);

  const summary = useMemo(() => {
    const now = Date.now();
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    let active = 0;
    let fresh = 0;
    for (const item of safeList) {
      const last = item.last_active ? Date.parse(item.last_active) : NaN;
      if (Number.isFinite(last) && last >= weekAgo) active += 1;
      const created = item.created_at ? Date.parse(item.created_at) : NaN;
      if (Number.isFinite(created) && created >= monthStart.getTime()) fresh += 1;
    }
    return { total: safeList.length, active, fresh };
  }, [safeList]);

  const cards = [
    { label: 'إجمالي المسجلين', value: summary.total, icon: Users },
    { label: 'نشطون خلال 7 أيام', value: summary.active, icon: Clock },
    { label: 'الجدد هذا الشهر', value: summary.fresh, icon: UserPlus },
  ];

  const formatDate = (value?: string | null) => {
    if (!value) return '—';
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? new Date(parsed).toLocaleDateString('ar-EG-u-nu-latn') : '—';
  };

  return (
    <div className="space-y-4">
      <TabNoteBanner note={note} />

      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-border bg-card p-4">
            <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <card.icon className="h-3.5 w-3.5 text-primary" strokeWidth={1.9} />
              {card.label}
            </p>
            <p className="num mt-1.5 text-[26px] font-semibold leading-tight text-foreground">
              {card.value.toLocaleString('en-US')}
            </p>
          </div>
        ))}
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-muted-foreground"
          strokeWidth={1.9}
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ابحث بالاسم أو البريد الإلكتروني…"
          className="h-11 rounded-xl ps-9"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card px-5 py-12 text-center">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-secondary text-muted-foreground">
            <Users className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <p className="mt-2 text-[13.5px] font-medium text-foreground">
            {safeList.length === 0 ? 'لا مشتركين بعد' : 'لا نتائج مطابقة للبحث'}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((item, index) => (
            <li
              key={item.id ?? item.email ?? index}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-foreground">
                    {item.name?.trim() || 'بدون اسم'}
                  </p>
                  <p className="mt-0.5 truncate text-[12px] text-muted-foreground" dir="ltr">
                    {item.email || '—'}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-foreground">
                  {num(item.accounts_count)} حساب
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted-foreground">
                <span>
                  التسجيل: <span className="num">{formatDate(item.created_at)}</span>
                </span>
                <span>
                  آخر نشاط: <span className="num">{formatDate(item.last_active)}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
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
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<'current' | 'archive'>('current');

  const sorted = useMemo(
    () => [...ads].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    [ads],
  );
  const currentAds = useMemo(() => sorted.filter((slot) => slot.is_archived !== true), [sorted]);
  const archivedAds = useMemo(() => sorted.filter((slot) => slot.is_archived === true), [sorted]);

  /** Changing the placement keeps the English key in sync while it is untouched. */
  const changePlacement = (nextPlacement: string) => {
    setFormError('');
    setDraft((prev) => {
      const key = prev.slot_key.trim();
      const isAutofilled = !key || PLACEMENTS.some((item) => item.value === key);
      return {
        ...prev,
        placement: nextPlacement,
        slot_key: isAutofilled ? nextPlacement : prev.slot_key,
      };
    });
  };

  const save = async () => {
    // Fall back to the chosen placement instead of blocking the save.
    const slotKey = draft.slot_key.trim() || draft.placement;
    // Send the body under every field the backend may read so a text-only ad
    // (no image / no HTML) is never published blank.
    const textValue = draft.content.trim() || null;
    setSaving(true);
    try {
      const saved = await platformApi.saveAd({
        slot_key: slotKey,
        title: draft.title.trim() || null,
        placement: draft.placement,
        content: textValue,
        description: textValue,
        text: textValue,
        html_code: draft.html_code.trim() || null,
        image_url: draft.image_url.trim() || null,
        link_url: draft.link_url.trim() || null,
        active: draft.active,
        sort_order: Number(draft.sort_order) || 0,
        start_date: draft.start_date || null,
        end_date: draft.end_date || null,
      });
      const exists = ads.some((item) => item.slot_key === saved.slot_key);
      onChanged(exists ? ads.map((item) => (item.slot_key === saved.slot_key ? saved : item)) : [...ads, saved]);
      setDraft(EMPTY_DRAFT);
      setFormError('');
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

  /** Archiving (soft delete) keeps the stats so the ad can be restored later. */
  const archive = async (slot: AdSlot) => {
    const confirmed = window.confirm(
      'سيُنقل هذا الإعلان إلى الأرشيف مع الاحتفاظ بإحصائياته، ويمكنك استعادته لاحقًا. هل تريد المتابعة؟',
    );
    if (!confirmed) return;
    try {
      await platformApi.deleteAd(slot.id);
      onChanged(
        ads.map((item) => (item.id === slot.id ? { ...item, is_archived: true, active: false } : item)),
      );
      toast.success('تم نقل الإعلان إلى الأرشيف');
    } catch (caught) {
      onError(errorMessage(caught, 'تعذّر أرشفة الإعلان'));
    }
  };

  const restore = async (slot: AdSlot) => {
    try {
      const saved = await platformApi.restoreAd(slot.id);
      onChanged(
        ads.map((item) =>
          item.id === slot.id
            ? saved && typeof saved === 'object' && saved.id
              ? saved
              : { ...item, is_archived: false, active: true }
            : item,
        ),
      );
      toast.success('تمت استعادة الإعلان');
    } catch (caught) {
      onError(errorMessage(caught, 'تعذّر استعادة الإعلان'));
    }
  };

  const removeForever = async (slot: AdSlot) => {
    const confirmed = window.confirm('سيُحذف هذا الإعلان نهائيًا ولا يمكن التراجع عن الحذف. هل تريد المتابعة؟');
    if (!confirmed) return;
    try {
      await platformApi.deleteAd(slot.id, true);
      onChanged(ads.filter((item) => item.id !== slot.id));
      toast.success('تم حذف الإعلان نهائيًا');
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
      content: adText(slot),
      html_code: slot.html_code ?? '',
      image_url: slot.image_url ?? '',
      link_url: slot.link_url ?? '',
      active: Boolean(slot.active),
      sort_order: slot.sort_order ?? 0,
      start_date: (slot.start_date ?? '').slice(0, 10),
      end_date: (slot.end_date ?? '').slice(0, 10),
    });
  };

  const pickImage = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('الملف المختار ليس صورة');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) setDraft((prev) => ({ ...prev, image_url: result }));
    };
    reader.readAsDataURL(file);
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
              onChange={(event) => {
                setFormError('');
                setDraft((prev) => ({ ...prev, slot_key: event.target.value }));
              }}
              placeholder="home_summary"
              className="h-11 rounded-xl text-start"
            />
            <p className="text-[11px] text-muted-foreground">
              يُملأ تلقائيًا من «مكان الظهور»، ويمكن تعديله يدويًا.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ad-placement" className="text-[12.5px] text-muted-foreground">
              مكان الظهور
            </Label>
            <select
              id="ad-placement"
              value={draft.placement}
              onChange={(event) => changePlacement(event.target.value)}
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
          <Label htmlFor="ad-image" className="text-[12.5px] text-muted-foreground">
            رابط صورة الإعلان (Banner URL)
          </Label>
          <div className="flex flex-wrap gap-2">
            <Input
              id="ad-image"
              dir="ltr"
              value={draft.image_url.startsWith('data:') ? '' : draft.image_url}
              onChange={(event) => setDraft((prev) => ({ ...prev, image_url: event.target.value }))}
              placeholder="https://example.com/banner.jpg"
              className="h-11 min-w-0 flex-1 rounded-xl text-start"
            />
            <label className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-border px-3.5 text-[12.5px] font-medium text-foreground hover:bg-secondary">
              <Upload className="h-4 w-4" strokeWidth={1.9} />
              رفع صورة
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => pickImage(event.target.files?.[0])}
              />
            </label>
          </div>
          {draft.image_url.startsWith('data:') && (
            <button
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, image_url: '' }))}
              className="text-[11.5px] font-medium text-destructive"
            >
              إزالة الصورة المرفوعة
            </button>
          )}
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ad-start" className="text-[12.5px] text-muted-foreground">
              تاريخ البداية (اختياري)
            </Label>
            <Input
              id="ad-start"
              type="date"
              value={draft.start_date}
              onChange={(event) => setDraft((prev) => ({ ...prev, start_date: event.target.value }))}
              className="num h-11 rounded-xl"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ad-end" className="text-[12.5px] text-muted-foreground">
              تاريخ النهاية (اختياري)
            </Label>
            <Input
              id="ad-end"
              type="date"
              value={draft.end_date}
              onChange={(event) => setDraft((prev) => ({ ...prev, end_date: event.target.value }))}
              className="num h-11 rounded-xl"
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

        {(draft.image_url.trim() || draft.title.trim() || draft.content.trim()) && (
          <div className="mt-4 space-y-2">
            <Label className="text-[12.5px] text-muted-foreground">معاينة مباشرة على الجوال</Label>
            <div className="mx-auto w-full max-w-[320px] rounded-2xl border border-dashed border-border bg-secondary/40 p-4">
              <p className="mb-2 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                إعلان
              </p>
              <div className="space-y-2">
                {draft.image_url.trim() && (
                  <img
                    src={draft.image_url.trim()}
                    alt={draft.title || 'إعلان'}
                    className="w-full rounded-xl object-cover"
                  />
                )}
                {draft.title.trim() && (
                  <p className="text-[14px] font-semibold text-foreground">{draft.title}</p>
                )}
                {draft.content.trim() && (
                  <p className="text-[12.5px] leading-7 text-muted-foreground">{draft.content}</p>
                )}
                {draft.link_url.trim() && (
                  <p className="text-[12.5px] font-medium text-primary underline underline-offset-4">
                    معرفة المزيد
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {formError && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-destructive/10 px-3 py-2.5 text-[12px] leading-6 text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            {formError}
          </p>
        )}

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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-foreground">المواضع الإعلانية</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setView('current')}
              className={cn(
                'rounded-lg px-3 py-1.5 text-[11.5px] font-medium transition-colors',
                view === 'current'
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-secondary',
              )}
            >
              الإعلانات الحالية ({currentAds.length})
            </button>
            <button
              type="button"
              onClick={() => setView('archive')}
              className={cn(
                'rounded-lg px-3 py-1.5 text-[11.5px] font-medium transition-colors',
                view === 'archive'
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-secondary',
              )}
            >
              الأرشيف ({archivedAds.length})
            </button>
          </div>
        </div>

        {view === 'current' ? (
          currentAds.length === 0 ? (
            <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">
              لا مواضع إعلانية بعد — أضف واحدًا من الأعلى.
            </p>
          ) : (
            <ul className="divide-y divide-border/70">
              {currentAds.map((slot) => (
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
                    {adText(slot) && (
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-6 text-muted-foreground">
                        {adText(slot)}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3 w-3" strokeWidth={1.9} />
                        <span className="num">{num(slot.views)}</span> مشاهدة
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MousePointerClick className="h-3 w-3" strokeWidth={1.9} />
                        <span className="num">{num(slot.clicks)}</span> نقرة
                      </span>
                      {slot.start_date && (
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" strokeWidth={1.9} />
                          <span className="num">{slot.start_date.slice(0, 10)}</span>
                        </span>
                      )}
                      {slot.end_date && (
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" strokeWidth={1.9} />
                          <span className="num">{slot.end_date.slice(0, 10)}</span>
                        </span>
                      )}
                    </div>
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
                      onClick={() => void archive(slot)}
                      aria-label="أرشفة الموضع"
                      className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Archive className="h-3.5 w-3.5" strokeWidth={1.9} />
                      أرشفة
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : archivedAds.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">
            لا إعلانات في الأرشيف.
          </p>
        ) : (
          <ul className="divide-y divide-border/70">
            {archivedAds.map((slot) => (
              <li key={slot.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[13.5px] font-medium text-foreground">
                    {slot.title || slot.slot_key}
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      مؤرشف
                    </span>
                  </p>
                  <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground" dir="ltr">
                    {slot.slot_key} · {slot.placement ?? '—'}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3 w-3" strokeWidth={1.9} />
                      <span className="num">{num(slot.views)}</span> مشاهدة
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MousePointerClick className="h-3 w-3" strokeWidth={1.9} />
                      <span className="num">{num(slot.clicks)}</span> نقرة
                    </span>
                    {slot.archived_at && (
                      <span className="inline-flex items-center gap-1">
                        <Archive className="h-3 w-3" strokeWidth={1.9} />
                        <span className="num">{formatArchivedAt(slot.archived_at)}</span>
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void restore(slot)}
                    className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-[hsl(var(--income))] hover:bg-[hsl(var(--income))]/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                    استعادة
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeForever(slot)}
                    aria-label="حذف نهائي"
                    className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.9} />
                    حذف نهائي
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

const STAFF_ROLES: StaffRole[] = ['admin', 'support', 'marketing', 'viewer'];

function StaffTab({
  staff,
  onChanged,
  note,
  onError,
}: {
  staff: StaffMember[];
  onChanged: (next: StaffMember[]) => void;
  note: TabNote | null;
  onError: (message: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('support');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  const safeList = Array.isArray(staff) ? staff : [];

  const upsert = (member: StaffMember) => {
    const exists = safeList.some(
      (item) => item.email.trim().toLowerCase() === member.email.trim().toLowerCase(),
    );
    onChanged(
      exists
        ? safeList.map((item) =>
            item.email.trim().toLowerCase() === member.email.trim().toLowerCase() ? member : item,
          )
        : [...safeList, member],
    );
  };

  const add = async () => {
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setFormError('اكتب بريدًا إلكترونيًا صحيحًا للموظف');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      const saved = await platformApi.saveStaff({ email: value, role });
      upsert(saved?.email ? saved : { email: value, role });
      setEmail('');
      setRole('support');
      toast.success('تمت إضافة الموظف');
    } catch (caught) {
      onError(errorMessage(caught, 'تعذّر إضافة الموظف'));
    } finally {
      setSaving(false);
    }
  };

  const changeRole = async (member: StaffMember, nextRole: StaffRole) => {
    setBusyEmail(member.email);
    try {
      const saved = await platformApi.saveStaff({ email: member.email, role: nextRole });
      upsert(saved?.email ? saved : { ...member, role: nextRole });
      toast.success('تم تحديث الصلاحية');
    } catch (caught) {
      onError(errorMessage(caught, 'تعذّر تحديث الصلاحية'));
    } finally {
      setBusyEmail(null);
    }
  };

  const remove = async (member: StaffMember) => {
    if (isPlatformOwnerEmail(member.email)) {
      toast.error('لا يمكن حذف المالك الأساسي للمنصة');
      return;
    }
    setBusyEmail(member.email);
    try {
      await platformApi.deleteStaff(member.email);
      onChanged(
        safeList.filter(
          (item) => item.email.trim().toLowerCase() !== member.email.trim().toLowerCase(),
        ),
      );
      toast.success('تمت إزالة الموظف');
    } catch (caught) {
      onError(errorMessage(caught, 'تعذّر إزالة الموظف'));
    } finally {
      setBusyEmail(null);
    }
  };

  return (
    <div className="space-y-4">
      <TabNoteBanner note={note} />

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
          <UserPlus className="h-4 w-4 text-primary" strokeWidth={2} />
          إضافة عضو لفريق الإدارة
        </h2>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="staff-email" className="text-[12.5px] text-muted-foreground">
              البريد الإلكتروني للموظف
            </Label>
            <Input
              id="staff-email"
              dir="ltr"
              value={email}
              onChange={(event) => {
                setFormError('');
                setEmail(event.target.value);
              }}
              placeholder="staff@example.com"
              className="h-11 rounded-xl text-start"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="staff-role" className="text-[12.5px] text-muted-foreground">
              الصلاحية
            </Label>
            <select
              id="staff-role"
              value={role}
              onChange={(event) => setRole(event.target.value as StaffRole)}
              className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
            >
              {STAFF_ROLES.map((value) => (
                <option key={value} value={value}>
                  {STAFF_ROLE_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="mt-2 text-[11.5px] leading-6 text-muted-foreground">
          {STAFF_ROLE_HINTS[role]}
        </p>

        {formError && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-destructive/10 px-3 py-2.5 text-[12px] leading-6 text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            {formError}
          </p>
        )}

        <Button
          onClick={add}
          disabled={saving}
          className="mt-3 h-10 gap-1.5 rounded-xl px-4 text-[12.5px] font-semibold"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <UserPlus className="h-4 w-4" strokeWidth={2} />
          )}
          إضافة الموظف
        </Button>
      </section>

      <section className="rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-foreground">أعضاء الفريق الحاليون</h2>
        </div>
        {safeList.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">
            لا موظفين مضافين بعد.
          </p>
        ) : (
          <ul className="divide-y divide-border/70">
            {safeList.map((member, index) => {
              const isOwnerRow = isPlatformOwnerEmail(member.email);
              return (
                <li
                  key={member.id ?? member.email ?? index}
                  className="flex flex-wrap items-center gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-[13.5px] font-medium text-foreground" dir="ltr">
                      {member.email}
                      {isOwnerRow && (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                          المالك
                        </span>
                      )}
                    </p>
                  </div>
                  <select
                    value={STAFF_ROLES.includes(member.role) ? member.role : 'viewer'}
                    onChange={(event) => void changeRole(member, event.target.value as StaffRole)}
                    disabled={busyEmail === member.email}
                    className="h-9 rounded-lg border border-input bg-card px-2 text-[12px]"
                  >
                    {STAFF_ROLES.map((value) => (
                      <option key={value} value={value}>
                        {STAFF_ROLE_LABELS[value]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void remove(member)}
                    disabled={busyEmail === member.email || isOwnerRow}
                    aria-label="إزالة الموظف"
                    title={isOwnerRow ? 'لا يمكن حذف المالك الأساسي' : 'إزالة'}
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
                  >
                    {busyEmail === member.email ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.9} />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}