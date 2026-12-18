import type { ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, Image as ImageIcon } from 'lucide-react';
import { CURRENCIES, type CurrencyCode } from '@/lib/ledger';
import { useI18n } from '@/i18n';
import type { MonthSummary } from '@/lib/calc';

interface BalancePanelProps {
  summary: MonthSummary;
  monthName: string;
  currency: CurrencyCode;
  ownerName: string;
  onShare?: () => void;
}

export function BalancePanel({
  summary,
  monthName,
  currency,
  ownerName,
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

  return (
    <section className="finance-hero flex min-w-0 flex-col justify-center rounded-3xl p-5 md:p-6">
      {onShare && (
        <button
          type="button"
          onClick={onShare}
          className="absolute end-4 top-4 z-10 flex max-w-[45%] items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11.5px] font-medium text-white backdrop-blur-md transition-colors hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          <ImageIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
          <span className="truncate">{t('common.shareAsImage')}</span>
        </button>
      )}

      <div className="relative w-full min-w-0 max-w-full">
        <div className="flex w-full min-w-0 max-w-full flex-col items-start gap-2">
          <div className="w-full min-w-0 max-w-full">
            <p className="min-h-7 max-w-[55%] break-words text-[12.5px] font-medium text-white/75">
              {ownerName ? t('common.ownerPrefix', { name: ownerName }) : ''}
              {t('common.balanceOfMonth', { month: monthName })}
            </p>
            <p className="num mt-0.5 max-w-full break-words text-[34px] font-semibold leading-tight sm:text-[34px] md:text-[42px]">
              <bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                {isPositive ? '' : '−'}
                {formatNumber(balanceMagnitude)}
                <span className="ms-2 text-[16px] font-medium text-white/70 md:text-lg">
                  {symbol}
                </span>
              </bdi>
            </p>
          </div>
          <span className="max-w-full rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11.5px] font-medium backdrop-blur-md">
            {summary.income > 0
              ? t('common.savingShare', { percent: percent(summary.savingRate) })
              : t('common.noIncomeYet')}
          </span>
        </div>

        {total > 0 && <div className="mt-4 w-full min-w-0">
          <div className="flex h-2 w-full min-w-0 overflow-hidden rounded-full bg-white/10 ring-1 ring-inset ring-white/15">
            <div
              className="h-full rounded-full bg-[#52e4c1] transition-[width] duration-300"
              style={{ width: `${incomeShare * 100}%` }}
              aria-hidden
            />
            <div className="h-full flex-1 bg-[#ff9678]" aria-hidden />
          </div>
          <div className="mt-2 flex min-w-0 items-center justify-between gap-2 text-[11.5px] text-white/75">
            <span className="truncate">{t('common.incomeShare', { percent: percent(incomeShare) })}</span>
            <span className="truncate">{t('common.expenseShare', { percent: percent(1 - incomeShare) })}</span>
          </div>
        </div>}

        <div className="mt-4 grid w-full min-w-0 grid-cols-2 gap-3">
          <Metric
            icon={<ArrowDownLeft className="h-4 w-4 text-teal-200" strokeWidth={2} />}
            label={t('common.income')}
            value={formatNumber(summary.income)}
            symbol={symbol}
          />
          <Metric
            icon={<ArrowUpRight className="h-4 w-4 text-orange-200" strokeWidth={2} />}
            label={t('common.expense')}
            value={formatNumber(summary.expense)}
            symbol={symbol}
          />
        </div>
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
      className={
        'min-w-0 max-w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md ' +
        (className ?? '')
      }
    >
      <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-white/70">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <p className="num mt-1 break-words min-w-0 max-w-full text-[17px] font-semibold">
        <bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>
          {value}
          <span className="ms-1 text-[12px] font-normal text-white/65">{symbol}</span>
        </bdi>
      </p>
    </div>
  );
}
