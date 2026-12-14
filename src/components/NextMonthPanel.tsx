import { ArrowLeft, CalendarClock, CreditCard, HandCoins, Receipt, Repeat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getCategoryDisplayName, type Category, type CurrencyCode } from '@/lib/ledger';
import { categoryIcon } from '@/lib/icons';
import { useI18n } from '@/i18n';
import type { ForecastMonth } from '@/lib/calc';

interface Props {
  title: string;
  subtitle: string;
  monthName: string;
  forecast: ForecastMonth | undefined;
  currency: CurrencyCode;
  categoryById: Map<string, Category>;
  actionLabel: string;
  onAction: () => void;
  emphasis?: boolean;
}

export function NextMonthPanel({
  title,
  subtitle,
  monthName,
  forecast,
  currency,
  categoryById,
  actionLabel,
  onAction,
  emphasis = false,
}: Props) {
  const { t, formatCurrency, formatDate } = useI18n();
  const items = forecast?.items ?? [];
  const expense = forecast?.expense ?? 0;
  const income = forecast?.income ?? 0;

  const labelFor = (item: (typeof items)[number]) => {
    if (item.source === 'credit') return t('ledger.accountKind.credit');
    if (item.source === 'commitment') return t('nav.commitments');
    const category = item.categoryId ? categoryById.get(item.categoryId) : undefined;
    return category
      ? getCategoryDisplayName(category)
      : item.source === 'scheduled'
        ? t('transactions.transactionFallback')
        : t('common.recurringExpense');
  };

  return (
    <section
      className={cn(
        'w-full min-w-0 max-w-full rounded-2xl border border-border bg-card p-4 md:p-5',
        emphasis && 'border-primary/25 shadow-[0_14px_34px_-24px_rgba(20,35,31,0.55)]',
      )}
    >
      <div className="flex w-full min-w-0 max-w-full flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex min-w-0 items-center gap-1.5 text-[15px] font-semibold text-foreground">
            <CalendarClock className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.9} />
            <span className="truncate">{title}</span>
          </h2>
          <p className="mt-1 text-[11.5px] leading-5 text-muted-foreground">{subtitle}</p>
        </div>
        <div className="min-w-0 max-w-full shrink-0 text-end">
          <p className="whitespace-nowrap text-[11px] text-muted-foreground">
            {t('common.expectedExpenseMonth', { month: monthName })}
          </p>
          <p className="num whitespace-nowrap text-[18px] font-semibold text-foreground">
            {formatCurrency(expense, currency)}
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="mt-3 flex w-full min-w-0 max-w-full items-start gap-2 rounded-xl bg-secondary/70 px-3 py-2.5 text-[12px] leading-6 text-muted-foreground">
          <Repeat className="mt-1 h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={1.9} />
          {t('common.noRecurringHits', { month: monthName })}
        </p>
      ) : (
        <ul className="mt-3 w-full min-w-0 max-w-full space-y-2">
          {items.slice(0, 4).map((item) => {
            const category = item.categoryId ? categoryById.get(item.categoryId) : undefined;
            const Icon =
              item.source === 'credit'
                ? CreditCard
                : item.source === 'commitment'
                  ? HandCoins
                  : item.source === 'scheduled'
                    ? Receipt
                    : categoryIcon(category?.icon ?? 'dots');
            const color = category?.color ?? '#6B7A75';
            return (
              <li key={item.id} className="flex w-full min-w-0 max-w-full items-center gap-2.5">
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
                  style={{ backgroundColor: `${color}14`, color }}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] text-foreground">
                    {item.title || labelFor(item)}
                  </span>
                  <span className="block truncate text-[10.5px] text-muted-foreground">
                    {labelFor(item)}
                  </span>
                </span>
                <span className="num shrink-0 whitespace-nowrap text-[11px] text-muted-foreground">
                  {formatDate(new Date(`${item.date}T12:00:00`), {
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
                <span
                  dir="ltr"
                  style={{ unicodeBidi: 'isolate' }}
                  className={cn(
                    'num shrink-0 whitespace-nowrap text-[12.5px] font-semibold',
                    item.type === 'income' ? 'text-[hsl(var(--income))]' : 'text-foreground',
                  )}
                >
                  {item.type === 'income' ? '+' : '−'}
                  {formatCurrency(item.amount, currency)}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-3 flex w-full min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
        <p className="num min-w-0 break-words text-[11.5px] text-muted-foreground">
          {t('common.dueCount', { count: items.length })}
          {income > 0 ? ` · ${t('common.expectedIncome', { amount: formatCurrency(income, currency) })}` : ''}
        </p>
        <Button
          onClick={onAction}
          variant={emphasis ? 'default' : 'outline'}
          className="h-9 gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold"
        >
          {actionLabel}
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.1} />
        </Button>
      </div>
    </section>
  );
}