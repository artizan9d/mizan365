import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, FileDown, Image as ImageIcon, Landmark } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { AccountStatement } from '@/components/AccountStatement';
import { ShareImageDialog } from '@/components/ShareImageDialog';
import { StatementPdfDialog } from '@/components/StatementPdfDialog';
import { TransferDialog } from '@/components/TransferDialog';
import { accountKindIcon } from '@/components/AccountRow';
import { accountBalance, resolveAccountId } from '@/lib/calc';
import { buildStatement } from '@/lib/statement';
import { buildStatementPdf, type StatementPdfModel } from '@/lib/statementPdf';
import { moneyText } from '@/lib/shareImage';
import {
  ACCOUNT_LABELS,
  CURRENCIES,
  formatMoney,
  monthKeyOf,
  todayIso,
} from '@/lib/ledger';
import { useCompose } from '@/components/AppShell';

export default function AccountDetailPage() {
  const { accountId = '' } = useParams();
  const navigate = useNavigate();
  const compose = useCompose();
  const { data, addTransfer } = useLedger();
  const [shareOpen, setShareOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [pdfModel, setPdfModel] = useState<StatementPdfModel | null>(null);
  const currency = data.settings.currency;

  const account = data.accounts.find((item) => item.id === accountId);

  const balance = useMemo(
    () => (account ? accountBalance(account, data.transactions, data.transfers, data.accounts) : 0),
    [account, data.transactions, data.transfers, data.accounts],
  );

  const month = monthKeyOf(todayIso());
  const monthRows = useMemo(
    () =>
      account
        ? data.transactions.filter(
            (tx) =>
              resolveAccountId(tx.accountId, data.accounts) === account.id &&
              monthKeyOf(tx.date) === month,
          )
        : [],
    [account, data.transactions, data.accounts, month],
  );
  const monthIncome = monthRows
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amount, 0);
  const monthExpense = monthRows
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const totals = useMemo(
    () => (account ? buildStatement(data, { accountId: account.id, filter: 'all', from: '', to: '' }) : null),
    [account, data],
  );

  if (!account) {
    return (
      <div className="space-y-4">
        <p className="text-[13px] text-muted-foreground">هذا الحساب غير موجود أو تم حذفه.</p>
        <Link to="/accounts" className="text-[13px] font-medium text-primary hover:underline">
          العودة إلى الحسابات
        </Link>
      </div>
    );
  }

  const Icon = accountKindIcon(account.kind);
  const rows = [
    { label: 'الرصيد الافتتاحي', value: moneyText(account.openingBalance, currency) },
    { label: 'إجمالي الداخل', value: moneyText(totals?.summary.inflow ?? 0, currency, { sign: true }), tone: 'income' as const },
    { label: 'إجمالي الخارج', value: moneyText(-(totals?.summary.outflow ?? 0), currency, { sign: true }), tone: 'expense' as const },
    { label: 'الرصيد الحالي', value: moneyText(balance, currency) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/accounts')}
            aria-label="رجوع"
            className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4 rotate-180" strokeWidth={2} />
          </button>
          <div>
            <h1 className="text-[20px] font-semibold text-foreground md:text-[24px]">{account.name}</h1>
            <p className="mt-0.5 text-[12px] text-muted-foreground">{ACCOUNT_LABELS[account.kind]}</p>
          </div>
        </div>
        <Button
          onClick={() => setShareOpen(true)}
          variant="outline"
          className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium"
        >
          <ImageIcon className="h-4 w-4" strokeWidth={1.9} />
          مشاركة كصورة
        </Button>
      </div>

      <section className="rounded-2xl bg-primary p-5 text-primary-foreground">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/12">
            <Icon className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] text-primary-foreground/70">الرصيد الحالي</p>
            <p className="num mt-1 text-[28px] font-semibold leading-tight">
              {formatMoney(balance, currency)}
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <p className="text-[11px] text-primary-foreground/70">دخل هذا الشهر</p>
            <p className="num mt-0.5 text-[14px] font-semibold">{formatMoney(monthIncome, currency)}</p>
          </div>
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <p className="text-[11px] text-primary-foreground/70">مصروف هذا الشهر</p>
            <p className="num mt-0.5 text-[14px] font-semibold">{formatMoney(monthExpense, currency)}</p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => compose.openNew('expense', account.id)}
          className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold"
        >
          أضف حركة
        </Button>
        <Button
          variant="outline"
          onClick={() => setTransferOpen(true)}
          className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium"
        >
          <ArrowLeftRight className="h-4 w-4" strokeWidth={1.9} />
          تحويل بين الحسابات
        </Button>
        <Button
          variant="outline"
          onClick={() => navigate('/statement')}
          className={cn('h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium')}
        >
          <Landmark className="h-4 w-4" strokeWidth={1.9} />
          كشف حساب مفصّل
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            setPdfModel(
              buildStatementPdf(
                buildStatement(data, { accountId: account.id, filter: 'all', from: '', to: '' }),
                {
                  accountName: account.name,
                  rangeLabel: 'كل الفترات',
                  filterLabel: 'كل الحركات',
                  currency,
                  appName: data.settings.appName,
                },
              ),
            )
          }
          className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium"
        >
          <FileDown className="h-4 w-4" strokeWidth={1.9} />
          تصدير PDF
        </Button>
      </div>

      <AccountStatement
        accountId={account.id}
        title="حركات الحساب"
        subtitle={`كل حركات وتحويلات ${account.name}`}
        showFilters={false}
        shareFilename={`mizan-${account.name}`}
      />

      <ShareImageDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        filename={`mizan-account-${account.id}.png`}
        shareText={`حساب ${account.name} من ميزان`}
        options={{
          appName: data.settings.appName,
          title: account.name,
          subtitle: `${ACCOUNT_LABELS[account.kind]} · ${CURRENCIES[currency].label}`,
          headline: moneyText(balance, currency),
          headlineCaption: 'الرصيد الحالي',
          headlineTone: balance < 0 ? 'expense' : 'default',
          rows,
          meta: `${totals?.summary.count ?? 0} حركة و${data.transfers.filter(
            (transfer) =>
              transfer.fromAccountId === account.id || transfer.toAccountId === account.id,
          ).length} تحويل`,
          badges: [ACCOUNT_LABELS[account.kind], CURRENCIES[currency].label],
        }}
      />

      {pdfModel ? <StatementPdfDialog model={pdfModel} onClose={() => setPdfModel(null)} /> : null}

      <TransferDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        defaultFromAccountId={account.id}
        onSubmit={(input) => {
          addTransfer(input);
          toast.success('تم تسجيل التحويل');
          setTransferOpen(false);
        }}
      />
    </div>
  );
}