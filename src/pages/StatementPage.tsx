import { AccountStatement } from '@/components/AccountStatement';
import { AdSlotBanner } from '@/components/AdSlotBanner';
import { useLedger } from '@/state/LedgerContext';
import { useI18n } from '@/i18n';

export default function StatementPage() {
  const { data } = useLedger();
  const { t, formatNumber } = useI18n();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">
          {t('reports.title')}
        </h1>
        <p className="mt-1 text-[13px] text-muted-foreground">{t('reports.subtitle')}</p>
      </div>

      <AdSlotBanner placement="reports_top" />

      <AccountStatement
        accountId="all"
        title={t('reports.filterTitle')}
        subtitle={t('reports.allAccounts')}
        showFilters
        shareFilename="mizan-statement"
      />

      <p className="text-[11.5px] leading-6 text-muted-foreground">
        {t('reports.footnote', {
          accounts: formatNumber(data.accounts.length),
          transfers: formatNumber(data.transfers.length),
        })}
      </p>
    </div>
  );
}
