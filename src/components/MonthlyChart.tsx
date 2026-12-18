import { useState } from 'react';
import { ChartColumn, ChartLine } from 'lucide-react';
import {
  Bar,
  ComposedChart,
  Line,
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
  const [lines, setLines] = useState(false);
  const data = series.map((point) => ({
    name: formatDate(new Date(point.key + "-01T12:00:00"), { month: 'short' }),
    income: point.income,
    expense: point.expense,

  }));

  const hasData = data.some((row) => row.income > 0 || row.expense > 0);
  const symbol = CURRENCIES[currency].symbol;

  return (
    <section className="flex min-w-0 flex-col rounded-3xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-foreground">{t('common.last6Months')}</h2>
        <div className="flex gap-1 rounded-xl bg-muted p-1">
          {[false,true].map(line => (
            <button key={String(line)} type="button" onClick={() => setLines(line)}
              aria-label={t(line ? 'common.lines' : 'common.bars')} aria-pressed={lines === line}
              className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:text-primary aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm">
              {line ? <ChartLine size={16}/> : <ChartColumn size={16}/>}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
          <Legend color="hsl(var(--income))" label={t('common.income')} />
          <Legend color="hsl(var(--expense))" label={t('common.expense')} />
      </div>

      {!hasData ? (
        <p className="py-12 text-center text-[13px] text-muted-foreground">
          {t('common.chartEmpty')}
        </p>
      ) : (
        <div className="mt-4 h-[190px] min-h-[190px] w-full grow" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} barGap={4} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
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
                  formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 })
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
              {lines ? ['income','expense'].map(key => (
                <Line key={key} dataKey={key} type="linear" stroke={'hsl(var(--' + key + '))'}
                  strokeWidth={3} dot={{ r: 3.5, fill:'hsl(var(--card))', strokeWidth:2 }}
                  activeDot={{r:5}} isAnimationActive={false} />
              )) : <>
              <Bar isAnimationActive={false} dataKey="income"  fill="hsl(var(--income))" radius={[5, 5, 0, 0]} maxBarSize={22} />
              <Bar isAnimationActive={false} dataKey="expense" fill="hsl(var(--expense))" radius={[5, 5, 0, 0]} maxBarSize={22} />
              </>}
            </ComposedChart>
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