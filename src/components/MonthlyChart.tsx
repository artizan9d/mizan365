import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CURRENCIES, type CurrencyCode } from '@/lib/ledger';
import { isolateLtr, useI18n } from '@/i18n';
import type { MonthPoint } from '@/lib/calc';

interface Props {
  series: MonthPoint[];
  currency: CurrencyCode;
}

export function MonthlyChart({ series, currency }: Props) {
  const { t, dir, formatNumber, formatDate } = useI18n();
  const data = series.map((point) => ({
    name: formatDate(new Date(2024, Number(point.label) - 1, 1), { month: 'short' }),
    income: point.income,
    expense: point.expense,
    saved: Math.max(point.balance, 0),
  }));

  const hasData = data.some((row) => row.income > 0 || row.expense > 0);
  const symbol = CURRENCIES[currency].symbol;

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-foreground">{t('common.last6Months')}</h2>
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          <Legend color="hsl(var(--income))" label={t('common.income')} />
          <Legend color="#C2563C" label={t('common.expense')} />
        </div>
      </div>

      {!hasData ? (
        <p className="py-12 text-center text-[13px] text-muted-foreground">
          {t('common.chartEmpty')}
        </p>
      ) : (
        <div className="mt-4 h-[210px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={4} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value: number) =>
                  value >= 1000 ? `${Math.round(value / 1000)}k` : String(value)
                }
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  border: '1px solid hsl(var(--border))',
                  background: 'hsl(var(--card))',
                  fontSize: 12,
                  direction: dir,
                  fontFamily: 'IBM Plex Sans Arabic, sans-serif',
                }}
                formatter={(value: number, name: string) => [
                  isolateLtr(`${formatNumber(value)} ${symbol}`),
                  name === 'income' ? t('common.income') : t('common.expense'),
                ]}
                cursor={{ fill: 'hsl(var(--secondary))', opacity: 0.6 }}
              />
              <Bar dataKey="income" fill="hsl(var(--income))" radius={[5, 5, 0, 0]} maxBarSize={22} />
              <Bar dataKey="expense" fill="#C2563C" radius={[5, 5, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {label}
    </span>
  );
}