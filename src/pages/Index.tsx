import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Copy,
  HandCoins,
  Landmark,
  Plus,
  Receipt,
  Repeat,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { useCompose } from '@/components/AppShell';
import { BalancePanel } from '@/components/BalancePanel';
import { NextMonthPanel } from '@/components/NextMonthPanel';
import { CategoryBreakdown } from '@/components/CategoryBreakdown';
import { MonthlyChart } from '@/components/MonthlyChart';
import { MonthCompare, DailyAverage } from '@/components/MonthCompare';
import { TransactionRow } from '@/components/TransactionRow';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { ShareImageDialog } from '@/components/ShareImageDialog';
import { CopyExpensesDialog } from '@/components/CopyExpensesDialog';
import { AdSlotBanner } from '@/components/AdSlotBanner';
import { moneyText } from '@/lib/shareImage';
import {
  accountsOverview,
  averageDailyExpense,
  buildInsight,
  categoryTotals,
  debtSummary,
  lastMonthKeys,
  monthSummary,
  monthlySeries,
  noSpendDays,
  recurringForecast,
  recurringMonthlyCommitment,
  totalBalance,
  transactionsOfMonth,
} from '@/lib/calc';
import { upcomingRecurring } from '@/lib/recurring';
import {
  CURRENCIES,
  dayLabel,
  formatMoney,
  monthKeyOf,
  monthLabel,
  shiftMonth,
  shortDate,
  todayIso,
  type Transaction,
} from '@/lib/ledger';

export default function DashboardPage() {
  const { data, deleteTransaction } = useLedger();
  const compose = useCompose();
  const navigate = useNavigate();
  const [month, setMonth] = useState(monthKeyOf(todayIso()));
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);

  const currency = data.settings.currency;
  const currentKey = monthKeyOf(todayIso());
  const summary = useMemo(() => monthSummary(data.transactions, month), [data.transactions, month]);
  const previous = useMemo(
    () => monthSummary(data.transactions, shiftMonth(month, -1)),
    [data.transactions, month],
  );
  const expenseByCategory = useMemo(
    () => categoryTotals(data.transactions, data.categories, month, 'expense'),
    [data.categories, data.transactions, month],
  );
  const series = useMemo(
    () => monthlySeries(data.transactions, lastMonthKeys(6, month)),
    [data.transactions, month],
  );
  const insight = useMemo(
    () => buildInsight(summary, expenseByCategory.find((item) => item.total > 0)),
    [summary, expenseByCategory],
  );
  const recent = useMemo(
    () =>
      transactionsOfMonth(data.transactions, month)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6),
    [data.transactions, month],
  );
  const recentGroups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    recent.forEach((tx) => {
      const list = map.get(tx.date) ?? [];
      list.push(tx);
      map.set(tx.date, list);
    });
    return Array.from(map.entries());
  }, [recent]);

  const categoryById = useMemo(
    () => new Map(data.categories.map((category) => [category.id, category])),
    [data.categories],
  );

  const accounts = useMemo(() => accountsOverview(data, month), [data, month]);
  const netWorth = useMemo(() => totalBalance(data), [data]);
  const debts = useMemo(() => debtSummary(data.debts), [data.debts]);
  const recurring = useMemo(() => upcomingRecurring(data.recurring, 14), [data.recurring]);
  const commitment = useMemo(() => recurringMonthlyCommitment(data.recurring), [data.recurring]);
  const currentForecast = useMemo(() => recurringForecast(data.recurring, 1, month)[0], [data.recurring, month]);
  const nextMonthKey = shiftMonth(month, 1);
  const nextForecast = useMemo(
    () => recurringForecast(data.recurring, 1, nextMonthKey)[0],
    [data.recurring, nextMonthKey],
  );
  const isCurrentMonth = month === currentKey;

  const isEmpty = data.transactions.length === 0;
  const ownerName = data.settings.ownerName;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight text-foreground md:text-[26px]">
            {ownerName ? `أهلًا ${ownerName}` : 'لوحة الشهر'}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {isEmpty ? 'ابدأ بتسجيل أول حركة لترى صورتك المالية.' : 'ملخص سريع لمصاريفك ودخلك.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCopyOpen(true)}
            className="h-10 shrink-0 gap-2 rounded-xl border-primary/30 text-[12.5px] font-semibold text-primary hover:bg-primary/10"
          >
            <Copy className="h-4 w-4" strokeWidth={2} />
            نسخ مصروفات الشهر الماضي
          </Button>
          <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setMonth((prev) => shiftMonth(prev, -1))}
              className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="الشهر السابق"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </button>
            <span className="min-w-[104px] text-center text-[13px] font-semibold text-foreground">
              {monthLabel(month)}
            </span>
            <button
              type="button"
              onClick={() => setMonth((prev) => shiftMonth(prev, 1))}
              disabled={month >= shiftMonth(currentKey, 6)}
              className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="الشهر التالي"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>

      {isEmpty ? (
        <EmptyState onAdd={() => compose.openNew('expense')} />
      ) : (
        <>
          <BalancePanel
            summary={summary}
            monthName={monthLabel(month)}
            currency={currency}
            ownerName={ownerName}
            insight={insight}
            onShare={() => setShareOpen(true)}
          />

          <AdSlotBanner placement="home_summary" />

          <div className="grid gap-3 lg:grid-cols-2">
            <NextMonthPanel
              title={isCurrentMonth ? 'التزامات هذا الشهر' : `التزامات ${monthLabel(month)}`}
              subtitle="استحقاقات قواعدك المتكررة داخل الشهر المعروض."
              monthName={monthLabel(month)}
              forecast={currentForecast}
              currency={currency}
              categoryById={categoryById}
              actionLabel="عرض حركات الشهر"
              onAction={() => navigate('/transactions')}
            />
            <NextMonthPanel
              title="التزامات الشهر القادم"
              subtitle="توقّع تلقائي من قواعدك المتكررة قبل أن تُسجَّل."
              monthName={monthLabel(nextMonthKey)}
              forecast={nextForecast}
              currency={currency}
              categoryById={categoryById}
              actionLabel="عرض الشهر القادم"
              onAction={() => setMonth(nextMonthKey)}
              emphasis
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <QuickStat
              to="/accounts"
              icon={<Landmark className="h-4 w-4" strokeWidth={1.9} />}
              label="إجمالي الحسابات"
              value={formatMoney(netWorth, currency)}
              hint={`${accounts.length} حسابات`}
            />
            <QuickStat
              to="/commitments"
              icon={<HandCoins className="h-4 w-4" strokeWidth={1.9} />}
              label="التزامات قائمة"
              value={formatMoney(debts.owedByMe, currency)}
              hint={
                debts.overdueCount > 0
                  ? `${debts.overdueCount} متأخر — راجعها`
                  : debts.dueSoonCount > 0
                    ? `${debts.dueSoonCount} يستحق قريبًا`
                    : `لك ${formatMoney(debts.owedToMe, currency)}`
              }
              tone={debts.overdueCount > 0 ? 'warn' : 'default'}
            />
            <QuickStat
              to="/recurring"
              icon={<Repeat className="h-4 w-4" strokeWidth={1.9} />}
              label="التزام شهري متكرر"
              value={formatMoney(commitment, currency)}
              hint={
                recurring.length > 0
                  ? `التالي: ${recurring[0].rule.note || 'مصروف'} · ${shortDate(recurring[0].date)}`
                  : 'لا استحقاقات قريبة'
              }
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <section className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-foreground">آخر الحركات</h2>
                <Link
                  to="/transactions"
                  className="rounded-lg px-2 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  عرض الكل
                </Link>
              </div>

              {recent.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-muted-foreground">
                  لا حركات في هذا الشهر.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-border/70">
                  {recentGroups.map(([date, items]) => (
                    <div key={date} className="py-1 first:pt-0">
                      <p className="px-1 pt-2 text-[11px] font-medium text-muted-foreground">
                        {dayLabel(date)}
                      </p>
                      {items.map((tx) => (
                        <TransactionRow
                          key={tx.id}
                          transaction={tx}
                          category={categoryById.get(tx.categoryId)}
                          currency={currency}
                          onEdit={() => compose.openEdit(tx)}
                          onDelete={() => setPendingDelete(tx)}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              )}

              <Button
                variant="outline"
                onClick={() => compose.openNew('expense')}
                className="mt-3 h-11 w-full gap-2 rounded-xl border-dashed text-[13px] font-medium"
              >
                <Plus className="h-4 w-4" strokeWidth={2.2} />
                أضف حركة أخرى
              </Button>
            </section>

            <div className="space-y-4">
              <CategoryBreakdown items={expenseByCategory} currency={currency} limit={5} />
              <DailyAverage
                average={averageDailyExpense(data.transactions, month)}
                noSpend={noSpendDays(data.transactions, month)}
                currency={currency}
              />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <MonthlyChart series={series} currency={currency} />
            <div className="space-y-4">
              <MonthCompare summary={summary} previous={previous} currency={currency} />
              <section className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[14px] font-semibold text-foreground">حساباتك</h2>
                  <Link
                    to="/accounts"
                    className="text-[11.5px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    إدارة
                  </Link>
                </div>
                <ul className="mt-2 space-y-2">
                  {accounts.map((row) => (
                    <li key={row.account.id} className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: row.account.color }}
                        aria-hidden
                      />
                      <span className="flex-1 truncate text-[12.5px] text-foreground">
                        {row.account.name}
                      </span>
                      <span
                        className={cn(
                          'num text-[12.5px] font-semibold',
                          row.balance < 0 ? 'text-destructive' : 'text-foreground',
                        )}
                      >
                        {formatMoney(row.balance, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </>
      )}

      <ShareImageDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        filename={`mizan-${month}.png`}
        shareText={`ملخص ${monthLabel(month)} من تطبيق ${data.settings.appName}`}
        options={{
          appName: data.settings.appName,
          title: `ملخص ${monthLabel(month)}`,
          subtitle: `${data.transactions.length} حركة مسجّلة في دفترك`,
          headline: moneyText(summary.balance, currency),
          headlineCaption: 'المتبقي من الشهر',
          headlineTone: summary.balance < 0 ? 'expense' : 'income',
          rows: [
            {
              label: 'إجمالي الدخل',
              value: moneyText(summary.income, currency),
              tone: 'income' as const,
            },
            {
              label: 'إجمالي المصروف',
              value: moneyText(summary.expense, currency),
              tone: 'expense' as const,
            },
            {
              label: 'نسبة التوفير',
              value: `${Math.round(summary.savingRate * 100)}٪`,
              tone: 'muted' as const,
            },
            {
              label: 'أكبر فئة مصروف',
              value: expenseByCategory.find((item) => item.total > 0)?.category.name ?? 'لا يوجد',
              tone: 'muted' as const,
            },
          ],
          meta: `ملخص شهري · ${data.transactions.length} حركة`,
          badges: [monthLabel(month), CURRENCIES[currency].label],
        }}
      />

      <CopyExpensesDialog
        open={copyOpen}
        onOpenChange={setCopyOpen}
        defaultMonth={shiftMonth(month, -1)}
      />

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="حذف الحركة؟"
        description={
          pendingDelete
            ? `سيتم حذف «${pendingDelete.note || categoryById.get(pendingDelete.categoryId)?.name || 'الحركة'}» نهائيًا من دفترك.`
            : ''
        }
        onConfirm={() => {
          if (pendingDelete) deleteTransaction(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}

function QuickStat({
  to,
  icon,
  label,
  value,
  hint,
  tone = 'default',
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone?: 'default' | 'warn';
}) {
  return (
    <Link
      to={to}
      className="rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-secondary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
        <span className="text-primary">{icon}</span>
        {label}
      </p>
      <p className="num mt-1.5 text-[18px] font-semibold text-foreground">{value}</p>
      <p
        className={cn(
          'mt-1 truncate text-[11.5px]',
          tone === 'warn' ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {hint}
      </p>
    </Link>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-card">
      <div className="bg-primary px-6 py-8 text-primary-foreground md:px-8 md:py-10">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10">
          <Sparkles className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <h2 className="mt-4 text-[24px] font-semibold leading-snug md:text-[28px]">
          دفترك جاهز — بلا جداول ولا حسابات
        </h2>
        <p className="mt-2 max-w-md text-[13px] leading-7 text-primary-foreground/80">
          سجّل ما صرفته اليوم، وسنرتّب لك الباقي: رصيد الحسابات، الفئات الأكثر استهلاكًا،
          والالتزامات القادمة.
        </p>
        <Button
          onClick={onAdd}
          className="mt-5 h-11 gap-2 rounded-xl bg-primary-foreground px-5 font-semibold text-primary hover:bg-primary-foreground/90"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          سجّل أول حركة
        </Button>
      </div>

      <div className="grid gap-3 p-5 sm:grid-cols-3 md:p-6">
        {[
          {
            icon: Receipt,
            title: 'سطر واحد',
            text: 'المبلغ والفئة والحساب — أضف الحركة في أقل من 15 ثانية.',
          },
          {
            icon: CircleDollarSign,
            title: 'رصيد واضح',
            text: 'دخلك ومصروفك في رقم واحد تفهمه من نظرة.',
          },
          {
            icon: Repeat,
            title: 'يتكرر تلقائيًا',
            text: 'الإيجار والأقساط تُسجّل في موعدها دون تذكير.',
          },
        ].map((item) => (
          <div key={item.title} className="rounded-xl bg-secondary/60 p-4">
            <item.icon className="h-5 w-5 text-primary" strokeWidth={1.8} />
            <p className="mt-2 text-[14px] font-semibold text-foreground">{item.title}</p>
            <p className="mt-1 text-[12px] leading-6 text-muted-foreground">{item.text}</p>
          </div>
        ))}
      </div>
      <p className="px-5 pb-5 text-[11.5px] text-muted-foreground md:px-6">
        تُحفظ بياناتك على جهازك، وتُزامن تلقائيًا عند تسجيل الدخول بحساب Google.
      </p>
    </section>
  );
}