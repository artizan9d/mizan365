import { ArrowDownRight, ArrowUpRight, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';
import { CURRENCIES, type CurrencyCode } from '@/lib/ledger';
import type { MonthSummary } from '@/lib/calc';

interface MonthCompareProps {
  summary: MonthSummary;
  previous: MonthSummary;
  currency: CurrencyCode;
}

function change(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return (current - previous) / previous;
}

export function MonthCompare({ summary, previous, currency }: MonthCompareProps) {
  const { t, formatCurrency } = useI18n();
  const expenseChange = change(summary.expense, previous.expense);
  const incomeChange = change(summary.income, previous.income);
  const diff = summary.balance - previous.balance;

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-foreground">{t('common.compareLastMonth')}</h2>
        <Sparkles className="h-4 w-4 text-muted-foreground" strokeWidth={1.8} />
      </div>

      <div className="mt-4 space-y-3">
        <CompareRow
          label={t('common.expense')}
          value={formatCurrency(summary.expense, currency)}
          change={expenseChange}
          invert
        />
        <CompareRow
          label={t('common.income')}
          value={formatCurrency(summary.income, currency)}
          change={incomeChange}
        />
        <div className="border-t border-border pt-3">
          <CompareRow
            label={t('common.balanceDiff')}
            value={formatCurrency(diff, currency)}
            change={null}
            tone={diff >= 0 ? 'good' : 'bad'}
          />
        </div>
      </div>
    </section>
  );
}

function CompareRow({
  label,
  value,
  change: ratio,
  invert = false,
  tone,
}: {
  label: string;
  value: string;
  change: number | null;
  invert?: boolean;
  tone?: 'good' | 'bad';
}) {
  const positive = ratio !== null ? (invert ? ratio <= 0 : ratio >= 0) : tone === 'good';
  const showBadge = ratio !== null || tone !== undefined;
  const Icon = positive ? ArrowDownRight : ArrowUpRight;
  const { formatNumber } = useI18n();

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <span className="num text-[14px] font-semibold text-foreground">{value}</span>
        {showBadge && (
          <span
            className={cn(
              'num flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold',
              positive
                ? 'bg-[hsl(var(--income))]/10 text-[hsl(var(--income))]'
                : 'bg-destructive/10 text-destructive',
            )}
          >
            <Icon className="h-3 w-3" strokeWidth={2.2} />
            {ratio !== null
              ? formatNumber(Math.abs(ratio), {
                  style: 'percent',
                  maximumFractionDigits: 0,
                })
              : '—'}
          </span>
        )}
      </div>
    </div>
  );
}

export function DailyAverage({
  average,
  noSpend,
  currency,
}: {
  average: number;
  noSpend: number;
  currency: CurrencyCode;
}) {
  const { t, formatNumber } = useI18n();
  return (
    <section className="grid grid-cols-2 gap-3">
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-[12px] text-muted-foreground">{t('common.dailyAvgExpense')}</p>
        <p className="num mt-1.5 text-[19px] font-semibold text-foreground">
          <bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>
            {formatNumber(average)}
            <span className="ms-1 text-[11px] font-normal text-muted-foreground">
              {CURRENCIES[currency].symbol}
            </span>
          </bdi>
        </p>
      </div>
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-[12px] text-muted-foreground">{t('common.noSpendDays')}</p>
        <p className="num mt-1.5 text-[19px] font-semibold text-foreground">
          {formatNumber(noSpend)}
          <span className="ms-1 text-[11px] font-normal text-muted-foreground">
            {t('common.dayUnit')}
          </span>
        </p>
      </div>
    </section>
  );
}