import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, LifeBuoy, Loader2, MessageSquarePlus, X } from 'lucide-react';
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
  TICKET_STATUS_LABELS,
  type SupportTicket,
  type TicketStatus,
} from '@/lib/platform';
import { shortDate } from '@/lib/ledger';
import { AdSlotBanner } from '@/components/AdSlotBanner';

const CATEGORIES = [
  { value: 'general', label: 'استفسار عام' },
  { value: 'account', label: 'الحساب والدخول' },
  { value: 'sync', label: 'المزامنة والبيانات' },
  { value: 'bug', label: 'مشكلة تقنية' },
  { value: 'billing', label: 'الاشتراك والدفع' },
  { value: 'content', label: 'محتوى أو إعلان' },
];

const STATUS_STYLES: Record<TicketStatus, string> = {
  open: 'bg-[hsl(var(--warn))]/12 text-[hsl(var(--warn))]',
  reviewing: 'bg-primary/10 text-primary',
  closed: 'bg-[hsl(var(--income))]/12 text-[hsl(var(--income))]',
};

const STATUS_ICONS: Record<TicketStatus, typeof Clock> = {
  open: Clock,
  reviewing: LifeBuoy,
  closed: CheckCircle2,
};

export default function SupportPage() {
  const { user, loading } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('general');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setFetching(true);
    try {
      const rows = await platformApi.myTickets();
      setTickets(rows);
    } catch (caught) {
      setError(errorMessage(caught, 'تعذّر تحميل تذاكرك الآن'));
    } finally {
      setFetching(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    setError('');
    if (subject.trim().length < 3) {
      setError('اكتب عنوانًا واضحًا للتذكرة');
      return;
    }
    if (message.trim().length < 5) {
      setError('اكتب تفاصيل المشكلة');
      return;
    }
    setSending(true);
    try {
      await platformApi.createTicket({
        subject: subject.trim(),
        category,
        message: message.trim(),
      });
      setSubject('');
      setMessage('');
      setCategory('general');
      toast.success('تم فتح تذكرة جديدة — سنرد عليك قريبًا');
      await load();
    } catch (caught) {
      setError(errorMessage(caught, 'تعذّر إرسال التذكرة'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">الدعم الفني</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          افتح تذكرة، وتابع حالتها والردود الواردة عليها من مكان واحد.
        </p>
      </div>

      {!user && !loading ? (
        <section className="rounded-2xl border border-border bg-card p-6 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary">
            <LifeBuoy className="h-6 w-6" strokeWidth={1.8} />
          </span>
          <p className="mt-3 text-[14.5px] font-medium text-foreground">
            سجّل الدخول لمتابعة تذاكرك
          </p>
          <p className="mt-1 text-[12.5px] leading-6 text-muted-foreground">
            نحتاج بريدك لفتح التذكرة وإرسال الرد إليها.
          </p>
          <GoogleSignInButton className="mt-4 w-full" />
          <p className="mt-3 text-[11.5px] text-muted-foreground">
            يمكنك أيضًا التواصل من{' '}
            <Link to="/profile" className="font-medium text-primary hover:underline">
              صفحة حسابي
            </Link>
            .
          </p>
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
              <MessageSquarePlus className="h-4 w-4 text-primary" strokeWidth={1.9} />
              تذكرة جديدة
            </h2>

            <div className="mt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tk-subject" className="text-[12.5px] text-muted-foreground">
                    العنوان
                  </Label>
                  <Input
                    id="tk-subject"
                    value={subject}
                    onChange={(event) => {
                      setSubject(event.target.value);
                      setError('');
                    }}
                    placeholder="مثال: المزامنة لا تعمل"
                    className="h-11 rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tk-category" className="text-[12.5px] text-muted-foreground">
                    التصنيف
                  </Label>
                  <select
                    id="tk-category"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
                  >
                    {CATEGORIES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tk-message" className="text-[12.5px] text-muted-foreground">
                  الوصف
                </Label>
                <textarea
                  id="tk-message"
                  value={message}
                  onChange={(event) => {
                    setMessage(event.target.value);
                    setError('');
                  }}
                  rows={4}
                  placeholder="اشرح المشكلة باختصار: ماذا فعلت؟ وماذا توقّعت أن يحدث؟"
                  className="w-full rounded-xl border border-input bg-card px-3 py-2.5 text-[13px] leading-7 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              {error && (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-[12.5px] text-destructive">
                  {error}
                </p>
              )}

              <Button
                onClick={submit}
                disabled={sending || loading}
                className="h-11 w-full gap-2 rounded-xl text-sm font-semibold sm:w-auto sm:px-6"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <MessageSquarePlus className="h-4 w-4" strokeWidth={2} />
                )}
                إرسال التذكرة
              </Button>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="text-[15px] font-semibold text-foreground">تذاكرك</h2>
              <span className="num text-[11.5px] text-muted-foreground">{tickets.length} تذكرة</span>
            </div>

            {fetching && tickets.length === 0 ? (
              <p className="flex items-center gap-2 px-5 py-8 text-[13px] text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                جارٍ التحميل…
              </p>
            ) : tickets.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-secondary text-muted-foreground">
                  <LifeBuoy className="h-5 w-5" strokeWidth={1.8} />
                </span>
                <p className="text-[13.5px] font-medium text-foreground">لا تذاكر بعد</p>
                <p className="text-[12.5px] text-muted-foreground">
                  عندما تفتح تذكرة ستظهر هنا مع حالتها والرد عليها.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border/70">
                {tickets.map((ticket) => {
                  const Icon = STATUS_ICONS[ticket.status] ?? Clock;
                  return (
                    <li key={ticket.id} className="px-5 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-medium text-foreground">
                            {ticket.subject}
                          </p>
                          <p className="num mt-0.5 text-[11.5px] text-muted-foreground">
                            #{ticket.id} ·{' '}
                            {CATEGORIES.find((item) => item.value === ticket.category)?.label ??
                              'استفسار عام'}
                            {ticket.created_at ? ` · ${shortDate(ticket.created_at.slice(0, 10))}` : ''}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium',
                            STATUS_STYLES[ticket.status] ?? STATUS_STYLES.open,
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                          {TICKET_STATUS_LABELS[ticket.status] ?? 'مفتوحة'}
                        </span>
                      </div>

                      <p className="mt-2 whitespace-pre-line text-[12.5px] leading-7 text-muted-foreground">
                        {ticket.message}
                      </p>

                      {ticket.reply && (
                        <div className="mt-2.5 rounded-xl border border-primary/20 bg-primary/5 p-3">
                          <p className="text-[11px] font-medium text-primary">رد الدعم</p>
                          <p className="mt-1 whitespace-pre-line text-[12.5px] leading-7 text-foreground">
                            {ticket.reply}
                          </p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <AdSlotBanner placement="support_footer" />

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-[14px] font-semibold text-foreground">روابط مهمة</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {[
            { to: '/terms', label: 'الشروط والأحكام' },
            { to: '/privacy', label: 'سياسة الخصوصية' },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-xl border border-border px-3 py-2 text-[12.5px] font-medium text-foreground transition-colors hover:bg-secondary"
            >
              {item.label}
            </Link>
          ))}
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-6 text-muted-foreground">
          <X className="mt-0.5 h-3 w-3 shrink-0 rotate-45" strokeWidth={2} />
          لا ترسل أرقام بطاقاتك أو كلمات مرورك داخل التذكرة.
        </p>
      </section>

      <AdSlotBanner placement="support_bottom" />
    </div>
  );
}