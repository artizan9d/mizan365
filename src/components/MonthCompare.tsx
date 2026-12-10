import { ArrowDownRight, ArrowUpRight, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CURRENCIES, formatMoney, formatNumber, type CurrencyCode } from '@/lib/ledger';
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
  const expenseChange = change(summary.expense, previous.expense);
  const incomeChange = change(summary.income, previous.income);
  const diff = summary.balance - previous.balance;

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-foreground">مقارنة بالشهر الماضي</h2>
        <Sparkles className="h-4 w-4 text-muted-foreground" strokeWidth={1.8} />
      </div>

      <div className="mt-4 space-y-3">
        <CompareRow
          label="المصروف"
          value={formatMoney(summary.expense, currency)}
          change={expenseChange}
          invert
        />
        <CompareRow
          label="الدخل"
          value={formatMoney(summary.income, currency)}
          change={incomeChange}
        />
        <div className="border-t border-border pt-3">
          <CompareRow
            label="الفرق في الرصيد"
            value={formatMoney(diff, currency, { sign: true })}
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
            {ratio !== null ? `${formatNumber(Math.abs(ratio * 100))}٪` : '—'}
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
  return (
    <section className="grid grid-cols-2 gap-3">
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-[12px] text-muted-foreground">متوسط المصروف اليومي</p>
        <p className="num mt-1.5 text-[19px] font-semibold text-foreground">
          {formatNumber(average)}
          <span className="ms-1 text-[11px] font-normal text-muted-foreground">
            {CURRENCIES[currency].symbol}
          </span>
        </p>
      </div>
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-[12px] text-muted-foreground">أيام بدون صرف</p>
        <p className="num mt-1.5 text-[19px] font-semibold text-foreground">
          {noSpend}
          <span className="ms-1 text-[11px] font-normal text-muted-foreground">يوم</span>
        </p>
      </div>
    </section>
  );
}