import { useMemo, useState } from 'react';
import { CalendarClock, CreditCard, TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getCategoryDisplayName, type Category, type CurrencyCode } from '@/lib/ledger';
import { useI18n } from '@/i18n';
import type { ForecastMonth } from '@/lib/calc';
import { categoryIcon } from '@/lib/icons';

interface Props {
  months: ForecastMonth[];
  currency: CurrencyCode;
  categoryById: Map<string, Category>;
}

const TONE = {
  expense: 'text-foreground',
  income: 'text-[hsl(var(--income))]',
} as const;

export function RecurringForecast({ months, currency, categoryById }: Props) {
  const { t, formatCurrency, formatDate } = useI18n();
  const [selected, setSelected] = useState(months[0]?.key ?? '');
  const active = useMemo(
    () => months.find((month) => month.key === selected) ?? months[0],
    [months, selected],
  );

  const totals = useMemo(
    () =>
      months.reduce(
        (sum, month) => ({
          expense: sum.expense + month.expense,
          income: sum.income + month.income,
        }),
        { expense: 0, income: 0 },
      ),
    [months],
  );

  if (months.length === 0) return null;

  return (
    <section className="w-full min-w-0 max-w-full rounded-2xl border border-border bg-card">
      <div className="flex w-full min-w-0 max-w-full flex-wrap items-start justify-between gap-2 border-b border-border/70 px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-foreground">{t('common.upcomingMonths')}</h2>
          <p className="mt-0.5 text-[11.5px] leading-5 text-muted-foreground">
            {t('common.forecastDesc')}
          </p>
        </div>
        <p className="num max-w-full shrink-0 whitespace-nowrap text-[11.5px] text-muted-foreground">
          {t('common.sixMonthExpense', {
            amount: formatCurrency(totals.expense, currency),
          })}
        </p>
      </div>

      <div className="flex w-full min-w-0 max-w-full gap-1.5 overflow-x-auto px-4 py-3 no-scrollbar">
        {months.map((month) => {
          const isActive = month.key === active?.key;
          return (
            <button
              key={month.key}
              type="button"
              onClick={() => setSelected(month.key)}
              aria-pressed={isActive}
              className={cn(
                'flex min-w-[86px] shrink-0 flex-col items-center gap-1 rounded-xl border px-3 py-2 transition-colors',
                isActive
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border text-foreground hover:bg-secondary',
              )}
            >
              <span className="text-[11.5px] font-medium">{month.label}</span>
              <span className="num text-[12.5px] font-semibold">
                {formatCurrency(month.expense, currency)}
              </span>
            </button>
          );
        })}
      </div>

      {active && (
        <div className="w-full min-w-0 max-w-full border-t border-border/70 px-4 py-3.5">
          <div className="grid w-full min-w-0 grid-cols-3 gap-2">
            <Tally
              icon={<TrendingDown className="h-3.5 w-3.5" strokeWidth={1.9} />}
              label={t('common.expectedExpense')}
              value={formatCurrency(active.expense, currency)}
            />
            <Tally
              icon={<TrendingUp className="h-3.5 w-3.5" strokeWidth={1.9} />}
              label={t('common.expectedIncome')}
              value={formatCurrency(active.income, currency)}
            />
            <Tally
              icon={<CalendarClock className="h-3.5 w-3.5" strokeWidth={1.9} />}
              label={t('common.net')}
              value={formatCurrency(active.net, currency)}
            />
          </div>

          {active.items.length === 0 ? (
            <p className="mt-3 w-full min-w-0 max-w-full rounded-xl bg-secondary px-3 py-3 text-[12px] leading-6 text-muted-foreground">
              {t('common.noDuesThisMonth')}
            </p>
          ) : (
            <ul className="mt-3 w-full min-w-0 max-w-full space-y-2">
              {active.items.map((item) => {
                const category = item.categoryId ? categoryById.get(item.categoryId) : undefined;
                const Icon =
                  item.source === 'credit' ? CreditCard : categoryIcon(category?.icon ?? 'dots');
                return (
                  <li key={item.id} className="flex w-full min-w-0 max-w-full items-center gap-2.5">
                    <span
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
                      style={{
                        backgroundColor: `${category?.color ?? '#6B7A75'}14`,
                        color: category?.color ?? '#6B7A75',
                      }}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">
                      {item.title || getCategoryDisplayName(category, 'common.recurringExpense')}
                    </span>
                    <span className="num shrink-0 whitespace-nowrap text-[11px] text-muted-foreground">
                      {formatDate(new Date(`${item.date}T12:00:00`), { day: 'numeric', month: 'short' })}
                    </span>
                    <span
                      dir="ltr"
                      style={{ unicodeBidi: 'isolate' }}
                      className={cn('num shrink-0 whitespace-nowrap text-[12.5px] font-semibold', TONE[item.type])}
                    >
                      {item.type === 'income' ? '+' : '−'}
                      {formatCurrency(item.amount, currency)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function Tally({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0 max-w-full rounded-xl bg-secondary/70 px-2.5 py-2">
      <p className="flex min-w-0 items-center gap-1 text-[10.5px] text-muted-foreground">
        <span className="shrink-0 text-primary">{icon}</span>
        <span className="truncate">{label}</span>
      </p>
      <p className="num mt-0.5 min-w-0 max-w-full break-words text-[13px] font-semibold text-foreground">
        {value}
      </p>
    </div>
  );
}