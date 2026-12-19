import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Repeat,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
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
  getAccountDisplayName,
  getCategoryDisplayName,
  monthKeyOf,
  shiftMonth,
  toIso,
  todayIso,
  type Transaction,
  type Transfer,
  type TxType,
} from '@/lib/ledger';

type Filter = 'all' | TxType | 'transfer';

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
  const accountName = (id: string | null | undefined) => {
    const account = id ? accountById.get(id) : undefined;
    return account ? getAccountDisplayName(account) : '';
  };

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

  // Transfers of the selected month, shown only when the "transfer" filter is on.
  const monthTransfers = useMemo<Transfer[]>(() => {
    const term = query.trim().toLowerCase();
    return data.transfers
      .filter((transfer) => monthKeyOf(transfer.date) === month)
      .filter((transfer) => {
        if (!term) return true;
        const from = accountName(transfer.fromAccountId);
        const to = accountName(transfer.toAccountId);
        return `${transfer.note} ${from} ${to}`.toLowerCase().includes(term);
      })
      .sort((a, b) => b.date.localeCompare(a.date));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountById, data.transfers, month, query]);

  const isTransferFilter = filter === 'transfer';
  const hasRows = isTransferFilter ? monthTransfers.length > 0 : rows.length > 0;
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
    <div className="w-full min-w-0 max-w-full space-y-4 overflow-x-hidden">
      {/* Compact header: title + month switcher in one row, compact buttons below */}
      <div className="flex w-full min-w-0 max-w-full flex-col gap-2">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <h1 className="min-w-0 truncate text-[21px] font-semibold text-foreground md:text-[24px]">
            {t('transactions.title')}
          </h1>
          <div className="flex shrink-0 items-center gap-1 rounded-xl border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setMonth((prev) => shiftMonth(prev, -1))}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t('transactions.prevMonthAria')}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </button>
            <span className="min-w-[92px] max-w-[42vw] truncate text-center text-[13px] font-semibold text-foreground">
              {monthName(month)}
            </span>
            <button
              type="button"
              onClick={() => setMonth((prev) => shiftMonth(prev, 1))}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t('transactions.nextMonthAria')}
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            asChild
            variant="secondary"
            className="h-9 shrink-0 gap-1.5 rounded-lg bg-secondary px-3 text-[12.5px] font-semibold text-secondary-foreground hover:bg-secondary/80"
          >
            <Link to="/recurring">
              <Repeat className="h-3.5 w-3.5" strokeWidth={2} />
              {t('transactions.recurring')}
            </Link>
          </Button>
          <Button
            variant="outline"
            onClick={() => setCopyOpen(true)}
            className="h-9 shrink-0 gap-1.5 rounded-lg border-primary/30 px-3 text-[12.5px] font-semibold text-primary hover:bg-primary/10"
          >
            <Copy className="h-3.5 w-3.5" strokeWidth={2} />
            {t('transactions.copyLastMonth')}
          </Button>
          <Button
            onClick={() => compose.openNew('expense')}
            className="ms-auto h-9 shrink-0 gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            {t('transactions.newTransaction')}
          </Button>
        </div>
      </div>

      <AdSlotBanner placement="transactions_top" />

      {/* Compact single-row summary bar (income | expense | remaining) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
        {/* Compact search + quick filters, directly above the list */}
        <div className="flex flex-col gap-2 border-b border-border p-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('transactions.searchPlaceholder')}
              aria-label={t('transactions.searchAria')}
              className="h-9 rounded-lg bg-background pe-9 text-[13px]"
            />
          </div>

          <div className="flex shrink-0 gap-1 overflow-x-auto rounded-lg bg-secondary p-1">
            {(
              [
                { value: 'all', label: t('transactions.filterAll') },
                { value: 'expense', label: t('transactions.filterExpense') },
                { value: 'income', label: t('transactions.filterIncome') },
                { value: 'transfer', label: t('transactions.filterTransfer') },
              ] as { value: Filter; label: string }[]
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setFilter(item.value)}
                aria-pressed={filter === item.value}
                className={cn(
                  'h-8 shrink-0 whitespace-nowrap rounded-md px-3 text-[12.5px] font-medium transition-colors',
                  filter === item.value
                    ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(20,35,31,0.08)]'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {!hasRows ? (
          <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-secondary text-muted-foreground">
              <SlidersHorizontal className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <p className="text-[14px] font-medium text-foreground">
              {t('transactions.emptyTitle')}
            </p>
            <p className="text-[13px] text-muted-foreground">{t('transactions.emptyBody')}</p>
          </div>
        ) : isTransferFilter ? (
          <ul className="divide-y divide-border">
            {monthTransfers.map((transfer) => (
              <li key={transfer.id} className="flex items-center gap-2.5 px-4 py-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
                  <ArrowLeftRight className="h-4 w-4" strokeWidth={1.9} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-foreground">
                    {accountName(transfer.fromAccountId)} ← {accountName(transfer.toAccountId)}
                  </p>
                  <p className="num truncate text-[11px] text-muted-foreground">
                    {formatDate(new Date(`${transfer.date}T12:00:00`), {
                      day: 'numeric',
                      month: 'long',
                    })}
                    {transfer.note ? ` · ${transfer.note}` : ''}
                  </p>
                </div>
                <span
                  dir="ltr"
                  style={{ unicodeBidi: 'isolate' }}
                  className="num shrink-0 text-[13px] font-semibold text-foreground"
                >
                  {formatCurrency(transfer.amount, currency)}
                </span>
              </li>
            ))}
          </ul>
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

        {hasRows && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-[12px] text-muted-foreground">
            <span className="num">
              {t('transactions.count', {
                count: formatNumber(isTransferFilter ? monthTransfers.length : rows.length),
              })}
            </span>
            <span className="num flex gap-3">
              {isTransferFilter ? (
                <span>
                  {t('transactions.transferTotal', {
                    amount: formatCurrency(
                      monthTransfers.reduce((sum, transfer) => sum + transfer.amount, 0),
                      currency,
                    ),
                  })}
                </span>
              ) : (
                <>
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
                </>
              )}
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
        'min-w-0 rounded-xl border px-3 py-2.5',
        highlight
          ? 'col-span-2 sm:col-span-1 relative overflow-hidden border-emerald-300/25 bg-[linear-gradient(135deg,#07261d_0%,#0f3d2f_52%,#051c15_100%)] text-white shadow-[0_20px_50px_-12px_rgba(4,28,21,0.65)]'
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
      <div className="relative min-w-0">
        <p
          className={cn(
            'text-xs',
            highlight ? 'text-white/75' : 'text-muted-foreground',
          )}
        >
          {label}
        </p>
        <p className="num mt-1 [overflow-wrap:anywhere] text-[15px] font-semibold">{value}</p>
      </div>
    </div>
  );
}