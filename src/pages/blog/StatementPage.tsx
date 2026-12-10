import { AccountStatement } from '@/components/AccountStatement';
import { AdSlotBanner } from '@/components/AdSlotBanner';
import { useLedger } from '@/state/LedgerContext';

export default function StatementPage() {
  const { data } = useLedger();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">كشف حساب</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          اختر الحساب والنوع والفترة، ثم شارك الكشف كصورة أنيقة.
        </p>
      </div>

      <AdSlotBanner placement="reports_top" />

      <AccountStatement
        accountId="all"
        title="فلترة الكشف"
        subtitle="كل الحسابات"
        showFilters
        shareFilename="mizan-statement"
      />

      <p className="text-[11.5px] leading-6 text-muted-foreground">
        لديك {data.accounts.length} حسابات و{data.transfers.length} تحويلًا مسجّلًا. التحويلات بين
        حساباتك تظهر كحركة صادرة وواردة ولا تُحسب مصروفًا.
      </p>
    </div>
  );
}