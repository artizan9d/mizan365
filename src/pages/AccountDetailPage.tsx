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
  getAccountDisplayName,
  monthKeyOf,
  todayIso,
} from '@/lib/ledger';
import { useI18n } from '@/i18n';
import { useCompose } from '@/components/AppShell';

export default function AccountDetailPage() {
  const { t, formatCurrency, formatNumber } = useI18n();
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
        <p className="text-[13px] text-muted-foreground">{t('accountDetail.notFound')}</p>
        <Link to="/accounts" className="text-[13px] font-medium text-primary hover:underline">
          {t('accountDetail.backToAccounts')}
        </Link>
      </div>
    );
  }

  const Icon = accountKindIcon(account.kind);
  const accountName = getAccountDisplayName(account);
  const rows = [
    { label: t('accountDetail.rowOpening'), value: moneyText(account.openingBalance, currency) },
    { label: t('accountDetail.rowInflow'), value: moneyText(totals?.summary.inflow ?? 0, currency, { sign: true }), tone: 'income' as const },
    { label: t('accountDetail.rowOutflow'), value: moneyText(-(totals?.summary.outflow ?? 0), currency, { sign: true }), tone: 'expense' as const },
    { label: t('accountDetail.currentBalance'), value: moneyText(balance, currency) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/accounts')}
            aria-label={t('accountDetail.backAria')}
            className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4 rotate-180" strokeWidth={2} />
          </button>
          <div>
            <h1 className="text-[20px] font-semibold text-foreground md:text-[24px]">{accountName}</h1>
            <p className="mt-0.5 text-[12px] text-muted-foreground">{ACCOUNT_LABELS[account.kind]}</p>
          </div>
        </div>
        <Button
          onClick={() => setShareOpen(true)}
          variant="outline"
          className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium"
        >
          <ImageIcon className="h-4 w-4" strokeWidth={1.9} />
          {t('common.shareAsImage')}
        </Button>
      </div>

      <section className="rounded-2xl bg-primary p-5 text-primary-foreground">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/12">
            <Icon className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] text-primary-foreground/70">
              {t('accountDetail.currentBalance')}
            </p>
            <p className="num mt-1 text-[28px] font-semibold leading-tight">
              {formatCurrency(balance, currency)}
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <p className="text-[11px] text-primary-foreground/70">
              {t('accountDetail.monthIncome')}
            </p>
            <p className="num mt-0.5 text-[14px] font-semibold">
              {formatCurrency(monthIncome, currency)}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <p className="text-[11px] text-primary-foreground/70">
              {t('accountDetail.monthExpense')}
            </p>
            <p className="num mt-0.5 text-[14px] font-semibold">
              {formatCurrency(monthExpense, currency)}
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => compose.openNew('expense', account.id)}
          className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold"
        >
          {t('accountDetail.addMovement')}
        </Button>
        <Button
          variant="outline"
          onClick={() => setTransferOpen(true)}
          className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium"
        >
          <ArrowLeftRight className="h-4 w-4" strokeWidth={1.9} />
          {t('accountDetail.transferBetweenAccounts')}
        </Button>
        <Button
          variant="outline"
          onClick={() => navigate('/statement')}
          className={cn('h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium')}
        >
          <Landmark className="h-4 w-4" strokeWidth={1.9} />
          {t('accountDetail.detailedStatement')}
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            setPdfModel(
              buildStatementPdf(
                buildStatement(data, { accountId: account.id, filter: 'all', from: '', to: '' }),
                {
                  accountName,
                  rangeLabel: t('reports.allPeriods'),
                  filterLabel: t('reports.filterAllFull'),
                  currency,
                  appName: data.settings.appName,
                },
              ),
            )
          }
          className="h-10 gap-1.5 rounded-xl px-3 text-[12.5px] font-medium"
        >
          <FileDown className="h-4 w-4" strokeWidth={1.9} />
          {t('reports.exportPdf')}
        </Button>
      </div>

      <AccountStatement
        accountId={account.id}
        title={t('accountDetail.movementsTitle')}
        subtitle={t('accountDetail.movementsSubtitle', { account: accountName })}
        showFilters={false}
        shareFilename={`mizan-${accountName}`}
      />

      <ShareImageDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        filename={`mizan-account-${account.id}.png`}
        shareText={t('accountDetail.shareText', { account: accountName })}
        options={{
          appName: data.settings.appName,
          title: accountName,
          subtitle: `${ACCOUNT_LABELS[account.kind]} · ${CURRENCIES[currency].label}`,
          headline: moneyText(balance, currency),
          headlineCaption: t('accountDetail.currentBalance'),
          headlineTone: balance < 0 ? 'expense' : 'default',
          rows,
          meta: t('accountDetail.meta', {
            movements: formatNumber(totals?.summary.count ?? 0),
            transfers: formatNumber(
              data.transfers.filter(
                (transfer) =>
                  transfer.fromAccountId === account.id || transfer.toAccountId === account.id,
              ).length,
            ),
          }),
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
          toast.success(t('accountDetail.transferSaved'));
          setTransferOpen(false);
        }}
      />
    </div>
  );
}