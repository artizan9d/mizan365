import { ArrowUpRight, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { categoryIcon } from '@/lib/icons';
import { useI18n } from '@/i18n';
import { getCategoryDisplayName, percentileTone, type CurrencyCode } from '@/lib/ledger';
import type { CategoryTotal } from '@/lib/calc';

interface Props {
  items: CategoryTotal[];
  currency: CurrencyCode;
  limit?: number;
  title?: string;
  actionLabel?: string;
}

export function CategoryBreakdown({
  items,
  currency,
  limit = 5,
  title,
  actionLabel,
}: Props) {
  const { t, formatCurrency, formatNumber } = useI18n();
  const heading = title ?? t('common.whereMoneyGoes');
  const action = actionLabel ?? t('common.allCategories');
  const percent = (ratio: number) =>
    formatNumber(ratio, { style: 'percent', maximumFractionDigits: 0 });
  const visible = items.filter((item) => item.total > 0).slice(0, limit);
  const total = items.reduce((sum, item) => sum + item.total, 0);

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-[15px] font-semibold text-foreground">{heading}</h2>
        <Link
          to="/budgets"
          className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {action}
          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
        </Link>
      </div>

      {visible.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-2 py-6 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-secondary text-muted-foreground">
            <Target className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <p className="text-[13px] text-muted-foreground">{t('common.noExpensesThisMonth')}</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-4">
          {visible.map((item) => {
            const Icon = categoryIcon(item.category.icon);
            const ratio = item.category.budget ? item.total / item.category.budget : null;
            const tone = ratio === null ? 'safe' : percentileTone(ratio);
            const barColor =
              tone === 'over'
                ? 'hsl(var(--expense))'
                : tone === 'warn'
                  ? 'hsl(var(--warn))'
                  : item.category.color;

            return (
              <li key={item.category.id}>
                <div className="flex w-full items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
                      style={{ backgroundColor: `${item.category.color}14`, color: item.category.color }}
                      aria-hidden
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
                      {getCategoryDisplayName(item.category)}
                    </span>
                  </div>
                  <span
                    dir="ltr"
                    className="num shrink-0 whitespace-nowrap text-left text-[13px] font-semibold text-foreground"
                  >
                    {formatCurrency(item.total, currency)}
                  </span>
                  <span className="num w-9 shrink-0 text-end text-[11px] text-muted-foreground">
                    {percent(item.share)}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{
                      width: `${Math.min(item.share * 100, 100)}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>
                {ratio !== null && (
                  <p
                    className={cn(
                      'num mt-1.5 text-[11px]',
                      tone === 'over'
                        ? 'text-destructive'
                        : tone === 'warn'
                          ? 'text-[hsl(var(--warn))]'
                          : 'text-muted-foreground',
                    )}
                  >
                    {tone === 'over' ? (
                      <Sentence
                        template={t('common.budgetOverAmount')}
                        values={{
                          amount: formatCurrency(item.total - (item.category.budget ?? 0), currency),
                        }}
                      />
                    ) : (
                      <Sentence
                        template={t('common.budgetShare')}
                        values={{
                          percent: percent(ratio),
                          amount: formatCurrency(item.category.budget ?? 0, currency),
                        }}
                      />
                    )}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {visible.length > 0 && (
        <p className="num mt-4 border-t border-border pt-3 text-[12px] text-muted-foreground">
          <Sentence
            template={t('common.totalExpense')}
            values={{ amount: formatCurrency(total, currency) }}
          />
        </p>
      )}
    </section>
  );
}

/**
 * Renders a localized sentence while forcing every numeric placeholder (amounts,
 * percentages) to render as an isolated LTR run. This keeps "R$" glued after its
 * number instead of flipping or splitting inside an RTL sentence.
 */
function Sentence({
  template,
  values,
}: {
  template: string;
  values: Record<string, string>;
}) {
  return (
    <>
      {template.split(/(\{\w+\})/g).map((part, index) => {
        const match = /^\{(\w+)\}$/.exec(part);
        if (match && values[match[1]] !== undefined) {
          return (
            <span key={index} dir="ltr" className="num whitespace-nowrap">
              {values[match[1]]}
            </span>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}