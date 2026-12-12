import type { ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, Image as ImageIcon, PiggyBank, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CURRENCIES, type CurrencyCode } from '@/lib/ledger';
import { useI18n } from '@/i18n';
import type { Insight, MonthSummary } from '@/lib/calc';

interface BalancePanelProps {
  summary: MonthSummary;
  monthName: string;
  currency: CurrencyCode;
  ownerName: string;
  insight: Insight;
  onShare?: () => void;
}

export function BalancePanel({
  summary,
  monthName,
  currency,
  ownerName,
  insight,
  onShare,
}: BalancePanelProps) {
  const { t, formatNumber } = useI18n();
  const symbol = CURRENCIES[currency].symbol;
  const total = summary.income + summary.expense;
  const incomeShare = total > 0 ? summary.income / total : 0.5;
  const isPositive = summary.balance >= 0;
  // formatNumber already prints the sign for negative values; strip it so the
  // panel shows "-262" once instead of a doubled "--262".
  const balanceMagnitude = Math.abs(summary.balance);
  const percent = (ratio: number) =>
    formatNumber(ratio, { style: 'percent', maximumFractionDigits: 0 });

  const insightStyles = {
    good: 'bg-emerald-400/15 text-emerald-50',
    warn: 'bg-[hsl(var(--warn))]/25 text-white',
    neutral: 'bg-white/10 text-primary-foreground/90',
  } as const;

  return (
    <section className="relative w-full min-w-0 max-w-full overflow-hidden rounded-3xl border border-emerald-300/25 bg-[linear-gradient(135deg,#07261d_0%,#0f3d2f_52%,#051c15_100%)] p-5 text-primary-foreground shadow-[0_20px_50px_-12px_rgba(4,28,21,0.65)] backdrop-blur-xl md:p-7">
      {/* Polished crystal: diagonal reflection plus a soft radial glow on top. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_80%_at_12%_-10%,rgba(255,255,255,0.22),transparent_58%),linear-gradient(115deg,rgba(255,255,255,0.14)_0%,rgba(255,255,255,0.03)_30%,transparent_48%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-emerald-400/15 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/55 to-transparent"
      />

      <div className="relative w-full min-w-0 max-w-full">
        <div className="flex w-full min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-primary-foreground/75">
              {ownerName ? t('common.ownerPrefix', { name: ownerName }) : ''}
              {t('common.balanceOfMonth', { month: monthName })}
            </p>
            <p className="num mt-1 max-w-full text-[34px] font-semibold leading-tight sm:text-[38px] md:text-[44px]">
              <bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                {isPositive ? '' : '−'}
                {formatNumber(balanceMagnitude)}
                <span className="ms-2 text-[18px] font-medium text-primary-foreground/70 md:text-xl">
                  {symbol}
                </span>
              </bdi>
            </p>
          </div>
          <div className="flex min-w-0 max-w-full flex-col items-end gap-2">
            <div className="max-w-full rounded-full border border-white/15 bg-black/25 px-3 py-1.5 text-[12px] font-medium backdrop-blur-md">
              {summary.income > 0
                ? t('common.savingShare', { percent: percent(summary.savingRate) })
                : t('common.noIncomeYet')}
            </div>
            {onShare && (
              <button
                type="button"
                onClick={onShare}
                className="flex max-w-full items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1.5 text-[11.5px] font-medium text-primary-foreground backdrop-blur-md transition-colors hover:bg-black/40 focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <ImageIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                <span className="truncate">{t('common.shareAsImage')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 w-full min-w-0">
          <div className="flex h-2 w-full min-w-0 overflow-hidden rounded-full bg-white/10 ring-1 ring-inset ring-white/15">
            <div
              className="h-full rounded-full bg-[hsl(var(--income))] transition-[width] duration-300"
              style={{ width: `${incomeShare * 100}%` }}
              aria-hidden
            />
            <div className="h-full flex-1 bg-[#E0745A]" aria-hidden />
          </div>
          <div className="mt-2 flex min-w-0 items-center justify-between gap-2 text-[12px] text-primary-foreground/75">
            <span className="truncate">{t('common.incomeShare', { percent: percent(incomeShare) })}</span>
            <span className="truncate">{t('common.expenseShare', { percent: percent(1 - incomeShare) })}</span>
          </div>
        </div>

        <div className="mt-6 grid w-full min-w-0 grid-cols-2 gap-3 md:grid-cols-3">
          <Metric
            icon={<ArrowDownLeft className="h-4 w-4" strokeWidth={2} />}
            label={t('common.income')}
            value={formatNumber(summary.income)}
            symbol={symbol}
          />
          <Metric
            icon={<ArrowUpRight className="h-4 w-4" strokeWidth={2} />}
            label={t('common.expense')}
            value={formatNumber(summary.expense)}
            symbol={symbol}
          />
          <Metric
            icon={<PiggyBank className="h-4 w-4" strokeWidth={1.8} />}
            label={t('common.savingsLeft')}
            value={formatNumber(Math.max(summary.balance, 0))}
            symbol={symbol}
            className="col-span-2 md:col-span-1"
          />
        </div>

        <p
          className={cn(
            'mt-5 flex w-full min-w-0 max-w-full items-start gap-2 rounded-xl border border-white/12 px-3 py-2.5 text-[13px] leading-6 backdrop-blur-md break-words',
            insightStyles[insight.tone],
          )}
        >
          <Wallet className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
          {t(insight.key, insight.params)}
        </p>
      </div>
    </section>
  );
}

function Metric({
  icon,
  label,
  value,
  symbol,
  className,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  symbol: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'min-w-0 max-w-full rounded-xl border border-white/12 bg-black/25 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-primary-foreground/70">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <p className="num mt-1 min-w-0 max-w-full text-[17px] font-semibold">
        <bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>
          {value}
          <span className="ms-1 text-[12px] font-normal text-primary-foreground/65">{symbol}</span>
        </bdi>
      </p>
    </div>
  );
}