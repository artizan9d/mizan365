import { useReminders } from "@/useReminders";
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  CalendarClock,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  CreditCard,
  Landmark,
  Plus,
  Receipt,
  Repeat,
  Sparkles,
  Wallet,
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
import { lazy, Suspense } from 'react';
import { LoadFailure } from '@/components/LoadFailure';
import { MonthCompare, DailyAverage } from '@/components/MonthCompare';
import { TransactionRow } from '@/components/TransactionRow';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { ShareImageDialog } from '@/components/ShareImageDialog';
import { AdSlotBanner } from '@/components/AdSlotBanner';
import { moneyText } from '@/lib/shareImage';
import { useI18n } from '@/i18n';
import {
  accountsOverview,
  portfolioTotals,
  averageDailyExpense,
  billDueDate,
  categoryTotals,
  creditCardOutstanding,
  debtSummary,
  getCreditCardCycleInfo,
  billRemaining,
  isBillDueIn,
  isBillPaidIn,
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

interface DueItem {
  key: string;
  title: string;
  amount: number;
  dueDate: string | null;
  kind: 'bill' | 'card';
}

const MonthlyChart = lazy(() => import('@/components/MonthlyChart')
  .then(module => ({ default: module.MonthlyChart }))
  .catch(() => ({ default: LoadFailure })));

export default function DashboardPage() {
  const { data, ready, deleteTransaction } = useLedger();
  const reminders = useReminders(data);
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
          bills: data.bills,
          transactions: data.transactions,
          debts: data.debts,
          accounts: data.accounts,
          transfers: data.transfers,
        },
        1,
        month,
      )[0],
    [data.accounts, data.bills, data.debts, data.recurring, data.transactions, data.transfers, month],
  );
  const nextMonthKey = shiftMonth(month, 1);
  const nextForecast = useMemo(
    () =>
      monthlyDuesForecast(
        {
          recurring: data.recurring,
          bills: data.bills,
          transactions: data.transactions,
          debts: data.debts,
          accounts: data.accounts,
          transfers: data.transfers,
        },
        1,
        nextMonthKey,
      )[0],
    [data.accounts, data.bills, data.debts, data.recurring, data.transactions, data.transfers, nextMonthKey],
  );
  const isCurrentMonth = month === currentKey;

  const { liquidity: availableLiquidity, cardOutstandingTotal: cardsOutstanding } =
    useMemo(() => portfolioTotals(accounts), [accounts]);
  const creditCards = useMemo(
    () => accounts.filter((row) => row.account.kind === 'credit'),
    [accounts],
  );
  const otherAccounts = useMemo(
    () => accounts.filter((row) => row.account.kind !== 'credit'),
    [accounts],
  );

  // Nearest bills and credit-card statements still owed, sorted by due date.
  const dueItems = useMemo<DueItem[]>(() => {
    const items: DueItem[] = [];
    data.bills.forEach((bill) => {
      if (!isBillDueIn(bill, month) || isBillPaidIn(bill, month)) return;
      const category = categoryById.get(bill.categoryId);
      items.push({
        key: `bill_${bill.id}`,
        title: bill.name || getCategoryDisplayName(category, 'bills.title'),
        amount: billRemaining(bill, month),
        dueDate: billDueDate(bill, month),
        kind: 'bill',
      });
    });
    data.accounts
      .filter((account) => account.kind === 'credit')
      .forEach((card) => {
        const outstanding = creditCardOutstanding(
          card,
          data.transactions,
          data.transfers,
          data.accounts,
        );
        if (outstanding <= 0) return;
        const cycle = getCreditCardCycleInfo(card);
        items.push({
          key: `card_${card.id}`,
          title: getAccountDisplayName(card),
          amount: outstanding,
          dueDate: cycle?.nextDueDate ?? null,
          kind: 'card',
        });
      });
    return items
      .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
      .slice(0, 4);
  }, [categoryById, data, month]);

  // Categories with a budget cap, most used first.
  const activeBudgets = useMemo(
    () =>
      expenseByCategory
        .filter((item) => item.category.budget && item.category.budget > 0)
        .slice(0, 5),
    [expenseByCategory],
  );

  const isEmpty = !data.transactions.length && !data.transfers.length && !data.bills.length &&
    !data.debts.length && !data.recurring.length && !accounts.some(row => row.balance !== 0);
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
  if (ready && waitingForCloud) return <DashboardSkeleton />;

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 overflow-x-hidden">
      <div className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 truncate text-[21px] font-semibold leading-tight text-foreground md:text-[24px]">
          {ownerName ? t('dashboard.greeting', { name: ownerName }) : t('dashboard.title')}
        </h1>
        <Link to="/reports" className="flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
          <ChartNoAxesCombined size={18}/>{t('reports.insights')}
        </Link>

        <div className="flex max-w-full shrink-0 items-center gap-1 rounded-xl border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setMonth((prev) => shiftMonth(prev, -1))}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('dashboard.prevMonthAria')}
          >
            <ChevronRight className="h-4 w-4" strokeWidth={2} />
          </button>
          <span className="min-w-[100px] max-w-full truncate text-center text-[13px] font-semibold text-foreground">
            {monthName(month)}
          </span>
          <button
            type="button"
            onClick={() => setMonth((prev) => shiftMonth(prev, 1))}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('dashboard.nextMonthAria')}
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      </div>

      <Link to="/calendar" className="flex items-center gap-3 rounded-2xl border bg-card p-4 transition hover:border-primary">
        <CalendarClock className="text-primary" />
        <strong className="flex-1 text-sm">{t("calendar.title")}</strong>
        <span className="rounded-full bg-secondary px-3 py-1 text-xs">{t("calendar.alerts")} · {formatNumber(reminders.items.length + reminders.budgets.length)}</span>
      </Link>
      {isEmpty ? (
        <EmptyState onAdd={() => compose.openNew('expense')} />
      ) : (
        <>
          <div className="grid min-w-0 gap-4 lg:grid-cols-[1fr_1.12fr]">
          <BalancePanel
            summary={summary}
            monthName={monthName(month)}
            currency={currency}
            ownerName={ownerName}
            onShare={() => setShareOpen(true)}
          />

          {/* Quick actions */}
          <section className="grid grid-cols-4 gap-2 lg:col-span-2 lg:row-start-2 lg:gap-4">
            <QuickAction
              icon={<Plus className="h-[18px] w-[18px]" strokeWidth={2.2} />}
              label={t('dashboard.quickExpense')}
              tone="expense"
              onClick={() => compose.openNew('expense')}
            />
            <QuickAction
              icon={<Plus className="h-[18px] w-[18px]" strokeWidth={2.2} />}
              label={t('dashboard.quickIncome')}
              tone="income"
              onClick={() => compose.openNew('income')}
            />
            <QuickAction
              icon={<ArrowLeftRight className="h-[18px] w-[18px]" strokeWidth={2} />}
              label={t('dashboard.quickTransfer')}
              tone="neutral"
              onClick={() => navigate('/accounts?action=transfer')}
            />
            <QuickAction
              icon={<Receipt className="h-[18px] w-[18px]" strokeWidth={2} />}
              label={t('dashboard.quickBill')}
              tone="neutral"
              onClick={() => navigate('/bills')}
            />
          </section>

          <Suspense fallback={<div aria-busy="true" className="h-[300px] rounded-3xl border bg-card motion-safe:animate-pulse" />}>
            <MonthlyChart series={series} currency={currency} />
          </Suspense>
          </div>

          {/* Financial KPIs */}
          <section className="grid min-w-0 gap-4 sm:grid-cols-[1fr_1.12fr]">
            <MonthCompare summary={summary} previous={previous} currency={currency} />
            <KpiCard
              to="/accounts"
              icon={<Wallet className="h-4 w-4" strokeWidth={1.9} />}
              label={t('dashboard.availableLiquidity')}
              value={formatCurrency(availableLiquidity, currency)}
              hint={t('accounts.availableLiquidityHint')}
            />
          </section>

          <AdSlotBanner placement="home_summary" />

          {/* Current / next month dues breakdown */}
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

          {/* (1) Nearest bills & credit-card dues with a direct pay shortcut */}
          <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex min-w-0 items-center gap-1.5 text-[15px] font-semibold text-foreground">
                <CalendarClock className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.9} />
                <span className="truncate">{t('dashboard.dueSoonTitle')}</span>
              </h2>
              <Link
                to="/bills"
                className="shrink-0 rounded-lg px-2 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {t('dashboard.viewBills')}
              </Link>
            </div>
            {dueItems.length === 0 ? (
              <p className="mt-3 rounded-xl bg-secondary/70 px-3 py-2.5 text-[12px] text-muted-foreground">
                {t('dashboard.dueSoonEmpty')}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border/70">
                {dueItems.map((item) => (
                  <li key={item.key} className="flex items-center gap-3 py-2.5">
                    <span
                      className={cn(
                        'grid h-9 w-9 shrink-0 place-items-center rounded-lg',
                        item.kind === 'card'
                          ? 'bg-primary/10 text-primary'
                          : 'bg-secondary text-foreground',
                      )}
                    >
                      {item.kind === 'card' ? (
                        <CreditCard className="h-4 w-4" strokeWidth={1.8} />
                      ) : (
                        <Receipt className="h-4 w-4" strokeWidth={1.8} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-foreground">
                        {item.title}
                      </p>
                      <p className="num text-[11px] text-muted-foreground">
                        {item.dueDate
                          ? t('dashboard.dueOn', { date: shortDay(item.dueDate) })
                          : t('dashboard.dueSoonCard')}
                      </p>
                    </div>
                    <span
                      dir="ltr"
                      style={{ unicodeBidi: 'isolate' }}
                      className="num shrink-0 text-[13.5px] font-semibold text-foreground"
                    >
                      {formatCurrency(item.amount, currency)}
                    </span>
                    <Button
                      onClick={() => navigate('/bills')}
                      className="h-8 shrink-0 rounded-lg px-3 text-[12px] font-semibold"
                    >
                      {t('dashboard.payNow')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* (2) Accounts & cards quick summary */}
          <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="min-w-0 truncate text-[15px] font-semibold text-foreground">
                {t('dashboard.accountsCardsTitle')}
              </h2>
              <Link
                to="/accounts"
                className="shrink-0 rounded-lg px-2 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {t('dashboard.manage')}
              </Link>
            </div>

            <div className="mt-1 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {otherAccounts.map((row) => (
                <div key={row.account.id} className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: row.account.color }}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">
                    {getAccountDisplayName(row.account)}
                  </span>
                  <span
                    className={cn(
                      'num shrink-0 text-[12.5px] font-semibold',
                      row.balance < 0 ? 'text-destructive' : 'text-foreground',
                    )}
                  >
                    {formatCurrency(row.balance, currency)}
                  </span>
                </div>
              ))}
            </div>

            {creditCards.length > 0 && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-secondary/60 px-3 py-2.5">
                <span className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                  <CreditCard className="h-4 w-4 text-primary" strokeWidth={1.9} />
                  {t('dashboard.cardsOutstanding')}
                </span>
                <span
                  dir="ltr"
                  style={{ unicodeBidi: 'isolate' }}
                  className="num text-[13.5px] font-semibold text-destructive"
                >
                  {formatCurrency(cardsOutstanding, currency)}
                </span>
              </div>
            )}
          </section>

          {/* (3) Active budgets */}
          <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="min-w-0 truncate text-[15px] font-semibold text-foreground">
                {t('dashboard.activeBudgetsTitle')}
              </h2>
              <Link
                to="/budgets"
                className="shrink-0 rounded-lg px-2 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {t('dashboard.manageBudgets')}
              </Link>
            </div>
            {activeBudgets.length === 0 ? (
              <p className="mt-3 text-[13px] text-muted-foreground">{t('dashboard.budgetsEmpty')}</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {activeBudgets.map((item) => {
                  const budget = item.category.budget ?? 0;
                  const ratio = budget > 0 ? item.total / budget : 0;
                  const over = ratio > 1;
                  return (
                    <li key={item.category.id}>
                      <div className="flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="min-w-0 truncate text-foreground">
                          {getCategoryDisplayName(item.category)}
                        </span>
                        <span className="num shrink-0 text-muted-foreground">
                          {t('common.budgetShare', {
                            percent: formatNumber(Math.min(ratio, 9.99), {
                              style: 'percent',
                              maximumFractionDigits: 0,
                            }),
                            amount: formatCurrency(budget, currency),
                          })}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className={cn(
                            'h-full rounded-full transition-[width] duration-300',
                            over ? 'bg-destructive' : 'bg-primary',
                          )}
                          style={{ width: `${Math.min(ratio, 1) * 100}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="grid w-full min-w-0 max-w-full gap-3 sm:grid-cols-3">
            <QuickStat
              to="/accounts"
              icon={<Landmark className="h-4 w-4" strokeWidth={1.9} />}
              label={t('dashboard.totalAccounts')}
              value={formatCurrency(totalBalance(data), currency)}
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
              icon={<CircleDollarSign className="h-4 w-4" strokeWidth={1.9} />}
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
          </section>

          {/* Latest transactions (moved to the bottom, just above the footer) */}
          <div className="grid w-full min-w-0 max-w-full grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
            <section className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="min-w-0 truncate text-[15px] font-semibold text-foreground">
                  {t('dashboard.recentTransactions')}
                </h2>
                <Link
                  to="/transactions"
                  className="shrink-0 rounded-lg px-2 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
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

function QuickAction({
  icon,
  label,
  tone,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  tone: 'expense' | 'income' | 'neutral';
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card px-1 py-3 text-center transition hover:border-primary/40 hover:shadow-sm sm:flex-row sm:gap-3 sm:py-4 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        className={cn(
          'grid h-9 w-9 place-items-center rounded-xl',
          tone === 'expense'
            ? 'bg-orange-500/10 text-[hsl(var(--expense))]'
            : tone === 'income'
              ? 'bg-teal-500/10 text-[hsl(var(--income))]'
              : 'bg-secondary text-foreground',
        )}
      >
        {icon}
      </span>
      <span className="text-[11.5px] font-medium leading-tight text-foreground sm:text-sm">{label}</span>
    </button>
  );
}

function KpiCard({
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
      className="flex min-w-0 flex-col justify-center rounded-2xl border border-border bg-card p-5 transition-colors hover:bg-secondary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
        <span className="text-primary">{icon}</span>
        <span className="truncate">{label}</span>
      </p>
      <p
        className={cn(
          'num mt-1.5 text-[20px] font-semibold',
          tone === 'warn' ? 'text-[#C2563C]' : 'text-foreground',
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-[11.5px] text-muted-foreground">{hint}</p>
    </Link>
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
      className="flex min-w-0 flex-col justify-center rounded-2xl border border-border bg-card p-5 transition-colors hover:bg-secondary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-10 w-36 rounded-xl" />
      </div>
      <Skeleton className="h-44 w-full rounded-3xl" />
      <div className="grid grid-cols-4 gap-2">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
      </div>
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  const { t } = useI18n();

  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-card">
      <div className="finance-hero px-6 py-8 md:px-10 md:py-12">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10">
          <Sparkles className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <h2 className="mt-4 text-[24px] font-semibold leading-snug md:text-[28px]">
          {t('dashboard.emptyTitle')}
        </h2>
        <p className="mt-2 max-w-md text-[13px] leading-7 text-white/80">
          {t('dashboard.emptyBody')}
        </p>
        <Button
          onClick={onAdd}
          className="mt-5 h-11 gap-2 rounded-xl bg-teal-200 px-5 font-semibold text-slate-950 hover:bg-teal-100"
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
