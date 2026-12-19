import { useMemo, useState } from 'react';
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Layers, CreditCard, Plus, Receipt, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { AmountInput } from '@/components/AmountInput';
import { categoryIcon } from '@/lib/icons';
import { useI18n } from '@/i18n';
import { resolveAmount } from '@/lib/mathEval';
import {
  billDueDate,
  billPaidIn, billRemaining,
  creditCardOutstanding,
  creditCardPaidIn,
  getCreditCardCycleInfo,
  isBillDueIn,
  isBillPaidIn,
} from '@/lib/calc';
import {
  BILL_FREQUENCY_LABELS,
  CURRENCIES,
  getAccountDisplayName,
  getCategoryDisplayName,
  monthKeyOf,
  monthLabel, shiftMonth,
  todayIso,
  type Bill,
  type BillFrequency,
} from '@/lib/ledger';

/** A unified row for either a fixed bill or a credit-card statement. */
interface BillRow {
  key: string;
  kind: 'bill' | 'card';
  id: string;
  title: string;
  amount: number;
  dueDate: string | null;
  categoryId: string | null;
  cardId?: string;
  defaultAccountId?: string;
  paidDate?: string | null;
  /** For credit-card rows: whether the statement falls due this month or the next. */
  badge?: 'this' | 'next';
  /** For credit-card rows: statement closing day of the billing cycle. */
  closingDay?: number;
  /** For credit-card rows: payment due day of the billing cycle. */
  dueDay?: number;
}

export default function BillsPage() {
  const { t, formatCurrency, formatNumber, formatDate } = useI18n();
  const { data, addTransfer, deleteBill, payBill } = useLedger();
  const currency = data.settings.currency;
  const [params, setParams] = useSearchParams();
  const current = monthKeyOf(todayIso());
  const selected = params.get('month') ?? '';
  const monthKey = /^\d{4}-(0[1-9]|1[012])$/.test(selected) ? selected : current;
  const [library, setLibrary] = useState(false);
  const {dir} = useI18n();
  const go = (month: string, paid = false) => {
    const next = new URLSearchParams(params);
    next.set('month', month);
    setParams(next, {replace:true});
    setTab(paid ? 'paid' : 'due');
    setLibrary(false);
  };
  const today = todayIso();

  const [tab, setTab] = useState<'due' | 'paid'>('due');
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Bill | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Bill | null>(null);
  const [payTarget, setPayTarget] = useState<BillRow | null>(null);

  const categoryById = useMemo(
    () => new Map(data.categories.map((category) => [category.id, category])),
    [data.categories],
  );

  const { dueRows, paidRows } = useMemo(() => {
    const due: BillRow[] = [];
    const paid: BillRow[] = [];

    data.bills.forEach((bill) => {
      if (!isBillDueIn(bill, monthKey)) return;
      const category = categoryById.get(bill.categoryId);
      const title = bill.name || getCategoryDisplayName(category, 'bills.title');
      if (billPaidIn(bill, monthKey) > 0) {
        const lastPayment = [...bill.payments]
          .filter((payment) => payment.periodKey === monthKey)
          .sort((a, b) => b.paidDate.localeCompare(a.paidDate))[0];
        paid.push({
          key: `bill_${bill.id}`,
          kind: 'bill',
          id: bill.id,
          title,
          amount: billPaidIn(bill, monthKey),
          dueDate: billDueDate(bill, monthKey),
          categoryId: bill.categoryId,
          defaultAccountId: bill.defaultAccountId,
          paidDate: lastPayment?.paidDate ?? null,
        });
      }
      if (!isBillPaidIn(bill, monthKey)) {
        due.push({
          key: `bill_${bill.id}`,
          kind: 'bill',
          id: bill.id,
          title,
          amount: billRemaining(bill, monthKey),
          dueDate: billDueDate(bill, monthKey),
          categoryId: bill.categoryId,
          defaultAccountId: bill.defaultAccountId,
        });
      }
    });

    data.accounts
      .filter((account) => account.kind === 'credit')
      .forEach((card) => {
        const outstanding = creditCardOutstanding(
          card,
          data.transactions,
          data.transfers,
          data.accounts,
        );
        const title = getAccountDisplayName(card);
        const cycle = getCreditCardCycleInfo(card, today);
        if (monthKey === current && outstanding > 0) {
          due.push({
            key: `card_${card.id}`,
            kind: 'card',
            id: card.id,
            title,
            amount: outstanding,
            dueDate: cycle?.nextDueDate ?? null,
            categoryId: null,
            cardId: card.id,
            badge: cycle ? (cycle.dueMonthKey === monthKey ? 'this' : 'next') : undefined,
            closingDay: cycle?.closingDay,
            dueDay: cycle?.dueDay,
          });
        }
        if (creditCardPaidIn(card, data.transfers, monthKey)) {
          const cleared = data.transfers
            .filter(
              (transfer) =>
                transfer.toAccountId === card.id &&
                transfer.fromAccountId !== card.id &&
                monthKeyOf(transfer.date) === monthKey,
            )
            .sort((a, b) => b.date.localeCompare(a.date));
          paid.push({
            key: `card_${card.id}`,
            kind: 'card',
            id: card.id,
            title,
            amount: cleared.reduce((sum, transfer) => sum + transfer.amount, 0),
            dueDate: cycle?.nextDueDate ?? null,
            categoryId: null,
            cardId: card.id,
            paidDate: cleared[0]?.date ?? null,
          });
        }
      });

    due.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
    paid.sort((a, b) => (b.paidDate ?? '').localeCompare(a.paidDate ?? ''));
    return { dueRows: due, paidRows: paid };
  }, [data, monthKey, categoryById, today, current]);

  const totalDue = dueRows.reduce((sum, row) => sum + row.amount, 0);
  const totalPaid = paidRows.reduce((sum, row) => sum + row.amount, 0);
  const percent = totalPaid ? Math.round(100 * totalPaid / (totalPaid + totalDue)) : 0;
  const rows = tab === 'due' ? dueRows : paidRows;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">
            {t('bills.title')}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-medium text-primary">
            <button onClick={()=>setLibrary(true)} className="flex items-center gap-2">
              <Layers size={15}/>{dir==='rtl'?'كل الفواتير':'All bills'} · {data.bills.length + data.accounts.filter(account => account.kind === 'credit').length}
            </button>
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{dir==='rtl'?'مستحقة':'Due'} · {formatNumber(dueRows.length)}</span>
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{dir==='rtl'?'مدفوعة':'Paid'} · {formatNumber(paidRows.length)}</span>
          </div>
        </div>
        <Button
          onClick={() => setAddOpen(true)}
          className="h-10 gap-1.5 rounded-xl px-3 text-[13px] font-semibold"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          {t('bills.addButton')}
        </Button>
      </div>

      <Dialog open={library} onOpenChange={setLibrary}>
        <DialogContent className="max-h-[80vh] overflow-y-auto rounded-2xl">
          <DialogHeader><DialogTitle>{dir==='rtl'?'كل الفواتير':'All bills'}</DialogTitle>
          <DialogDescription>{t('bills.addHint')}</DialogDescription></DialogHeader>
          {[...data.bills].reverse().map(b => (
            <div className="flex items-center justify-between gap-3 border-b pb-3" key={b.id}>
              <button className="min-w-0 text-start" onClick={()=>{
                if(!b.active){setLibrary(false);setEditing(b);return;}
                const key=isBillDueIn(b,current)?current:b.dueDate?.slice(0,7) || current;
                go(key,isBillPaidIn(b,key));
              }}>
                <div className="truncate font-semibold">{b.name}</div>
                <span className="text-xs text-muted-foreground">{!b.active && (dir==='rtl'?'متوقفة · ':'Paused · ')}{BILL_FREQUENCY_LABELS[b.frequency]} · {b.dueDate || b.dueDay}</span>
              </button>
              <Button variant="secondary" onClick={()=>{setLibrary(false);setEditing(b)}}>{t('common.edit')}</Button>
            </div>
          ))}
        </DialogContent>
      </Dialog>
      <section className="finance-hero rounded-3xl p-5 sm:p-7">
        <div className="flex items-center justify-between border-b border-white/15 pb-4">
          <button className="rounded-full bg-white/10 p-2 hover:bg-white/20" aria-label={t('dashboard.prevMonthAria')} onClick={()=>go(shiftMonth(monthKey,-1))}><ChevronLeft className="rtl:rotate-180" size={18}/></button>
          <button onClick={()=>go(current)} className="font-semibold">{monthLabel(monthKey)}</button>
          <button className="rounded-full bg-white/10 p-2 hover:bg-white/20" aria-label={t('dashboard.nextMonthAria')} onClick={()=>go(shiftMonth(monthKey,1))}><ChevronRight className="rtl:rotate-180" size={18}/></button>
        </div>
        <div className="flex items-center justify-between gap-3 pt-5">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="text-sm text-teal-100">{t('bills.totalDue')}</p>
            <p className="num mt-1 text-2xl font-bold sm:text-4xl">{formatCurrency(totalDue,currency)}</p>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-white/80">
              <span>{t('bills.totalPaid')} · <strong className="num text-teal-200">{formatCurrency(totalPaid,currency)}</strong></span>
              <span className="rounded-full bg-white/10 px-2 py-1">{dir==='rtl'?'الفواتير المدفوعة':'Paid invoices'} · {formatNumber(paidRows.length)}</span>
            </p>
            <p className="mt-2 text-xs text-white/80">{dir==='rtl'?'عدد الفواتير المستحقة':'Due invoices'} · {formatNumber(dueRows.length)}</p>
          </div>
          <div className="relative grid size-24 shrink-0 place-items-center sm:size-28">
            <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="7">
              <circle cx="50" cy="50" r="44" stroke="#ffffff20"/>
              <circle cx="50" cy="50" r="44" pathLength="100" stroke="#5ef0cc" strokeLinecap="round" strokeDasharray={percent+' 100'} className="transition-all duration-500"/>
            </svg>
            <div className="text-center"><strong dir="ltr" className="block text-xl">{percent}%</strong><span className="text-xs text-teal-100">{dir==='rtl'?'السداد':'Paid'}</span></div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
        {(['due', 'paid'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            aria-pressed={tab === value}
            className={cn(
              'h-10 rounded-lg text-[13px] font-semibold transition-colors',
              tab === value
                ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(20,35,31,0.08)]'
                : 'text-muted-foreground',
            )}
          >
            {value === 'due'
              ? t('bills.tabDue', { count: formatNumber(dueRows.length) })
              : t('bills.tabPaid', { count: formatNumber(paidRows.length) })}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card px-5 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary">
            <Receipt className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <p className="text-[14px] font-medium text-foreground">
            {tab === 'due' ? t('bills.emptyDueTitle') : t('bills.emptyPaidTitle')}
          </p>
          <p className="max-w-sm text-[13px] leading-6 text-muted-foreground">
            {tab === 'due' ? t('bills.emptyDueBody') : t('bills.emptyPaidBody')}
          </p>
        </section>
      ) : (
        <section className="rounded-2xl border border-border bg-card">
          <ul className="divide-y divide-border">
            {rows.map((row) => {
              const category = row.categoryId ? categoryById.get(row.categoryId) : undefined;
              const Icon = row.kind === 'card' ? CreditCard : categoryIcon(category?.icon ?? 'dots');
              const color = category?.color ?? '#6B7A75';
              const overdue = Boolean(
                tab === 'due' && row.dueDate && row.dueDate < today,
              );
              return (
                <li key={row.key} className="flex flex-wrap items-center gap-3 p-4">
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                    style={{ backgroundColor: `${color}14`, color }}
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>

                  <div className="min-w-[110px] flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[14px] font-medium text-foreground">{row.title}</p>
                      {tab === 'due' && row.kind === 'bill' && row.dueDate && monthKeyOf(row.dueDate) === current && (
                        <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10.5px] font-semibold text-primary">
                          {dir === 'rtl' ? 'مستحقة هذا الشهر' : 'Due this month'}
                        </span>
                      )}
                      {row.kind === 'card' && row.badge && (
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
                            row.badge === 'this'
                              ? 'bg-primary/10 text-primary'
                              : 'bg-secondary text-muted-foreground',
                          )}
                        >
                          {row.badge === 'this'
                            ? t('bills.cardDueThisMonth')
                            : t('bills.cardDueNextMonth')}
                        </span>
                      )}
                    </div>
                    <p className="num mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
                      {tab === 'paid'
                        ? row.paidDate
                          ? t('bills.paidOn', {
                              date: formatDate(new Date(`${row.paidDate}T12:00:00`), {
                                day: 'numeric',
                                month: 'short',
                              }),
                            })
                          : null
                        : row.kind === 'card'
                          ? [
                              row.closingDay
                                ? t('bills.statementClosing', { day: formatNumber(row.closingDay) })
                                : null,
                              row.dueDay
                                ? t('bills.statementDue', { day: formatNumber(row.dueDay) })
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : row.dueDate
                            ? t('bills.dueOn', {
                                date: formatDate(new Date(`${row.dueDate}T12:00:00`), {
                                  day: 'numeric',
                                  month: 'short',
                                }),
                              })
                            : t('bills.noDueDate')}
                      {overdue && (
                        <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10.5px] font-semibold text-destructive">
                          {t('bills.overdue')}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                    <span className="num me-auto text-[14px] font-semibold text-foreground">
                      {tab === 'due' && paidRows.some(paid => paid.key === row.key) &&
                        <span className="me-1 text-xs font-normal text-muted-foreground">{t('transactions.remaining')}</span>}
                      {formatCurrency(row.amount, currency)}
                    </span>
                    {row.kind === 'bill' && (
                      <button
                        type="button"
                        onClick={() => {
                          const bill = data.bills.find((item) => item.id === row.id);
                          if (bill) setEditing(bill);
                        }}
                        className="rounded-lg px-2 py-1 text-[11.5px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {t('common.edit')}
                      </button>
                    )}
                    {row.kind === 'bill' && (
                      <button
                        type="button"
                        onClick={() => {
                          const bill = data.bills.find((item) => item.id === row.id);
                          if (bill) setPendingDelete(bill);
                        }}
                        aria-label={t('common.delete')}
                        className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </button>
                    )}
                    {tab === 'due' && (
                      <Button
                        onClick={() => setPayTarget(row)}
                        className="h-9 rounded-lg px-3 text-[12.5px] font-semibold"
                      >
                        {row.kind === 'card' ? t('bills.payCard') : t('bills.pay')}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <BillDialog
        key={editing?.id ?? String(addOpen)}
        open={addOpen || Boolean(editing)}
        bill={editing}
        onSaved={payload=>{
          const key=payload.dueDate?.slice(0,7) || monthKey;
          go(key, !!editing && isBillPaidIn({...editing,...payload},key));
          setLibrary(!payload.active);
        }}
        onOpenChange={(open) => {
          if (!open) {
            setAddOpen(false);
            setEditing(null);
          }
        }}
      />

      <PayBillDialog
        target={payTarget}
        onOpenChange={(open) => !open && setPayTarget(null)}
        onSubmit={(payload) => {
          if (!payTarget) return;
          if (payTarget.kind === 'card' && payTarget.cardId) {
            addTransfer({
              fromAccountId: payload.accountId,
              toAccountId: payTarget.cardId,
              amount: payload.amount,
              date: payload.paidDate,
              note: t('bills.cardNote', { name: payTarget.title }),
            });
          } else {
            payBill(payTarget.id, {
              amount: payload.amount,
              accountId: payload.accountId,
              paidDate: payload.paidDate,
              periodKey: monthKey,
            });
          }

          setPayTarget(null);
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t('bills.deleteTitle')}
        description={t('bills.deleteDesc')}
        onConfirm={() => {
          if (pendingDelete) deleteBill(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}

type BillForm = Omit<Bill, 'id' | 'payments'>;

function BillDialog({
  onSaved,
  open,
  bill,
  onOpenChange,
}: {
  open: boolean;
  bill: Bill | null;
  onSaved: (payload:BillForm)=>void;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  const { data, addBill, updateBill } = useLedger();
  const expenseCategories = data.categories.filter((category) => category.type === 'expense');
  const fundingAccounts = data.accounts.filter((account) => account.kind !== 'credit');
  const accountOptions = fundingAccounts.length > 0 ? fundingAccounts : data.accounts;

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState(1);
  const [categoryId, setCategoryId] = useState('');
  const [defaultAccountId, setDefaultAccountId] = useState('');
  const [frequency, setFrequency] = useState<BillFrequency>('monthly');
  const [dueDate, setDueDate] = useState(todayIso());
  const [active, setActive] = useState(true);
  const [error, setError] = useState('');
  const [seeded, setSeeded] = useState(false);

  const reset = () => {
    setName('');
    setAmount('');
    setDueDay(1);
    setCategoryId(expenseCategories[0]?.id ?? '');
    setDefaultAccountId('');
    setFrequency('monthly');
    setDueDate(todayIso());
    setActive(true);
    setError('');
    setSeeded(false);
  };

  const seed = () => {
    if (bill) {
      setName(bill.name);
      setAmount(String(bill.amount));
      setDueDay(bill.dueDay);
      setCategoryId(bill.categoryId);
      setDefaultAccountId(bill.defaultAccountId ?? '');
      setFrequency(bill.frequency);
      setDueDate(bill.dueDate ?? todayIso());
      setActive(bill.active);
    } else {
      setName('');
      setAmount('');
      setDueDay(1);
      setCategoryId(expenseCategories[0]?.id ?? '');
      setDefaultAccountId('');
      setFrequency('monthly');
      setDueDate(todayIso());
      setActive(true);
    }
    setError('');
    setSeeded(true);
  };

  if (open && !seeded) seed();

  const submit = () => {
    const parsed = resolveAmount(amount);
    if (!name.trim()) {
      setError(t('bills.errorName'));
      return;
    }
    if (parsed <= 0) {
      setError(t('bills.errorAmount'));
      return;
    }
    if (!categoryId) {
      setError(t('bills.errorCategory'));
      return;
    }
    const payload: BillForm = {
      name: name.trim(),
      amount: parsed,
      dueDay: Math.min(Math.max(dueDay, 1), 31),
      categoryId,
      defaultAccountId: defaultAccountId || undefined,
      frequency,
      dueDate: frequency === 'monthly' ? null : dueDate,
      active,
    };
    if (bill) {
      updateBill(bill.id, payload);

    } else {
      addBill(payload);

    }
    onSaved(payload);
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[92vh] w-[calc(100vw-24px)] max-w-lg overflow-y-auto rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle className="text-lg font-semibold">
            {bill ? t('bills.editTitle') : t('bills.newTitle')}
          </DialogTitle>
          <DialogDescription className="text-[13px]">{t('bills.dialogDesc')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="bill-name" className="text-[13px] text-muted-foreground">
                {t('bills.nameLabel')}
              </Label>
              <Input
                id="bill-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setError('');
                }}
                placeholder={t('bills.namePlaceholder')}
                className="h-11 rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bill-amount" className="text-[13px] text-muted-foreground">
                {t('bills.amountLabel')}
              </Label>
              <AmountInput
                id="bill-amount"
                value={amount}
                onChange={(next) => {
                  setAmount(next);
                  setError('');
                }}
                placeholder="0.00"
                suffix={CURRENCIES[data.settings.currency].symbol}
                invalid={Boolean(error) && resolveAmount(amount) <= 0}
                aria-label={t('common.amount')}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="bill-frequency" className="text-[13px] text-muted-foreground">
                {t('bills.frequencyLabel')}
              </Label>
              <select
                id="bill-frequency"
                value={frequency}
                onChange={(event) => setFrequency(event.target.value as BillFrequency)}
                className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
              >
                {(['monthly', 'yearly', 'once'] as BillFrequency[]).map((value) => (
                  <option key={value} value={value}>
                    {BILL_FREQUENCY_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            {frequency === 'monthly' ? (
              <div className="space-y-2">
                <Label htmlFor="bill-day" className="text-[13px] text-muted-foreground">
                  {t('bills.dueDayLabel')}
                </Label>
                <Input
                  id="bill-day"
                  inputMode="numeric"
                  value={String(dueDay)}
                  onChange={(event) => {
                    const next = Number.parseInt(event.target.value.replace(/\D/g, ''), 10);
                    setDueDay(Number.isNaN(next) ? 1 : Math.min(Math.max(next, 1), 31));
                  }}
                  className="num h-11 rounded-xl"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="bill-due" className="text-[13px] text-muted-foreground">
                  {t('bills.dueDateLabel')}
                </Label>
                <Input
                  id="bill-due"
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value || todayIso())}
                  className="num h-11 rounded-xl"
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <span className="block text-[13px] text-muted-foreground">{t('bills.categoryLabel')}</span>
            <div className="flex flex-wrap gap-2">
              {expenseCategories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => {
                    setCategoryId(category.id);
                    setError('');
                  }}
                  aria-pressed={categoryId === category.id}
                  className={cn(
                    'h-9 rounded-full border px-3 text-[12.5px] font-medium transition-colors',
                    categoryId === category.id
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-foreground hover:bg-secondary',
                  )}
                >
                  {getCategoryDisplayName(category)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="bill-account" className="text-[13px] text-muted-foreground">
              {t('bills.accountLabel')}
            </Label>
            <select
              id="bill-account"
              value={defaultAccountId}
              onChange={(event) => setDefaultAccountId(event.target.value)}
              className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
            >
              <option value="">{t('common.optional')}</option>
              {accountOptions.map((account) => (
                <option key={account.id} value={account.id}>
                  {getAccountDisplayName(account)}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-2 rounded-xl bg-secondary px-3 py-3 text-[13px] text-foreground">
            <input
              type="checkbox"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
            />
            {t('bills.activeLabel')}
          </label>

          {error && <p className="text-[13px] text-destructive">{error}</p>}

          <div className="flex gap-2 pt-1">
            <Button onClick={submit} className="h-11 flex-1 rounded-xl text-sm font-semibold">
              {t('bills.saveBill')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-11 rounded-xl px-4 text-muted-foreground"
            >
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type PayPayload = { amount: number; accountId: string; paidDate: string };

function PayBillDialog({
  target,
  onOpenChange,
  onSubmit,
}: {
  target: BillRow | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: PayPayload) => void;
}) {
  const { t } = useI18n();
  const { data } = useLedger();
  const fundingAccounts = data.accounts.filter((account) => account.kind !== 'credit');
  const accountOptions = (fundingAccounts.length > 0 ? fundingAccounts : data.accounts)
    .filter(account => account.id !== target?.cardId);

  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [paidDate, setPaidDate] = useState(todayIso());
  const [error, setError] = useState('');
  const [seeded, setSeeded] = useState(false);

  if (target && !seeded) {
    setAmount(String(target.amount));
    setAccountId(
      target.defaultAccountId &&
        accountOptions.some((account) => account.id === target.defaultAccountId)
        ? target.defaultAccountId
        : (accountOptions[0]?.id ?? ''),
    );
    setPaidDate(todayIso());
    setError('');
    setSeeded(true);
  }

  const reset = () => {
    setAmount('');
    setAccountId('');
    setPaidDate(todayIso());
    setError('');
    setSeeded(false);
  };

  const submit = () => {
    const parsed = resolveAmount(amount);
    if (parsed <= 0) {
      setError(t('bills.errorAmount'));
      return;
    }
    if (target && parsed > target.amount) {
      setError(t('bills.totalDue') + ' · ' + target.amount);
      return;
    }
    if (!accountId || accountId === target?.cardId) {
      setError(t('common.chooseTwoAccounts'));
      return;
    }
    onSubmit({ amount: parsed, accountId, paidDate });
    reset();
  };

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="w-[calc(100vw-24px)] max-w-md rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle className="text-lg font-semibold">
            {target?.kind === 'card'
              ? t('bills.payCardTitle', { name: target?.title ?? '' })
              : t('bills.payTitle', { name: target?.title ?? '' })}
          </DialogTitle>
          <DialogDescription className="text-[13px]">
            {target?.kind === 'card' ? t('bills.payCardDesc') : t('bills.payDesc')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="pay-amount" className="text-[13px] text-muted-foreground">
                {t('bills.payAmountLabel')}
              </Label>
              {target?.kind === 'card' && target.amount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAmount(String(target.amount));
                    setError('');
                  }}
                  className="text-[12px] font-medium text-primary hover:underline"
                >
                  {t('bills.payCardFull')}
                </button>
              )}
            </div>
            <AmountInput
              id="pay-amount"
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setError('');
              }}
              placeholder="0.00"
              suffix={CURRENCIES[data.settings.currency].symbol}
              invalid={Boolean(error) && resolveAmount(amount) <= 0}
              aria-label={t('common.amount')}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pay-account" className="text-[13px] text-muted-foreground">
                {t('bills.payAccountLabel')}
              </Label>
              <select
                id="pay-account"
                value={accountId}
                onChange={(event) => setAccountId(event.target.value)}
                className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
              >
                {accountOptions.map((account) => (
                  <option key={account.id} value={account.id}>
                    {getAccountDisplayName(account)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay-date" className="text-[13px] text-muted-foreground">
                {t('bills.payDateLabel')}
              </Label>
              <Input
                id="pay-date"
                type="date"
                value={paidDate}
                onChange={(event) => setPaidDate(event.target.value || todayIso())}
                className="num h-11 rounded-xl"
              />
            </div>
          </div>

          {error && <p className="text-[13px] text-destructive">{error}</p>}

          <div className="flex gap-2 pt-1">
            <Button onClick={submit} className="h-11 flex-1 rounded-xl text-sm font-semibold">
              {t('bills.confirmPay')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-11 rounded-xl px-4 text-muted-foreground"
            >
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
