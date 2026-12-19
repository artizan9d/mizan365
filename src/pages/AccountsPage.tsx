import { RenameButton } from '@/components/RenameButton';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, CreditCard, Eye, EyeOff, Landmark, Plus, ScrollText, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { Checkbox } from '@/components/ui/checkbox';
import { accountKindIcon } from '@/components/AccountRow';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { TransferDialog } from '@/components/TransferDialog';
import { CardMigrationDialog } from '@/components/CardMigrationDialog';
import { AmountInput } from '@/components/AmountInput';
import { AdSlotBanner } from '@/components/AdSlotBanner';
import {
  accountsOverview,
  portfolioTotals,
  totalBalance,
  creditCardOutstanding,
  getCreditCardCycleInfo,
  resolveAccountId,
} from '@/lib/calc';
import { resolveAmount } from '@/lib/mathEval';
import { useI18n } from '@/i18n';
import {
  ACCOUNT_LABELS,
  getAccountDisplayName,
  monthKeyOf,
  todayIso,
  type AccountKind,
  type Transfer,
} from '@/lib/ledger';

const PALETTE = ['#145043', '#3E6F8E', '#C08A2E', '#8A5A9B', '#C2563C', '#4A7C59', '#6B7A75'];

export default function AccountsPage() {
  const { data, addAccount, updateAccount, deleteAccount, addTransfer, deleteTransfer } = useLedger();
  const navigate = useNavigate();
  const { t, formatNumber, formatCurrency, formatDate } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const currency = data.settings.currency;
  const month = monthKeyOf(todayIso());

  const [tab, setTab] = useState<'accounts' | 'cards'>('accounts');
  const [accountOpen, setAccountOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [migrationOpen, setMigrationOpen] = useState(false);
  const [transferFrom, setTransferFrom] = useState<string | null>(null);
  const [transferTo, setTransferTo] = useState<string | null>(null);
  const [pendingAccount, setPendingAccount] = useState<string | null>(null);
  const [pendingTransfer, setPendingTransfer] = useState<Transfer | null>(null);
  const [showAllTransfers, setShowAllTransfers] = useState(false);

  const openTransfer = (fromAccountId: string | null = null, toAccountId: string | null = null) => {
    setTransferFrom(fromAccountId);
    setTransferTo(toAccountId);
    setTransferOpen(true);
  };

  // Fallback deep link: /accounts?transferFrom=<accountId> opens the dialog
  // with that account preselected as the source.
  useEffect(() => {
    const fromId = searchParams.get('transferFrom');
    if (!fromId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('transferFrom');
    setSearchParams(next, { replace: true });
    openTransfer(fromId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const rows = useMemo(() => accountsOverview(data, month), [data, month]);
  const accountRows = useMemo(() => rows.filter((row) => row.account.kind !== 'credit'), [rows]);
  const cardRows = useMemo(() => rows.filter((row) => row.account.kind === 'credit'), [rows]);

  const { liquidity, cardOutstandingTotal, cardLimitTotal, cardAvailable } = useMemo(
    () => portfolioTotals(rows), [rows],
  );
  const excluded = rows.filter(row => row.account.includeInTotal === false).length;

  // All transfers, newest first. The card below shows the latest five by
  // default and can expand to the full list, so the page stays short even when
  // there are dozens of transfers.
  const transfers = useMemo(
    () => [...data.transfers].sort((a, b) => b.date.localeCompare(a.date)),
    [data.transfers],
  );
  const visibleTransfers = showAllTransfers ? transfers : transfers.slice(0, 5);

  // Localized month name from a YYYY-MM key.
  const monthName = (key: string) => {
    const [year, monthIndex] = key.split('-').map(Number);
    return formatDate(new Date(year, monthIndex - 1, 1), { month: 'long', year: 'numeric' });
  };

  const accountName = (id: string) =>
    data.accounts.find((account) => account.id === id)?.name ??
    t('accounts.deletedAccountFallback');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">
            {t('accounts.title')}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">{t('accounts.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => navigate('/statement')}
            className="h-10 gap-1.5 rounded-xl px-3 text-[13px] font-medium"
          >
            <ScrollText className="h-4 w-4" strokeWidth={1.9} />
            {t('accounts.statement')}
          </Button>
          <Button
            variant="outline"
            onClick={() => openTransfer()}
            className="h-10 gap-1.5 rounded-xl border border-border bg-card px-3 text-[13px] font-semibold text-foreground hover:bg-muted hover:text-foreground"
          >
            <ArrowLeftRight className="h-4 w-4" strokeWidth={1.9} />
            {t('accounts.transfer')}
          </Button>
          <Button
            variant="outline"
            onClick={() => setMigrationOpen(true)}
            className="h-10 gap-1.5 rounded-xl border border-border bg-card px-3 text-[13px] font-medium text-foreground hover:bg-muted hover:text-foreground"
          >
            <CreditCard className="h-4 w-4" strokeWidth={1.9} />
            {t('migration.button')}
          </Button>
          <Button
            onClick={() => setAccountOpen(true)}
            className="h-10 gap-1.5 rounded-xl bg-primary px-3 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            {t('accounts.newAccount')}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
        {(['accounts', 'cards'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            aria-pressed={tab === value}
            className={cn(
              'h-10 rounded-lg text-[13px] font-semibold transition-colors',
              tab === value
                ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(20,35,31,0.08)]'
                : 'text-muted-foreground',
            )}
          >
            {value === 'accounts' ? t('accounts.tabAccounts') : t('accounts.tabCards')}
          </button>
        ))}
      </div>

      {tab === 'accounts' ? (
        <>
          <section className="finance-hero rounded-3xl p-5 md:p-6">
            <p className="text-[13px] text-teal-100">{t('accounts.availableLiquidity')}</p>
            <p className="num mt-1 text-[30px] font-semibold leading-tight md:text-[34px]">
              <bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                {liquidity < 0 ? '−' : ''}
                {formatCurrency(Math.abs(liquidity), currency)}
              </bdi>
            </p>
            <p className="mt-1 text-[11.5px] text-teal-100">
              {t('accounts.availableLiquidityHint')}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/15 pt-4">
              <div className="rounded-2xl bg-white/10 p-3">
                <p className="text-xs text-teal-100">{t('dashboard.totalAccounts')}</p>
                <p className="num mt-2 break-words font-semibold">{formatCurrency(totalBalance(data), currency)}</p>
              </div>
              <button className="rounded-2xl bg-white/10 p-3 text-start hover:bg-white/20" onClick={() => setTab('cards')}>
                <p className="text-xs text-teal-100">{t('dashboard.cardsOutstanding')}</p>
                <p className="num mt-2 break-words font-semibold">{formatCurrency(cardOutstandingTotal, currency)}</p>
              </button>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {excluded > 0 && <span className="text-xs text-teal-100">{t('common.excludedFromTotal', {count: formatNumber(excluded)})}</span>}
              <span className="rounded-full bg-white/10 px-3 py-1 text-[11.5px]">
                {t('common.accountsCount', { count: formatNumber(accountRows.length) })}
              </span>
              <span className="text-[11.5px] text-teal-100">{monthName(month)}</span>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-foreground">{t('accounts.yourAccounts')}</h2>
            </div>
            <div className="mt-1 divide-y divide-border/70">
              {accountRows.map((row) => {
                const Icon = accountKindIcon(row.account.kind);
                return (
                  <div key={row.account.id} className="flex flex-col gap-2 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/accounts/${row.account.id}`)}
                        className="flex min-w-0 flex-1 basis-36 items-center gap-2.5 rounded-xl text-start focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        <span
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                          style={{ backgroundColor: `${row.account.color}14`, color: row.account.color }}
                          aria-hidden
                        >
                          <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                        </span>
                        <span className="min-w-0">
                          <span className="block [overflow-wrap:anywhere] text-[14.5px] font-semibold text-foreground">
                            {getAccountDisplayName(row.account)}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            {ACCOUNT_LABELS[row.account.kind]}
                            {row.account.includeInTotal === false && (
                              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                {t('accounts.excludedBadge')}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                      <div className="ms-auto flex max-w-full flex-wrap items-center gap-2">
                        <span
                          dir="ltr"
                          className={cn(
                            'num font-bold whitespace-nowrap',
                            row.balance < 0 ? 'text-destructive' : 'text-foreground',
                          )}
                        >
                          {formatCurrency(row.balance, currency)}
                        </span>
                        <div className="flex shrink-0 items-center"><RenameButton item={row.account} /><button
                          type="button"
                          onClick={() => setPendingAccount(row.account.id)}
                          aria-label={t('accounts.deleteAccountAria', { name: getAccountDisplayName(row.account) })}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                        </button></div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-border/40 pt-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          updateAccount(row.account.id, {
                            includeInTotal: row.account.includeInTotal === false,
                          })
                        }
                        aria-pressed={row.account.includeInTotal !== false}
                        title={
                          row.account.includeInTotal === false
                            ? t('accounts.includeTooltip')
                            : t('accounts.excludeTooltip')
                        }
                        className={cn(
                          'inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 font-medium transition-colors',
                          row.account.includeInTotal === false
                            ? 'bg-muted/60 text-muted-foreground hover:bg-muted'
                            : 'bg-primary/10 text-primary hover:bg-primary/20',
                        )}
                      >
                        {row.account.includeInTotal === false ? (
                          <EyeOff className="h-3 w-3" strokeWidth={1.9} />
                        ) : (
                          <Eye className="h-3 w-3" strokeWidth={1.9} />
                        )}
                        {row.account.includeInTotal === false
                          ? t('accounts.outsideTotal')
                          : t('accounts.insideTotal')}
                      </button>
                      {row.opening > 0 && (
                        <span className="whitespace-nowrap rounded-md bg-muted/60 px-2 py-0.5 text-muted-foreground">
                          {t('accounts.opening')}{' '}
                          <span dir="ltr" className="num text-foreground">
                            {formatCurrency(row.opening, currency)}
                          </span>
                        </span>
                      )}
                      <span className="whitespace-nowrap rounded-md bg-muted/60 px-2 py-0.5 text-muted-foreground">
                        {t('accounts.income')}{' '}
                        <span dir="ltr" className="num text-foreground">
                          +{formatCurrency(row.income, currency)}
                        </span>
                      </span>
                      <span className="whitespace-nowrap rounded-md bg-muted/60 px-2 py-0.5 text-muted-foreground">
                        {t('accounts.expense')}{' '}
                        <span dir="ltr" className="num text-foreground">
                          −{formatCurrency(row.expense, currency)}
                        </span>
                      </span>
                      {row.netTransfers !== 0 && (
                        <span className="whitespace-nowrap rounded-md bg-muted/60 px-2 py-0.5 text-muted-foreground">
                          {t('accounts.transfers')}{' '}
                          <span dir="ltr" className="num text-foreground">
                            {formatCurrency(row.netTransfers, currency)}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <div className="rounded-2xl border border-border bg-card p-5">
              <h2 className="text-[15px] font-semibold text-foreground">{t('accounts.transfersTitle')}</h2>
              {transfers.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-secondary text-muted-foreground">
                    <ArrowLeftRight className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                  <p className="text-[13px] text-muted-foreground">{t('accounts.noTransfers')}</p>
                </div>
              ) : (
                <>
                  <ul className="mt-3 divide-y divide-border/70">
                    {visibleTransfers.map((transfer) => (
                      <li key={transfer.id} className="flex items-center gap-2 py-2.5">
                        <span className="grid h-9 w-9 place-items-center rounded-lg bg-secondary text-primary">
                          <ArrowLeftRight className="h-4 w-4" strokeWidth={1.9} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-foreground">
                            {accountName(transfer.fromAccountId)} ← {accountName(transfer.toAccountId)}
                          </p>
                          <p className="num text-[11px] text-muted-foreground">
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
                          className="num text-[13px] font-semibold text-foreground"
                        >
                          {formatCurrency(transfer.amount, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingTransfer(transfer)}
                          aria-label={t('accounts.deleteTransferAria')}
                          className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {transfers.length > 5 && (
                    <Button
                      variant="outline"
                      onClick={() => setShowAllTransfers((prev) => !prev)}
                      className="mt-3 h-9 w-full rounded-xl border-dashed text-[12.5px] font-medium"
                    >
                      {showAllTransfers
                        ? t('accounts.showLessTransfers')
                        : t('accounts.showMoreTransfers', {
                            count: formatNumber(transfers.length - 5),
                          })}
                    </Button>
                  )}
                </>
              )}
            </div>

            <div className="rounded-2xl border border-border bg-card p-5">
              <h2 className="text-[15px] font-semibold text-foreground">{t('accounts.byKind')}</h2>
              <ul className="mt-3 space-y-2">
                {(Object.keys(ACCOUNT_LABELS) as AccountKind[])
                  .filter((kind) => kind !== 'credit')
                  .map((kind) => {
                    const list = accountRows.filter((row) => row.account.kind === kind);
                    if (list.length === 0) return null;
                    const Icon = accountKindIcon(kind);
                    const subtotal = list.reduce((sum, row) => sum + row.balance, 0);
                    return (
                      <li key={kind} className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-primary" strokeWidth={1.8} />
                        <span className="flex-1 text-[13px] text-foreground">
                          {ACCOUNT_LABELS[kind]}
                          <span className="ms-1.5 text-[11px] text-muted-foreground">
                            ({formatNumber(list.length)})
                          </span>
                        </span>
                        <span
                          dir="ltr"
                          style={{ unicodeBidi: 'isolate' }}
                          className="num text-[13px] font-semibold text-foreground"
                        >
                          {formatCurrency(subtotal, currency)}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          </section>
        </>
      ) : (
        <>
          <section className="finance-hero rounded-3xl p-5 md:p-6">
            <p className="text-[13px] text-teal-100">
              {t('accounts.cardsOutstandingTotal')}
            </p>
            <p className="num mt-1 text-[30px] font-semibold leading-tight md:text-[34px]">
              <bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                {formatCurrency(cardOutstandingTotal, currency)}
              </bdi>
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/10 px-3 py-2.5">
                <p className="text-[11.5px] text-teal-100">
                  {t('accounts.cardsLimitTotal')}
                </p>
                <p className="num mt-1 text-[15px] font-semibold">
                  {formatCurrency(cardLimitTotal, currency)}
                </p>
              </div>
              <div className="rounded-xl bg-white/10 px-3 py-2.5">
                <p className="text-[11.5px] text-teal-100">
                  {t('accounts.cardsAvailable')}
                </p>
                <p className="num mt-1 text-[15px] font-semibold">
                  {formatCurrency(cardAvailable, currency)}
                </p>
              </div>
            </div>
          </section>

          {cardRows.length === 0 ? (
            <section className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card px-5 py-12 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary">
                <CreditCard className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <p className="text-[14px] font-medium text-foreground">{t('accounts.cardsEmptyTitle')}</p>
              <p className="max-w-sm text-[13px] leading-6 text-muted-foreground">
                {t('accounts.cardsEmptyBody')}
              </p>
            </section>
          ) : (
            <section className="grid gap-4 sm:grid-cols-2">
              {cardRows.map((row) => {
                const card = row.account;
                const outstanding = creditCardOutstanding(
                  card,
                  data.transactions,
                  data.transfers,
                  data.accounts,
                );
                const cycle = getCreditCardCycleInfo(card);
                const limit = card.creditLimit ?? 0;
                const usage = limit > 0 ? Math.min(outstanding / limit, 1) : null;
                return (
                  <div
                    key={card.id}
                    className="relative overflow-hidden rounded-2xl p-5 text-white shadow-[0_10px_30px_-12px_rgba(15,23,42,0.55)]"
                    style={{
                      backgroundImage: `linear-gradient(135deg, ${card.color} 0%, ${card.color}b3 55%, #0b1220 150%)`,
                    }}
                  >
                    <span
                      className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/10"
                      aria-hidden
                    />
                    <div className="relative flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-5 w-5" strokeWidth={1.8} />
                        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium">
                          {t('bills.cardBadge')}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center"><RenameButton item={card} /><button
                        type="button"
                        onClick={() => setPendingAccount(card.id)}
                        aria-label={t('accounts.deleteAccountAria', { name: getAccountDisplayName(card) })}
                        className="grid h-8 w-8 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                      </button></div>
                    </div>

                    <p className="relative mt-3 text-[17px] font-semibold leading-snug">
                      {getAccountDisplayName(card)}
                    </p>

                    <p className="relative mt-3 text-[11.5px] text-white/70">
                      {t('accounts.cardOutstanding')}
                    </p>
                    <p className="num relative text-[26px] font-semibold leading-tight">
                      <bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                        {formatCurrency(outstanding, currency)}
                      </bdi>
                    </p>

                    {usage !== null && (
                      <div className="relative mt-3">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                          <div
                            className="h-full rounded-full bg-white"
                            style={{ width: `${Math.round(usage * 100)}%` }}
                          />
                        </div>
                        <p className="mt-1.5 text-[11px] text-white/70">
                          {t('accounts.cardLimitUsage', {
                            percent: `${formatNumber(Math.round(usage * 100))}%`,
                          })}
                        </p>
                      </div>
                    )}

                    {cycle && (
                      <div className="relative mt-3 flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px]">
                          {t('accounts.cardCloseBadge', { day: formatNumber(cycle.closingDay) })}
                        </span>
                        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px]">
                          {t(
                            cycle.dueMonthKey === month
                              ? 'accounts.cardDueThisMonth'
                              : 'accounts.cardDueNextMonth',
                            { day: formatNumber(cycle.dueDay) },
                          )}
                        </span>
                      </div>
                    )}

                    <div className="relative mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => openTransfer(null, card.id)}
                        className="h-10 flex-1 rounded-xl bg-white text-[13px] font-semibold text-slate-900 transition-opacity hover:opacity-90"
                      >
                        {t('accounts.cardPay')}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/accounts/${card.id}`)}
                        className="h-10 rounded-xl border border-white/30 px-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/10"
                      >
                        {t('accounts.cardMovements')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}

      <AdSlotBanner placement="accounts_bottom" />

      <AddAccountDialog
        open={accountOpen}
        onOpenChange={setAccountOpen}
        onSubmit={(input) => {
          addAccount(input);
          toast.success(t('accounts.toastAdded'));
          setAccountOpen(false);
        }}
      />

      <TransferDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        defaultFromAccountId={transferFrom}
        defaultToAccountId={transferTo}
        onSubmit={(input) => {
          addTransfer(input);
          toast.success(t('accounts.toastTransferSaved'));
          setTransferOpen(false);
        }}
      />

      <CardMigrationDialog open={migrationOpen} onOpenChange={setMigrationOpen} />

      <ConfirmDeleteDialog
        open={Boolean(pendingAccount)}
        onOpenChange={(open) => !open && setPendingAccount(null)}
        title={t('accounts.deleteAccountTitle')}
        description={t('accounts.deleteAccountDesc')}
        onConfirm={() => {
          if (!pendingAccount) return;
          const ok = deleteAccount(pendingAccount);
          toast[ok ? 'success' : 'error'](
            ok ? t('accounts.toastAccountDeleted') : t('accounts.toastAccountInUse'),
          );
          setPendingAccount(null);
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(pendingTransfer)}
        onOpenChange={(open) => !open && setPendingTransfer(null)}
        title={t('accounts.deleteTransferTitle')}
        description={t('accounts.deleteTransferDesc')}
        onConfirm={() => {
          if (pendingTransfer) deleteTransfer(pendingTransfer.id);
          setPendingTransfer(null);
          toast.success(t('accounts.toastTransferDeleted'));
        }}
      />
    </div>
  );
}

function AddAccountDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: {
    name: string;
    kind: AccountKind;
    openingBalance: number;
    color: string;
    note: string;
    includeInTotal: boolean;
    statementClosingDay?: number;
    statementDueDay?: number;
    creditLimit?: number;
  }) => void;
}) {
  const { data } = useLedger();
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AccountKind>('bank');
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [opening, setOpening] = useState('');
  const [color, setColor] = useState(PALETTE[1]);
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [error, setError] = useState('');

  const reset = () => {
    setName('');
    setKind('bank');
    setClosingDay('');
    setDueDay('');
    setCreditLimit('');
    setOpening('');
    setColor(PALETTE[1]);
    setIncludeInTotal(true);
    setError('');
  };

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('accounts.errorNameRequired'));
      return;
    }
    if (data.accounts.some((account) => account.name === trimmed)) {
      setError(t('accounts.errorNameTaken'));
      return;
    }
    let statementClosingDay: number | undefined;
    let statementDueDay: number | undefined;
    let parsedLimit: number | undefined;
    if (kind === 'credit') {
      const parsedClosing = Number.parseInt(closingDay, 10);
      const parsedDue = Number.parseInt(dueDay, 10);
      const validDay = (value: number) => Number.isInteger(value) && value >= 1 && value <= 31;
      if (!validDay(parsedClosing) || !validDay(parsedDue)) {
        setError(t('accounts.errorBillingDay'));
        return;
      }
      statementClosingDay = parsedClosing;
      statementDueDay = parsedDue;
      const limitValue = resolveAmount(creditLimit);
      parsedLimit = limitValue > 0 ? limitValue : undefined;
    }
    onSubmit({
      name: trimmed,
      kind,
      openingBalance: resolveAmount(opening),
      color,
      note: '',
      includeInTotal,
      statementClosingDay,
      statementDueDay,
      creditLimit: parsedLimit,
    });
    reset();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[92vh] w-[calc(100vw-24px)] max-w-md overflow-y-auto rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle className="text-lg font-semibold">{t('accounts.newAccount')}</DialogTitle>
          <DialogDescription className="text-[13px]">{t('accounts.dialogDesc')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="acc-name" className="text-[13px] text-muted-foreground">
              {t('accounts.nameLabel')}
            </Label>
            <Input
              id="acc-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError('');
              }}
              placeholder={t('accounts.namePlaceholder')}
              className="h-11 rounded-xl"
            />
            {error && <p className="text-[13px] text-destructive">{error}</p>}
          </div>

          <div className="space-y-2">
            <span className="block text-[13px] text-muted-foreground">{t('accounts.kindLabel')}</span>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(ACCOUNT_LABELS) as AccountKind[]).map((value) => {
                const Icon = accountKindIcon(value);
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setKind(value);
                      setError('');
                    }}
                    aria-pressed={kind === value}
                    className={cn(
                      'flex h-11 items-center gap-2 rounded-xl border px-3 text-[13px] font-medium transition-colors',
                      kind === value
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border text-foreground hover:bg-secondary',
                    )}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.8} />
                    {ACCOUNT_LABELS[value]}
                  </button>
                );
              })}
            </div>
          </div>

          {kind === 'credit' && (
            <div className="space-y-2.5 rounded-xl border border-border p-3">
              <p className="text-[13px] font-medium text-foreground">
                {t('accounts.billingCycleTitle')}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="acc-closing-day" className="text-[12px] text-muted-foreground">
                    {t('accounts.statementClosingDayLabel')}
                  </Label>
                  <Input
                    id="acc-closing-day"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={31}
                    value={closingDay}
                    onChange={(event) => {
                      setClosingDay(event.target.value);
                      setError('');
                    }}
                    placeholder="25"
                    className="num h-11 rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="acc-due-day" className="text-[12px] text-muted-foreground">
                    {t('accounts.statementDueDayLabel')}
                  </Label>
                  <Input
                    id="acc-due-day"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={31}
                    value={dueDay}
                    onChange={(event) => {
                      setDueDay(event.target.value);
                      setError('');
                    }}
                    placeholder="4"
                    className="num h-11 rounded-xl"
                  />
                </div>
              </div>
              <p className="text-[11.5px] leading-5 text-muted-foreground">
                {t('accounts.billingCycleHint')}
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="acc-credit-limit" className="text-[12px] text-muted-foreground">
                  {t('accounts.creditLimitLabel')}
                </Label>
                <AmountInput
                  id="acc-credit-limit"
                  value={creditLimit}
                  onChange={setCreditLimit}
                  placeholder={t('accounts.creditLimitPlaceholder')}
                  aria-label={t('accounts.creditLimitLabel')}
                />
                <p className="text-[11.5px] leading-5 text-muted-foreground">
                  {t('accounts.creditLimitHint')}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="acc-open" className="text-[13px] text-muted-foreground">
              {t('accounts.openingBalanceLabel')}
            </Label>
            <AmountInput
              id="acc-open"
              value={opening}
              onChange={setOpening}
              placeholder="0.00"
              aria-label={t('accounts.openingBalanceLabel')}
            />
            <p className="text-[11.5px] text-muted-foreground">
              {t('accounts.openingBalanceHint')}
            </p>
          </div>

          <div className="rounded-xl border border-border p-3">
            <label htmlFor="acc-include-total" className="flex cursor-pointer items-start gap-3">
              <Checkbox
                id="acc-include-total"
                checked={includeInTotal}
                onCheckedChange={(value) => setIncludeInTotal(value === true)}
                className="mt-0.5"
              />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-foreground">
                  {t('accounts.includeInTotalLabel')}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-5 text-muted-foreground">
                  {t('accounts.includeInTotalHint')}
                </span>
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            {PALETTE.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setColor(item)}
                aria-label={t('accounts.colorAria', { color: item })}
                aria-pressed={color === item}
                className={cn('h-8 w-8 rounded-full ring-offset-2 ring-offset-card', color === item && 'ring-2 ring-ring')}
                style={{ backgroundColor: item }}
              />
            ))}
          </div>

          <div className="flex gap-2 pt-1">
            <Button onClick={submit} className="h-11 flex-1 rounded-xl text-sm font-semibold">
              {t('accounts.addButton')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-11 rounded-xl px-4 text-muted-foreground"
            >
              {t('accounts.cancel')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { resolveAccountId, Landmark };
