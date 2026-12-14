import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  CreditCard,
  PiggyBank,
  Smartphone,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';
import {
  ACCOUNT_LABELS,
  CURRENCIES,
  getAccountDisplayName,
  type Account,
  type AccountKind,
  type CurrencyCode,
} from '@/lib/ledger';
import type { AccountBalanceRow } from '@/lib/calc';

const KIND_ICON: Record<AccountKind, LucideIcon> = {
  bank: Building2,
  cash: Banknote,
  wallet: Smartphone,
  savings: PiggyBank,
  credit: CreditCard,
};

export function AccountRow({
  row,
  currency,
  onClick,
}: {
  row: AccountBalanceRow;
  currency: CurrencyCode;
  onClick?: () => void;
}) {
  const { t, formatCurrency } = useI18n();
  const Icon = KIND_ICON[row.account.kind];
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl px-1 py-3 text-start transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <span
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
        style={{ backgroundColor: `${row.account.color}14`, color: row.account.color }}
        aria-hidden
      >
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-medium text-foreground">
          {getAccountDisplayName(row.account)}
        </span>
        <span className="mt-0.5 block text-[11.5px] text-muted-foreground">
          {ACCOUNT_LABELS[row.account.kind]}
        </span>
      </span>
      <span className="shrink-0 text-end">
        <span
          className={cn(
            'num block text-[14.5px] font-semibold',
            row.balance < 0 ? 'text-destructive' : 'text-foreground',
          )}
        >
          <span dir="ltr" className="inline-block">
            {formatCurrency(row.balance, currency)}
          </span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
          {row.opening > 0 && (
            <BreakdownItem label={t('common.opening')} value={row.opening} currency={currency} />
          )}
          <BreakdownItem label={t('common.income')} value={row.income} currency={currency} sign="plus" />
          <BreakdownItem label={t('common.expense')} value={row.expense} currency={currency} sign="minus" />
          {row.netTransfers !== 0 && (
            <BreakdownItem
              label={t('common.transfers')}
              value={row.netTransfers}
              currency={currency}
              sign="auto"
            />
          )}
        </span>
      </span>
    </button>
  );
}

/** A labelled money figure with its value isolated in LTR so the currency
 *  symbol and sign keep the correct order inside the RTL interface. */
function BreakdownItem({
  label,
  value,
  currency,
  sign = 'none',
}: {
  label: string;
  value: number;
  currency: CurrencyCode;
  sign?: 'none' | 'auto' | 'plus' | 'minus';
}) {
  const { formatCurrency } = useI18n();
  const text =
    sign === 'plus'
      ? `+${formatCurrency(value, currency)}`
      : sign === 'minus'
        ? `−${formatCurrency(value, currency)}`
        : formatCurrency(value, currency);
  return (
    <span className="whitespace-nowrap">
      {label}{' '}
      <span dir="ltr" className="num inline-block">
        {text}
      </span>
    </span>
  );
}

export function TotalBalanceCard({
  total,
  currency,
  accountsCount,
  excludedCount = 0,
  monthIncome,
  monthExpense,
}: {
  total: number;
  currency: CurrencyCode;
  accountsCount: number;
  excludedCount?: number;
  monthIncome: number;
  monthExpense: number;
}) {
  const { t, formatCurrency, formatNumber } = useI18n();
  return (
    <section className="rounded-3xl bg-primary p-5 text-primary-foreground md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[13px] text-primary-foreground/70">
            {t('common.totalInAllAccounts')}
          </p>
          <p className="num mt-1 text-[34px] font-semibold leading-tight md:text-[38px]">
            <bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>
              {total < 0 ? '−' : ''}
              {formatCurrency(Math.abs(total), currency)}
            </bdi>
          </p>
        </div>
        <div className="text-end">
          <span className="inline-block rounded-full bg-white/10 px-3 py-1.5 text-[12px]">
            {t('common.accountsCount', { count: formatNumber(accountsCount) })}
          </span>
          {excludedCount > 0 && (
            <p className="mt-1.5 text-[11px] text-primary-foreground/70">
              {t('common.excludedFromTotal', { count: formatNumber(excludedCount) })}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white/10 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-[12px] text-primary-foreground/70">
            <ArrowDownLeft className="h-4 w-4" strokeWidth={2} />
            {t('common.monthIncome')}
          </p>
          <p className="num mt-1 text-[16px] font-semibold">
            {formatCurrency(monthIncome, currency)}
          </p>
        </div>
        <div className="rounded-xl bg-white/10 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-[12px] text-primary-foreground/70">
            <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
            {t('common.monthExpense')}
          </p>
          <p className="num mt-1 text-[16px] font-semibold">
            {formatCurrency(monthExpense, currency)}
          </p>
        </div>
      </div>
    </section>
  );
}

export function accountKindIcon(kind: AccountKind): LucideIcon {
  return KIND_ICON[kind] ?? Wallet;
}

export function AccountPill({
  account,
  currency,
  balance,
}: {
  account: Account;
  currency: CurrencyCode;
  balance: number;
}) {
  const { formatCurrency } = useI18n();
  const Icon = KIND_ICON[account.kind];
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
      <Icon className="h-4 w-4" strokeWidth={1.8} style={{ color: account.color }} />
      <span className="flex-1 truncate text-[12.5px] text-foreground">{getAccountDisplayName(account)}</span>
      <span
        dir="ltr"
        style={{ unicodeBidi: 'isolate' }}
        className="num text-[12px] font-semibold text-muted-foreground"
      >
        {formatCurrency(balance, currency)}
      </span>
      <span className="sr-only">{CURRENCIES[currency].label}</span>
    </div>
  );
}