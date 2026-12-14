import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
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
import { useAuth } from '@/contexts/AuthContext';
import { useCloudSyncState } from '@/components/SyncBridge';
import { Skeleton } from '@/components/ui/skeleton';
import { BalancePanel } from '@/components/BalancePanel';
import { NextMonthPanel } from '@/components/NextMonthPanel';
import { CategoryBreakdown } from '@/components/CategoryBreakdown';
import { MonthlyChart } from '@/components/MonthlyChart';
import { MonthCompare, DailyAverage } from '@/components/MonthCompare';
import { TransactionRow } from '@/components/TransactionRow';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { ShareImageDialog } from '@/components/ShareImageDialog';
import { AdSlotBanner } from '@/components/AdSlotBanner';
import { moneyText } from '@/lib/shareImage';
import { useI18n } from '@/i18n';
import {
  accountsOverview,
  averageDailyExpense,
  buildInsight,
  categoryTotals,
  debtSummary,
  lastMonthKeys,
  monthSummary,
  monthlyDuesForecast,
  monthlySeries,
  noSpendDays,
  recurringMonthlyCommitment,
  totalBalance,
  transactionsOfMonth,
} from '@/lib/calc';
import { upcomingRecurring } from '@/lib/recurring';
import {
  CURRENCIES,
  getAccountDisplayName,
  getCategoryDisplayName,
  monthKeyOf,
  shiftMonth,
  toIso,
  todayIso,
  type Transaction,
} from '@/lib/ledger';

export default function DashboardPage() {
  const { data, ready, deleteTransaction } = useLedger();
  const compose = useCompose();
  const navigate = useNavigate();
  const { loading: authLoading, user } = useAuth();
  const cloudSync = useCloudSyncState();
  const { t, formatNumber, formatCurrency, formatDate } = useI18n();
  const [month, setMonth] = useState(monthKeyOf(todayIso()));
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const currency = data.settings.currency;
  const currentKey = monthKeyOf(todayIso());

  // Movements added while browsing another month default to that month's date,
  // so future (or past) invoices are recorded where the user is looking.
  useEffect(() => {
    compose.setDefaultDate(month === currentKey ? null : `${month}-01`);
  }, [compose, month, currentKey]);
  useEffect(() => () => compose.setDefaultDate(null), [compose]);
  const summary = useMemo(
    () => monthSummary(data.transactions, month, data.accounts),
    [data.accounts, data.transactions, month],
  );
  const previous = useMemo(
    () => monthSummary(data.transactions, shiftMonth(month, -1), data.accounts),
    [data.accounts, data.transactions, month],
  );
  const expenseByCategory = useMemo(
    () => categoryTotals(data.transactions, data.categories, month, 'expense', data.accounts),
    [data.accounts, data.categories, data.transactions, month],
  );
  const series = useMemo(
    () => monthlySeries(data.transactions, lastMonthKeys(6, month), data.accounts),
    [data.accounts, data.transactions, month],
  );
  const insight = useMemo(
    () =>
      buildInsight(summary, expenseByCategory.find((item) => item.total > 0), (ratio) =>
        formatNumber(ratio, { style: 'percent', maximumFractionDigits: 0 }),
      ),
    [summary, expenseByCategory, formatNumber],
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
  const excludedAccounts = useMemo(
    () => data.accounts.filter((account) => account.includeInTotal === false).length,
    [data.accounts],
  );
  const debts = useMemo(() => debtSummary(data.debts), [data.debts]);
  const recurring = useMemo(() => upcomingRecurring(data.recurring, 14), [data.recurring]);
  const commitment = useMemo(() => recurringMonthlyCommitment(data.recurring), [data.recurring]);
  const currentForecast = useMemo(
    () =>
      monthlyDuesForecast(
        {
          recurring: data.recurring,
          transactions: data.transactions,
          debts: data.debts,
          accounts: data.accounts,
          transfers: data.transfers,
        },
        1,
        month,
      )[0],
    [data.accounts, data.debts, data.recurring, data.transactions, data.transfers, month],
  );
  const nextMonthKey = shiftMonth(month, 1);
  const nextForecast = useMemo(
    () =>
      monthlyDuesForecast(
        {
          recurring: data.recurring,
          transactions: data.transactions,
          debts: data.debts,
          accounts: data.accounts,
          transfers: data.transfers,
        },
        1,
        nextMonthKey,
      )[0],
    [data.accounts, data.debts, data.recurring, data.transactions, data.transfers, nextMonthKey],
  );
  const isCurrentMonth = month === currentKey;

  const isEmpty = data.transactions.length === 0;
  const ownerName = data.settings.ownerName;
  const topExpenseCategory = expenseByCategory.find((item) => item.total > 0);

  // Localized month name from a YYYY-MM key.
  const monthName = (key: string) => {
    const [year, monthIndex] = key.split('-').map(Number);
    return formatDate(new Date(year, monthIndex - 1, 1), { month: 'long', year: 'numeric' });
  };

  // Localized day heading ("Today", "Yesterday", or weekday + day + month).
  const dayName = (iso: string) => {
    if (iso === todayIso()) return t('dashboard.today');
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (iso === toIso(yesterday)) return t('dashboard.yesterday');
    return formatDate(new Date(`${iso}T12:00:00`), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  };

  const shortDay = (iso: string) =>
    formatDate(new Date(`${iso}T12:00:00`), { day: 'numeric', month: 'long' });

  // Cloud-first gate: never show the "no data" screen while the cloud copy is
  // still on its way (or auth is still being checked). Errors fall through so
  // the user is not stuck behind a loader when the network is down.
  const waitingForCloud =
    authLoading || (Boolean(user) && !cloudSync.initialPullCompleted && !cloudSync.hasFailed);
  if (!ready || waitingForCloud) return <DashboardSkeleton />;

  return (
    <div className="w-full min-w-0 max-w-full space-y-5">
      <div className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-tight text-foreground md:text-[26px]">
            {ownerName ? t('dashboard.greeting', { name: ownerName }) : t('dashboard.title')}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {isEmpty ? t('dashboard.subtitleEmpty') : t('dashboard.subtitleSummary')}
          </p>
        </div>

        <div className="flex max-w-full shrink-0 items-center gap-1 rounded-xl border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setMonth((prev) => shiftMonth(prev, -1))}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('dashboard.prevMonthAria')}
          >
            <ChevronRight className="h-4 w-4" strokeWidth={2} />
          </button>
          <span className="min-w-[104px] max-w-full truncate text-center text-[13px] font-semibold text-foreground">
            {monthName(month)}
          </span>
          <button
            type="button"
            onClick={() => setMonth((prev) => shiftMonth(prev, 1))}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('dashboard.nextMonthAria')}
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      </div>

      {isEmpty ? (
        <EmptyState onAdd={() => compose.openNew('expense')} />
      ) : (
        <>
          <BalancePanel
            summary={summary}
            monthName={monthName(month)}
            currency={currency}
            ownerName={ownerName}
            insight={insight}
            onShare={() => setShareOpen(true)}
          />

          <AdSlotBanner placement="home_summary" />

          <div className="grid w-full min-w-0 max-w-full gap-3 lg:grid-cols-2">
            <NextMonthPanel
              title={
                isCurrentMonth
                  ? t('dashboard.commitmentsCurrentTitle')
                  : t('dashboard.commitmentsMonthTitle', { month: monthName(month) })
              }
              subtitle={t('dashboard.commitmentsCurrentSubtitle')}
              monthName={monthName(month)}
              forecast={currentForecast}
              currency={currency}
              categoryById={categoryById}
              actionLabel={t('dashboard.viewMonthTransactions')}
              onAction={() => navigate('/transactions')}
            />
            <NextMonthPanel
              title={t('dashboard.commitmentsNextTitle')}
              subtitle={t('dashboard.commitmentsNextSubtitle')}
              monthName={monthName(nextMonthKey)}
              forecast={nextForecast}
              currency={currency}
              categoryById={categoryById}
              actionLabel={t('dashboard.viewNextMonth')}
              onAction={() => setMonth(nextMonthKey)}
              emphasis
            />
          </div>

          <div className="grid w-full min-w-0 max-w-full gap-3 sm:grid-cols-3">
            <QuickStat
              to="/accounts"
              icon={<Landmark className="h-4 w-4" strokeWidth={1.9} />}
              label={t('dashboard.totalAccounts')}
              value={formatCurrency(netWorth, currency)}
              hint={
                excludedAccounts > 0
                  ? t('dashboard.accountsHintExcluded', {
                      count: formatNumber(accounts.length),
                      excluded: formatNumber(excludedAccounts),
                    })
                  : t('dashboard.accountsHint', { count: formatNumber(accounts.length) })
              }
            />
            <QuickStat
              to="/commitments"
              icon={<HandCoins className="h-4 w-4" strokeWidth={1.9} />}
              label={t('dashboard.openCommitments')}
              value={formatCurrency(debts.owedByMe, currency)}
              hint={
                debts.overdueCount > 0
                  ? t('dashboard.overdueHint', { count: formatNumber(debts.overdueCount) })
                  : debts.dueSoonCount > 0
                    ? t('dashboard.dueSoonHint', { count: formatNumber(debts.dueSoonCount) })
                    : t('dashboard.owedToMeHint', {
                        amount: formatCurrency(debts.owedToMe, currency),
                      })
              }
              tone={debts.overdueCount > 0 ? 'warn' : 'default'}
            />
            <QuickStat
              to="/recurring"
              icon={<Repeat className="h-4 w-4" strokeWidth={1.9} />}
              label={t('dashboard.monthlyCommitment')}
              value={formatCurrency(commitment, currency)}
              hint={
                recurring.length > 0
                  ? t('dashboard.nextRecurringHint', {
                      note: recurring[0].rule.note || t('dashboard.expenseFallback'),
                      date: shortDay(recurring[0].date),
                    })
                  : t('dashboard.noUpcoming')
              }
              showChevron
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <section className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-foreground">
                  {t('dashboard.recentTransactions')}
                </h2>
                <Link
                  to="/transactions"
                  className="rounded-lg px-2 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t('dashboard.viewAll')}
                </Link>
              </div>

              {recent.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-muted-foreground">
                  {t('dashboard.noTransactionsThisMonth')}
                </p>
              ) : (
                <div className="mt-2 divide-y divide-border/70">
                  {recentGroups.map(([date, items]) => (
                    <div key={date} className="py-1 first:pt-0">
                      <p className="px-1 pt-2 text-[11px] font-medium text-muted-foreground">
                        {dayName(date)}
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
                {t('dashboard.addAnother')}
              </Button>
            </section>

            <div className="space-y-4">
              <CategoryBreakdown items={expenseByCategory} currency={currency} limit={5} />
              <DailyAverage
                average={averageDailyExpense(data.transactions, month, data.accounts)}
                noSpend={noSpendDays(data.transactions, month, data.accounts)}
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
                  <h2 className="text-[14px] font-semibold text-foreground">
                    {t('dashboard.yourAccounts')}
                  </h2>
                  <Link
                    to="/accounts"
                    className="text-[11.5px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    {t('dashboard.manage')}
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
                        {getAccountDisplayName(row.account)}
                      </span>
                      <span
                        className={cn(
                          'num text-[12.5px] font-semibold',
                          row.balance < 0 ? 'text-destructive' : 'text-foreground',
                        )}
                      >
                        {formatCurrency(row.balance, currency)}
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
        shareText={t('dashboard.shareText', {
          month: monthName(month),
          app: data.settings.appName,
        })}
        options={{
          appName: data.settings.appName,
          title: t('dashboard.shareTitle', { month: monthName(month) }),
          subtitle: t('dashboard.shareSubtitle', {
            count: formatNumber(data.transactions.length),
          }),
          headline: moneyText(summary.balance, currency),
          headlineCaption: t('dashboard.remainingOfMonth'),
          headlineTone: summary.balance < 0 ? 'expense' : 'income',
          rows: [
            {
              label: t('dashboard.totalIncome'),
              value: moneyText(summary.income, currency),
              tone: 'income' as const,
            },
            {
              label: t('dashboard.totalExpense'),
              value: moneyText(summary.expense, currency),
              tone: 'expense' as const,
            },
            {
              label: t('dashboard.savingRate'),
              value: formatNumber(summary.savingRate, {
                style: 'percent',
                maximumFractionDigits: 0,
              }),
              tone: 'muted' as const,
            },
            {
              label: t('dashboard.topExpenseCategory'),
              value: getCategoryDisplayName(topExpenseCategory?.category, 'dashboard.none'),
              tone: 'muted' as const,
            },
          ],
          meta: t('dashboard.shareMeta', {
            count: formatNumber(data.transactions.length),
          }),
          badges: [monthName(month), CURRENCIES[currency].label],
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t('dashboard.deleteTitle')}
        description={
          pendingDelete
            ? t('dashboard.deleteDesc', {
                name:
                  pendingDelete.note ||
                  categoryById.get(pendingDelete.categoryId)?.name ||
                  t('dashboard.transactionFallback'),
              })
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
  showChevron = false,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone?: 'default' | 'warn';
  showChevron?: boolean;
}) {
  return (
    <Link
      to={to}
      className="rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-secondary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
        <span className="text-primary">{icon}</span>
        <span className="flex-1">{label}</span>
        {showChevron && (
          <ChevronLeft className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={2} />
        )}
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

/** Placeholder shown while the local ledger or the cloud copy is loading. */
function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-3.5 w-56" />
        </div>
        <Skeleton className="h-11 w-36 rounded-xl" />
      </div>
      <Skeleton className="h-48 w-full rounded-3xl" />
      <div className="grid gap-3 lg:grid-cols-2">
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="h-36 w-full rounded-2xl" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  const { t } = useI18n();

  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-card">
      <div className="bg-primary px-6 py-8 text-primary-foreground md:px-8 md:py-10">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10">
          <Sparkles className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <h2 className="mt-4 text-[24px] font-semibold leading-snug md:text-[28px]">
          {t('dashboard.emptyTitle')}
        </h2>
        <p className="mt-2 max-w-md text-[13px] leading-7 text-primary-foreground/80">
          {t('dashboard.emptyBody')}
        </p>
        <Button
          onClick={onAdd}
          className="mt-5 h-11 gap-2 rounded-xl bg-primary-foreground px-5 font-semibold text-primary hover:bg-primary-foreground/90"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          {t('dashboard.emptyCta')}
        </Button>
      </div>

      <div className="grid gap-3 p-5 sm:grid-cols-3 md:p-6">
        {[
          {
            icon: Receipt,
            title: t('dashboard.feature1Title'),
            text: t('dashboard.feature1Body'),
          },
          {
            icon: CircleDollarSign,
            title: t('dashboard.feature2Title'),
            text: t('dashboard.feature2Body'),
          },
          {
            icon: Repeat,
            title: t('dashboard.feature3Title'),
            text: t('dashboard.feature3Body'),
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
        {t('dashboard.emptyDataNote')}
      </p>
    </section>
  );
}
