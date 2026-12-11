import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  FileDown,
  Filter,
  Image as ImageIcon,
  Receipt,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { ShareImageDialog } from '@/components/ShareImageDialog';
import { StatementPdfDialog } from '@/components/StatementPdfDialog';
import {
  buildStatement,
  defaultStatementRange,
  groupStatementByDate,
  type StatementFilter,
} from '@/lib/statement';
import { buildStatementPdf, type StatementPdfModel } from '@/lib/statementPdf';
import { moneyText } from '@/lib/shareImage';
import { useI18n } from '@/i18n';
import {
  CURRENCIES,
  getAccountDisplayName,
  monthKeyOf,
  todayIso,
  type CurrencyCode,
} from '@/lib/ledger';

interface Props {
  /** 'all' shows every account in one statement. */
  accountId: string;
  title: string;
  subtitle?: string;
  /** Hide filters when the component is embedded in an account detail view. */
  showFilters?: boolean;
  shareFilename?: string;
}

const FILTERS: StatementFilter[] = ['all', 'income', 'expense', 'transfer'];

export function AccountStatement({
  accountId,
  title,
  subtitle,
  showFilters = true,
  shareFilename = 'mizan-statement',
}: Props) {
  const { data } = useLedger();
  const { t, formatNumber, formatCurrency, formatDate } = useI18n();
  const currency = data.settings.currency;
  // Latest movement date across the ledger, so default ranges cover future-dated entries.
  const latestMovementDate = useMemo(() => {
    const dates = [
      ...data.transactions.map((item) => item.date),
      ...data.transfers.map((item) => item.date),
    ];
    return dates.length ? dates.reduce((max, value) => (value > max ? value : max)) : null;
  }, [data.transactions, data.transfers]);
  const range = useMemo(() => defaultStatementRange(latestMovementDate), [latestMovementDate]);
  const [filter, setFilter] = useState<StatementFilter>('all');
  const [from, setFrom] = useState(range.from);
  // null = follow the smart default (end of month / latest movement); '' = user cleared it.
  const [toOverride, setToOverride] = useState<string | null>(null);
  const to = toOverride ?? range.to;
  const setTo = (value: string) => setToOverride(value);
  const [scopedAccount, setScopedAccount] = useState(accountId);
  const [shareOpen, setShareOpen] = useState(false);
  const [pdfModel, setPdfModel] = useState<StatementPdfModel | null>(null);

  const activeAccount = showFilters ? scopedAccount : accountId;

  const result = useMemo(
    () => buildStatement(data, { accountId: activeAccount, filter, from, to }),
    [data, activeAccount, filter, from, to],
  );

  const groups = useMemo(() => groupStatementByDate(result.entries), [result.entries]);
  const accountName =
    activeAccount === 'all'
      ? t('reports.allAccounts')
      : getAccountDisplayName(
          data.accounts.find((account) => account.id === activeAccount),
          'reports.accountFallback',
        );

  // Localized short date (day + month) for range labels and day headings.
  const shortDay = (iso: string) =>
    formatDate(new Date(`${iso}T12:00:00`), { day: 'numeric', month: 'long' });

  const dayHeading = (iso: string) => {
    if (iso === todayIso()) return t('reports.today');
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayIso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    if (iso === yesterdayIso) return t('reports.yesterday');
    return formatDate(new Date(`${iso}T12:00:00`), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  };

  const monthName = (key: string) => {
    const [year, monthIndex] = key.split('-').map(Number);
    return formatDate(new Date(year, monthIndex - 1, 1), { month: 'long', year: 'numeric' });
  };

  const rangeLabel =
    from || to
      ? t('reports.range', {
          from: from ? shortDay(from) : t('reports.rangeStart'),
          to: to ? shortDay(to) : t('reports.rangeToday'),
        })
      : t('reports.allPeriods');

  const filterShortLabel = (value: StatementFilter) => {
    switch (value) {
      case 'income':
        return t('reports.filterIncome');
      case 'expense':
        return t('reports.filterExpense');
      case 'transfer':
        return t('reports.filterTransfer');
      default:
        return t('reports.filterAll');
    }
  };

  const filterFullLabel = (value: StatementFilter) => {
    switch (value) {
      case 'income':
        return t('reports.filterIncomeFull');
      case 'expense':
        return t('reports.filterExpenseFull');
      case 'transfer':
        return t('reports.filterTransferFull');
      default:
        return t('reports.filterAllFull');
    }
  };

  const shareRows = [
    {
      label: t('reports.openingBalance'),
      value: moneyText(result.openingBalance, currency),
      tone: 'muted' as const,
    },
    {
      label: t('reports.totalInflow'),
      value: moneyText(result.summary.inflow, currency, { sign: true }),
      tone: 'income' as const,
    },
    {
      label: t('reports.totalOutflow'),
      value: moneyText(-result.summary.outflow, currency, { sign: true }),
      tone: 'expense' as const,
    },
    {
      label: t('reports.currentBalance'),
      value: moneyText(result.closingBalance, currency),
      tone: result.closingBalance < 0 ? ('expense' as const) : ('default' as const),
    },
  ];

  return (
    <div className="space-y-4">
      {showFilters ? (
        <section className="rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-foreground">
              <Filter className="h-4 w-4 text-primary" strokeWidth={1.9} />
              {title}
            </h2>
            <span className="text-[11.5px] text-muted-foreground">{rangeLabel}</span>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="st-account" className="block text-[12px] text-muted-foreground">
                {t('reports.accountLabel')}
              </label>
              <select
                id="st-account"
                value={scopedAccount}
                onChange={(event) => setScopedAccount(event.target.value)}
                className="h-10 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
              >
                <option value="all">{t('reports.allAccounts')}</option>
                {data.accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {getAccountDisplayName(account)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="st-from" className="block text-[12px] text-muted-foreground">
                {t('reports.fromDate')}
              </label>
              <Input
                id="st-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="num h-10 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="st-to" className="block text-[12px] text-muted-foreground">
                {t('reports.toDate')}
              </label>
              <Input
                id="st-to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="num h-10 rounded-xl"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {FILTERS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
                className={cn(
                  'h-9 rounded-full border px-3 text-[12.5px] font-medium transition-colors',
                  filter === value
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-foreground hover:bg-secondary',
                )}
              >
                {filterShortLabel(value)}
              </button>
            ))}
            {(from || to || filter !== 'all' || scopedAccount !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setFrom('');
                  setTo('');
                  setScopedAccount('all');
                }}
                className="ms-auto flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" strokeWidth={2.2} />
                {t('reports.reset')}
              </button>
            )}
          </div>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 px-4 py-3.5">
          <div>
            <h3 className="text-[14.5px] font-semibold text-foreground">{subtitle ?? accountName}</h3>
            <p className="mt-0.5 num text-[11.5px] text-muted-foreground">
              {t('reports.openingWithRange', {
                amount: formatCurrency(result.openingBalance, currency),
                range: rangeLabel,
              })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() =>
                setPdfModel(
                  buildStatementPdf(result, {
                    accountName,
                    rangeLabel,
                    filterLabel: filterFullLabel(filter),
                    currency,
                    appName: data.settings.appName,
                  }),
                )
              }
              variant="outline"
              className="h-9 gap-1.5 rounded-lg px-3 text-[12.5px] font-medium"
            >
              <FileDown className="h-3.5 w-3.5" strokeWidth={1.9} />
              {t('reports.exportPdf')}
            </Button>
            <Button
              onClick={() => setShareOpen(true)}
              variant="outline"
              className="h-9 gap-1.5 rounded-lg px-3 text-[12.5px] font-medium"
            >
              <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.9} />
              {t('reports.shareImage')}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-b border-border/70 px-4 py-3 sm:grid-cols-4">
          <Metric
            label={t('reports.totalInflow')}
            value={formatCurrency(result.summary.inflow, currency)}
            tone="income"
          />
          <Metric
            label={t('reports.totalOutflow')}
            value={formatCurrency(result.summary.outflow, currency)}
            tone="expense"
          />
          <Metric
            label={t('reports.netMovement')}
            value={formatCurrency(result.summary.net, currency)}
            tone={result.summary.net >= 0 ? 'income' : 'expense'}
          />
          <Metric
            label={t('reports.closingBalance')}
            value={formatCurrency(result.closingBalance, currency)}
            tone={result.closingBalance < 0 ? 'expense' : 'default'}
          />
        </div>

        {groups.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-secondary text-muted-foreground">
              <Receipt className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <p className="text-[13px] text-muted-foreground">{t('reports.empty')}</p>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {groups.map((group) => (
              <div key={group.date} className="px-4 py-2">
                <div className="flex items-center justify-between py-1">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {dayHeading(group.date)}
                  </p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {monthName(monthKeyOf(group.date))}
                  </p>
                </div>
                <ul className="space-y-1 pb-1">
                  {group.items.map((entry) => (
                    <li key={entry.id} className="flex items-center gap-2.5 py-1.5">
                      <span
                        className={cn(
                          'grid h-8 w-8 shrink-0 place-items-center rounded-lg',
                          entry.kind === 'income'
                            ? 'bg-[hsl(var(--income))]/10 text-[hsl(var(--income))]'
                            : entry.kind === 'expense'
                              ? 'bg-secondary text-foreground'
                              : 'bg-primary/10 text-primary',
                        )}
                      >
                        {entry.kind === 'income' ? (
                          <ArrowDownLeft className="h-4 w-4" strokeWidth={2} />
                        ) : entry.kind === 'expense' ? (
                          <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
                        ) : (
                          <ArrowLeftRight className="h-4 w-4" strokeWidth={2} />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] text-foreground">{entry.label}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {entry.detail}
                          {activeAccount === 'all' && entry.kind !== 'transfer'
                            ? ` · ${entry.accountName}`
                            : ''}
                        </p>
                      </div>
                      <span
                        dir="ltr"
                        style={{ unicodeBidi: 'isolate' }}
                        className={cn(
                          'num shrink-0 text-[13px] font-semibold',
                          entry.amount > 0 ? 'text-[hsl(var(--income))]' : 'text-foreground',
                        )}
                      >
                        {entry.amount === 0
                          ? '—'
                          : `${entry.amount > 0 ? '+' : '−'}${formatCurrency(
                              Math.abs(entry.amount),
                              currency,
                            )}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <ShareImageDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        filename={`${shareFilename}.png`}
        shareText={t('reports.shareText', {
          account: accountName,
          app: data.settings.appName,
        })}
        options={{
          appName: data.settings.appName,
          title: t('reports.statementTitle'),
          subtitle: t('reports.statementSubtitle', { account: accountName, range: rangeLabel }),
          headline: moneyText(result.closingBalance, currency),
          headlineCaption: t('reports.closingBalance'),
          headlineTone: result.closingBalance < 0 ? 'expense' : 'default',
          rows: shareRows,
          meta: t('reports.shareMeta', {
            count: formatNumber(result.summary.count),
            currency: CURRENCIES[currency as CurrencyCode].label,
          }),
          badges: [accountName, CURRENCIES[currency as CurrencyCode].label],
        }}
      />

      {pdfModel ? <StatementPdfDialog model={pdfModel} onClose={() => setPdfModel(null)} /> : null}
    </div>
  );
}

function Metric({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'income' | 'expense';
}) {
  return (
    <div className="rounded-xl bg-secondary/60 px-2.5 py-2">
      <p className="text-[10.5px] text-muted-foreground">{label}</p>
      <p
        className={cn(
          'num mt-0.5 text-[13px] font-semibold',
          tone === 'income'
            ? 'text-[hsl(var(--income))]'
            : tone === 'expense'
              ? 'text-[hsl(var(--expense))]'
              : 'text-foreground',
        )}
      >
        {value}
      </p>
    </div>
  );
}