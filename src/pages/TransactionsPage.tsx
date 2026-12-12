import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Copy, Plus, Repeat, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { useCompose } from '@/components/AppShell';
import { TransactionRow } from '@/components/TransactionRow';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { ShareImageDialog } from '@/components/ShareImageDialog';
import { CopyExpensesDialog } from '@/components/CopyExpensesDialog';
import { AdSlotBanner } from '@/components/AdSlotBanner';
import { transactionShareOptions } from '@/lib/shareImage';
import { excludedAccountIds, groupByDate, monthSummary, resolveAccountId, transactionsOfMonth } from '@/lib/calc';
import { useI18n } from '@/i18n';
import {
  getCategoryDisplayName,
  monthKeyOf,
  shiftMonth,
  toIso,
  todayIso,
  type Transaction,
  type TxType,
} from '@/lib/ledger';

type Filter = 'all' | TxType;

export default function TransactionsPage() {
  const { data, deleteTransaction } = useLedger();
  const compose = useCompose();
  const { t, formatNumber, formatCurrency, formatDate } = useI18n();
  const [month, setMonth] = useState(monthKeyOf(todayIso()));
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null);
  const [pendingShare, setPendingShare] = useState<Transaction | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);

  const currency = data.settings.currency;
  const categoryById = useMemo(
    () => new Map(data.categories.map((category) => [category.id, category])),
    [data.categories],
  );
  const accountById = useMemo(
    () => new Map(data.accounts.map((account) => [account.id, account])),
    [data.accounts],
  );

  // Same totals as the month panel: hidden accounts are excluded.
  const summary = useMemo(
    () => monthSummary(data.transactions, month, data.accounts),
    [data.accounts, data.transactions, month],
  );
  const excludedIds = useMemo(() => excludedAccountIds(data.accounts), [data.accounts]);
  const isHiddenAccountTx = useCallback(
    (tx: Transaction) => excludedIds.has(resolveAccountId(tx.accountId, data.accounts)),
    [data.accounts, excludedIds],
  );

  const rows = useMemo(() => {
    const term = query.trim();
    return transactionsOfMonth(data.transactions, month)
      .filter((tx) => (filter === 'all' ? true : tx.type === filter))
      .filter((tx) => {
        if (!term) return true;
        const category = categoryById.get(tx.categoryId);
        const categoryName = category ? getCategoryDisplayName(category) : '';
        return `${tx.note} ${categoryName}`.includes(term);
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [categoryById, data.transactions, filter, month, query]);

  const groups = useMemo(() => groupByDate(rows), [rows]);
  const filteredTotals = useMemo(
    () => ({
      income: rows
        .filter((tx) => tx.type === 'income' && !isHiddenAccountTx(tx))
        .reduce((sum, tx) => sum + tx.amount, 0),
      expense: rows
        .filter((tx) => tx.type === 'expense' && !isHiddenAccountTx(tx))
        .reduce((sum, tx) => sum + tx.amount, 0),
    }),
    [isHiddenAccountTx, rows],
  );

  // Localized month name from a YYYY-MM key.
  const monthName = (key: string) => {
    const [year, monthIndex] = key.split('-').map(Number);
    return formatDate(new Date(year, monthIndex - 1, 1), { month: 'long', year: 'numeric' });
  };

  // Localized day heading ("Today", "Yesterday", or weekday + day + month).
  const dayName = (iso: string) => {
    if (iso === todayIso()) return t('transactions.today');
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (iso === toIso(yesterday)) return t('transactions.yesterday');
    return formatDate(new Date(`${iso}T12:00:00`), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">
            {t('transactions.title')}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">{t('transactions.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setCopyOpen(true)}
            className="h-11 shrink-0 gap-2 rounded-xl border-primary/30 text-[13px] font-semibold text-primary hover:bg-primary/10"
          >
            <Copy className="h-4 w-4" strokeWidth={2} />
            {t('transactions.copyLastMonth')}
          </Button>
          <Button
            asChild
            variant="secondary"
            className="h-11 shrink-0 gap-2 rounded-xl bg-secondary text-[13px] font-semibold text-secondary-foreground hover:bg-secondary/80"
          >
            <Link to="/recurring">
              <Repeat className="h-4 w-4" strokeWidth={2} />
              {t('transactions.recurring')}
            </Link>
          </Button>
          <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setMonth((prev) => shiftMonth(prev, -1))}
              className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t('transactions.prevMonthAria')}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </button>
            <span className="min-w-[104px] text-center text-[13px] font-semibold text-foreground">
              {monthName(month)}
            </span>
            <button
              type="button"
              onClick={() => setMonth((prev) => shiftMonth(prev, 1))}
              className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t('transactions.nextMonthAria')}
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>

      <AdSlotBanner placement="transactions_top" />

      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryTile
          label={t('transactions.monthIncome')}
          value={formatCurrency(summary.income, currency)}
        />
        <SummaryTile
          label={t('transactions.monthExpense')}
          value={formatCurrency(summary.expense, currency)}
        />
        <SummaryTile
          label={t('transactions.remaining')}
          value={formatCurrency(summary.balance, currency)}
          highlight
        />
      </div>

      <section className="rounded-2xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
          <div className="flex gap-1 rounded-xl bg-secondary p-1">
            {(
              [
                { value: 'all', label: t('transactions.filterAll') },
                { value: 'expense', label: t('transactions.filterExpense') },
                { value: 'income', label: t('transactions.filterIncome') },
              ] as { value: Filter; label: string }[]
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setFilter(item.value)}
                aria-pressed={filter === item.value}
                className={cn(
                  'h-9 rounded-lg px-3 text-[13px] font-medium transition-colors',
                  filter === item.value
                    ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(20,35,31,0.08)]'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1">
            <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('transactions.searchPlaceholder')}
              aria-label={t('transactions.searchAria')}
              className="h-11 rounded-xl bg-background pe-9 text-[13px]"
            />
          </div>

          <Button
            onClick={() => compose.openNew('expense')}
            className="h-11 shrink-0 gap-2 rounded-xl text-[13px] font-semibold"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            {t('transactions.newTransaction')}
          </Button>
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-16 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-secondary text-muted-foreground">
              <SlidersHorizontal className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <p className="text-[14px] font-medium text-foreground">
              {t('transactions.emptyTitle')}
            </p>
            <p className="text-[13px] text-muted-foreground">{t('transactions.emptyBody')}</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {groups.map((group) => (
              <div key={group.date} className="px-4 py-3">
                <div className="mb-1 flex items-center justify-between">
                  <p className="text-[12px] font-medium text-muted-foreground">
                    {dayName(group.date)}
                  </p>
                  <p className="num text-[11px] text-muted-foreground">
                    {formatCurrency(
                      group.items.reduce(
                        (sum, tx) =>
                          isHiddenAccountTx(tx)
                            ? sum
                            : sum + (tx.type === 'income' ? tx.amount : -tx.amount),
                        0,
                      ),
                      currency,
                    )}
                  </p>
                </div>
                <div className="space-y-0.5">
                  {group.items.map((tx) => (
                    <TransactionRow
                      key={tx.id}
                      transaction={tx}
                      category={categoryById.get(tx.categoryId)}
                      account={accountById.get(tx.accountId)}
                      currency={currency}
                      onEdit={() => compose.openEdit(tx)}
                      onDelete={() => setPendingDelete(tx)}
                      onShare={() => setPendingShare(tx)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-[12px] text-muted-foreground">
            <span className="num">
              {t('transactions.count', { count: formatNumber(rows.length) })}
            </span>
            <span className="num flex gap-3">
              <span>
                {t('transactions.incomeTotal', {
                  amount: formatCurrency(filteredTotals.income, currency),
                })}
              </span>
              <span>
                {t('transactions.expenseTotal', {
                  amount: formatCurrency(filteredTotals.expense, currency),
                })}
              </span>
            </span>
          </div>
        )}
      </section>

      <CopyExpensesDialog
        open={copyOpen}
        onOpenChange={setCopyOpen}
        defaultMonth={shiftMonth(month, -1)}
      />

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t('transactions.deleteTitle')}
        description={
          pendingDelete
            ? t('transactions.deleteDesc', {
                name:
                  pendingDelete.note ||
                  getCategoryDisplayName(
                    categoryById.get(pendingDelete.categoryId),
                    'transactions.transactionFallback',
                  ),
              })
            : ''
        }
        onConfirm={() => {
          if (pendingDelete) deleteTransaction(pendingDelete.id);
          setPendingDelete(null);
        }}
      />

      {pendingShare && (
        <ShareImageDialog
          open={Boolean(pendingShare)}
          onOpenChange={(open) => !open && setPendingShare(null)}
          filename={`mizan-tx-${pendingShare.id}.png`}
          shareText={t('transactions.shareText', { app: data.settings.appName })}
          options={transactionShareOptions(
            pendingShare,
            categoryById.get(pendingShare.categoryId),
            accountById.get(pendingShare.accountId),
            currency,
            data.settings.appName,
          )}
        />
      )}
    </div>
  );
}

function SummaryTile({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border p-4',
        highlight
          ? 'relative overflow-hidden border-emerald-300/25 bg-[linear-gradient(135deg,#07261d_0%,#0f3d2f_52%,#051c15_100%)] text-primary-foreground shadow-[0_20px_50px_-12px_rgba(4,28,21,0.65)]'
          : 'border-border bg-card',
      )}
    >
      {highlight && (
        <>
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_80%_at_12%_-10%,rgba(255,255,255,0.2),transparent_58%),linear-gradient(115deg,rgba(255,255,255,0.14)_0%,rgba(255,255,255,0.03)_30%,transparent_48%)]"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
          />
        </>
      )}
      <div className="relative">
        <p
          className={cn(
            'text-[12px]',
            highlight ? 'text-primary-foreground/75' : 'text-muted-foreground',
          )}
        >
          {label}
        </p>
        <p className="num mt-1.5 text-[19px] font-semibold">{value}</p>
      </div>
    </div>
  );
}