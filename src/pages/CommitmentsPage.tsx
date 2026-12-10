import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  HandCoins,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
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
import {
  debtInstallmentAmount,
  debtInstallments,
  debtInstallmentsPaid,
  debtPaid,
  debtProgress,
  debtRemaining,
  debtSummary,
  sortDebts,
} from '@/lib/calc';
import { resolveAmount } from '@/lib/mathEval';
import {
  DEBT_KIND_LABELS,
  CURRENCIES,
  formatMoney,
  shortDate,
  todayIso,
  type Debt,
  type DebtDirection,
  type DebtKind,
  type TxType,
} from '@/lib/ledger';

type Filter = 'all' | DebtDirection;

interface MovementInput {
  type: TxType;
  amount: number;
  categoryId: string;
  accountId: string;
  date: string;
  note: string;
}

export default function CommitmentsPage() {
  const { data, addDebt, addDebtPayment, deleteDebt, deleteDebtPayment } = useLedger();
  const currency = data.settings.currency;

  const [filter, setFilter] = useState<Filter>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [payFor, setPayFor] = useState<Debt | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Debt | null>(null);

  const transactionById = useMemo(
    () => new Map(data.transactions.map((tx) => [tx.id, tx])),
    [data.transactions],
  );
  const summary = useMemo(() => debtSummary(data.debts), [data.debts]);
  const debts = useMemo(() => {
    const sorted = sortDebts(data.debts);
    return filter === 'all' ? sorted : sorted.filter((debt) => debt.direction === filter);
  }, [data.debts, filter]);

  const today = todayIso();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">الالتزامات</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            الديون والقروض والسلف — لمن ومتى وكم بقي.
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-primary">
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            أضف من زر «التزام جديد» أعلى الصفحة، وفيه خيار تسجيل المبلغ كمصروف في دفترك.
          </p>
        </div>
        <Button
          onClick={() => setAddOpen(true)}
          className="h-10 gap-1.5 rounded-xl px-3 text-[13px] font-semibold"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          التزام جديد
        </Button>
      </div>

      <section className="rounded-2xl bg-primary p-5 text-primary-foreground">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="flex items-center gap-1.5 text-[12px] text-primary-foreground/70">
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
              عليّ (أدفعه)
            </p>
            <p className="num mt-1 text-[22px] font-semibold">
              {formatMoney(summary.owedByMe, currency)}
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[12px] text-primary-foreground/70">
              <ArrowDownLeft className="h-3.5 w-3.5" strokeWidth={2} />
              لي (أستلمه)
            </p>
            <p className="num mt-1 text-[22px] font-semibold">
              {formatMoney(summary.owedToMe, currency)}
            </p>
          </div>
          <div>
            <p className="text-[12px] text-primary-foreground/70">الصافي</p>
            <p className="num mt-1 text-[22px] font-semibold">
              {formatMoney(summary.net, currency, { sign: true })}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-[11.5px]">
          <span className="rounded-full bg-white/10 px-2.5 py-1">
            {summary.activeCount} التزام قائم
          </span>
          {summary.overdueCount > 0 && (
            <span className="rounded-full bg-[#E0745A]/25 px-2.5 py-1">
              {summary.overdueCount} متأخر
            </span>
          )}
          {summary.dueSoonCount > 0 && (
            <span className="rounded-full bg-white/15 px-2.5 py-1">
              {summary.dueSoonCount} يستحق خلال أسبوعين
            </span>
          )}
        </div>
      </section>

      <div className="flex gap-1 rounded-xl bg-secondary p-1 sm:w-fit">
        {(
          [
            { value: 'all', label: 'الكل' },
            { value: 'owed_by_me', label: 'عليّ' },
            { value: 'owed_to_me', label: 'لي' },
          ] as { value: Filter; label: string }[]
        ).map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setFilter(item.value)}
            aria-pressed={filter === item.value}
            className={cn(
              'h-9 flex-1 rounded-lg px-3 text-[13px] font-medium transition-colors sm:flex-none',
              filter === item.value
                ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(20,35,31,0.08)]'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {debts.length === 0 ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card px-5 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary">
            <HandCoins className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <p className="text-[14px] font-medium text-foreground">لا يوجد التزامات مسجّلة</p>
          <p className="max-w-sm text-[13px] leading-6 text-muted-foreground">
            سجّل قرضًا أو دينًا أو سلفة، وتابع المتبقي والموعد القادم في مكان واحد.
          </p>
          <Button onClick={() => setAddOpen(true)} className="mt-1 h-10 rounded-xl px-4 text-[13px]">
            <Plus className="me-1.5 h-4 w-4" strokeWidth={2.2} />
            التزام جديد
          </Button>
        </section>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {debts.map((debt) => {
            const remaining = debtRemaining(debt);
            const progress = debtProgress(debt);
            const isMine = debt.direction === 'owed_to_me';
            const overdue = Boolean(debt.dueDate && debt.dueDate < today && remaining > 0);
            const settled = remaining <= 0;
            const linkedTransaction = debt.movementId
              ? transactionById.get(debt.movementId)
              : undefined;

            return (
              <section
                key={debt.id}
                className={cn(
                  'rounded-2xl border bg-card p-4',
                  overdue ? 'border-destructive/40' : 'border-border',
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                      isMine
                        ? 'bg-[hsl(var(--income))]/10 text-[hsl(var(--income))]'
                        : 'bg-secondary text-foreground',
                    )}
                  >
                    {isMine ? (
                      <ArrowDownLeft className="h-4 w-4" strokeWidth={2} />
                    ) : (
                      <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[14.5px] font-semibold text-foreground">
                        {debt.counterparty}
                      </p>
                      <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                        {DEBT_KIND_LABELS[debt.kind]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                      {isMine ? 'مستحق لي' : 'مستحق عليّ'}
                      {debt.dueDate ? ` · حتى ${shortDate(debt.dueDate)}` : ' · بلا موعد محدد'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPendingDelete(debt)}
                    aria-label={`حذف التزام ${debt.counterparty}`}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                  </button>
                </div>

                <div className="mt-3 flex items-end justify-between">
                  <div>
                    <p className="text-[11.5px] text-muted-foreground">
                      {settled ? 'تم السداد بالكامل' : 'المتبقي'}
                    </p>
                    <p
                      className={cn(
                        'num text-[20px] font-semibold',
                        overdue ? 'text-destructive' : 'text-foreground',
                      )}
                    >
                      {formatMoney(remaining, currency)}
                    </p>
                  </div>
                  <p className="num text-[11.5px] text-muted-foreground">
                    من {formatMoney(debt.amount, currency)}
                  </p>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-[hsl(var(--income))] transition-[width] duration-300"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                  <span className="num">
                    سُدّد {Math.round(progress * 100)}٪ · {formatMoney(debtPaid(debt), currency)}
                  </span>
                  <span className="rounded-full bg-secondary px-2 py-0.5">
                    {debtInstallmentsPaid(debt)} من {debtInstallments(debt)} دفعة
                  </span>
                  {debtInstallments(debt) > 1 && !settled && (
                    <span className="num">
                      كل دفعة {formatMoney(debtInstallmentAmount(debt), currency, { decimals: true })}
                    </span>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <Button
                    onClick={() => setPayFor(debt)}
                    disabled={settled}
                    variant="outline"
                    className="h-9 flex-1 gap-1.5 rounded-lg text-[12.5px] font-medium"
                  >
                    <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.9} />
                    تسجيل دفعة
                  </Button>
                  {settled && (
                    <span className="flex items-center gap-1 text-[11.5px] text-[hsl(var(--income))]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      مكتمل
                    </span>
                  )}
                </div>

                {linkedTransaction && (
                  <div className="mt-3 flex items-center gap-2 rounded-lg bg-secondary/70 px-2.5 py-2 text-[11.5px] text-muted-foreground">
                    <Wallet className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={1.9} />
                    <span className="min-w-0 flex-1 truncate">
                      {linkedTransaction.type === 'expense' ? 'مسجّل كمصروف' : 'مسجّل كدخل'}
                      {linkedTransaction.note ? ` · ${linkedTransaction.note}` : ''}
                    </span>
                    <span
                      className={cn(
                        'num shrink-0 font-semibold',
                        linkedTransaction.type === 'income'
                          ? 'text-[hsl(var(--income))]'
                          : 'text-foreground',
                      )}
                    >
                      {linkedTransaction.type === 'income' ? '+' : '−'}
                      {formatMoney(linkedTransaction.amount, currency)}
                    </span>
                  </div>
                )}

                {debt.payments.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-border pt-2">
                    {[...debt.payments]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .slice(0, 3)
                      .map((payment) => (
                        <li
                          key={payment.id}
                          className="flex items-center gap-2 text-[11.5px] text-muted-foreground"
                        >
                          <Wallet className="h-3 w-3 shrink-0" strokeWidth={1.9} />
                          <span className="num">
                            {formatMoney(payment.amount, currency)} · {shortDate(payment.date)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              deleteDebtPayment(debt.id, payment.id);
                              toast.success('تم حذف الدفعة');
                            }}
                            aria-label="حذف الدفعة"
                            className="ms-auto rounded px-1 text-[11px] text-muted-foreground hover:text-destructive"
                          >
                            حذف
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      <AddDebtDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onSubmit={(input, movement) => {
          addDebt(input, movement ?? undefined);
          toast.success(movement ? 'تم تسجيل الالتزام ومصروفه' : 'تم تسجيل الالتزام');
          setAddOpen(false);
        }}
      />

      <PaymentDialog
        debt={payFor}
        onOpenChange={(open) => !open && setPayFor(null)}
        onSubmit={(amount, date, note) => {
          if (!payFor) return;
          addDebtPayment(payFor.id, { amount, date, note });
          toast.success('تم تسجيل الدفعة');
          setPayFor(null);
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="حذف الالتزام؟"
        description={
          pendingDelete
            ? `سيُحذف التزام «${pendingDelete.counterparty}» مع كل دفعاته المسجلة.`
            : ''
        }
        onConfirm={() => {
          if (pendingDelete) deleteDebt(pendingDelete.id);
          setPendingDelete(null);
          toast.success('تم حذف الالتزام');
        }}
      />
    </div>
  );
}

function AddDebtDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: Omit<Debt, 'id' | 'payments'>, movement: MovementInput | null) => void;
}) {
  const { data } = useLedger();
  const [counterparty, setCounterparty] = useState('');
  const [direction, setDirection] = useState<DebtDirection>('owed_by_me');
  const [kind, setKind] = useState<DebtKind>('debt');
  const [amount, setAmount] = useState('');
  const [installments, setInstallments] = useState('1');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const [logMovement, setLogMovement] = useState(true);
  const [movementType, setMovementType] = useState<TxType>('expense');
  const [categoryId, setCategoryId] = useState('cat_loans');
  const [accountId, setAccountId] = useState(data.accounts[0]?.id ?? '');

  const movementCategories = data.categories.filter(
    (category) => category.type === movementType,
  );
  const activeCategoryId = movementCategories.some((category) => category.id === categoryId)
    ? categoryId
    : (movementCategories[0]?.id ?? '');
  const activeAccountId = data.accounts.some((account) => account.id === accountId)
    ? accountId
    : (data.accounts[0]?.id ?? '');

  const installmentCount = Math.max(Number.parseInt(installments, 10) || 1, 1);
  const parsedAmount = resolveAmount(amount);
  const perInstallment = parsedAmount > 0 ? parsedAmount / installmentCount : 0;

  const reset = () => {
    setCounterparty('');
    setDirection('owed_by_me');
    setKind('debt');
    setAmount('');
    setInstallments('1');
    setDueDate('');
    setNote('');
    setError('');
    setLogMovement(true);
    setMovementType('expense');
    setCategoryId('cat_loans');
    setAccountId(data.accounts[0]?.id ?? '');
  };

  const submit = () => {
    const trimmed = counterparty.trim();
    const parsed = resolveAmount(amount);
    if (!trimmed) {
      setError('اكتب اسم الشخص أو الجهة');
      return;
    }
    if (parsed <= 0) {
      setError('أدخل مبلغًا أكبر من صفر');
      return;
    }
    const date = todayIso();
    const movement: MovementInput | null = logMovement
      ? {
          type: movementType,
          amount: parsed,
          categoryId: activeCategoryId,
          accountId: activeAccountId,
          date,
          note: note.trim() || trimmed,
        }
      : null;

    onSubmit(
      {
        counterparty: trimmed,
        direction,
        kind,
        amount: parsed,
        installments: Math.max(Number.parseInt(installments, 10) || 1, 1),
        startDate: date,
        dueDate: dueDate || null,
        note: note.trim(),
      },
      movement,
    );
    reset();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[92vh] w-[calc(100vw-24px)] max-w-md overflow-y-auto rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle className="text-lg font-semibold">التزام جديد</DialogTitle>
          <DialogDescription className="text-[13px]">
            دين، قرض، سلفة، اتفاق، أو أي التزام آخر.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
            {(
              [
                { value: 'owed_by_me', label: 'عليّ' },
                { value: 'owed_to_me', label: 'لي' },
              ] as { value: DebtDirection; label: string }[]
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => {
                  setDirection(item.value);
                  if (item.value === 'owed_to_me') {
                    setMovementType('income');
                    setCategoryId('cat_extra');
                  } else {
                    setMovementType('expense');
                    setCategoryId('cat_loans');
                  }
                }}
                aria-pressed={direction === item.value}
                className={cn(
                  'h-10 rounded-lg text-[13px] font-semibold transition-colors',
                  direction === item.value
                    ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(20,35,31,0.08)]'
                    : 'text-muted-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <Label htmlFor="debt-party" className="text-[13px] text-muted-foreground">
              الطرف الآخر
            </Label>
            <Input
              id="debt-party"
              value={counterparty}
              onChange={(event) => {
                setCounterparty(event.target.value);
                setError('');
              }}
              placeholder="مثال: البنك الأهلي / محمد"
              className="h-11 rounded-xl"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-[13px] text-muted-foreground">نوع الالتزام</span>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(DEBT_KIND_LABELS) as DebtKind[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setKind(value)}
                  aria-pressed={kind === value}
                  className={cn(
                    'h-10 rounded-xl border px-1 text-[12.5px] font-medium transition-colors',
                    kind === value
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-foreground hover:bg-secondary',
                  )}
                >
                  {DEBT_KIND_LABELS[value]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="debt-amount" className="text-[13px] text-muted-foreground">
              المبلغ الإجمالي
            </Label>
            <AmountInput
              id="debt-amount"
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setError('');
              }}
              placeholder="0.00"
              suffix={CURRENCIES[data.settings.currency].symbol}
              invalid={Boolean(error) && resolveAmount(amount) <= 0}
              aria-label="المبلغ الإجمالي"
            />
            {error && <p className="text-[13px] text-destructive">{error}</p>}
          </div>

          <div className="scroll-mt-24 rounded-xl border-2 border-primary/35 bg-primary/[0.06] px-3 py-3">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={logMovement}
                onChange={(event) => setLogMovement(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground">
                  <Wallet className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.9} />
                  {movementType === 'income'
                    ? 'أسجّل المبلغ كدخل في دفترك'
                    : 'أسجّل المبلغ كمصروف في دفترك'}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-5 text-muted-foreground">
                  حركة واحدة على حسابك، ويبقى الالتزام هنا لمتابعة السداد.
                </span>
              </span>
            </label>

            <p className="mt-2 rounded-lg bg-card px-2.5 py-1.5 text-[11px] leading-5 text-muted-foreground">
              <span className="font-semibold text-primary">ملاحظة:</span>{' '}
              {direction === 'owed_to_me'
                ? 'اخترت «لي»، لذا يُسجَّل المبلغ كإيراد تلقائيًا.'
                : 'اخترت «عليّ»، لذا يُسجَّل المبلغ كمصروف تلقائيًا.'}
            </p>

            {logMovement && (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-card p-1">
                  {(
                    [
                      { value: 'expense', label: 'مصروف' },
                      { value: 'income', label: 'دخل' },
                    ] as { value: TxType; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setMovementType(item.value)}
                      aria-pressed={movementType === item.value}
                      className={cn(
                        'h-9 rounded-md text-[12.5px] font-semibold transition-colors',
                        movementType === item.value
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="debt-category"
                      className="block text-[12px] text-muted-foreground"
                    >
                      الفئة
                    </label>
                    <select
                      id="debt-category"
                      value={activeCategoryId}
                      onChange={(event) => setCategoryId(event.target.value)}
                      className="h-10 w-full rounded-lg border border-input bg-card px-2.5 text-[13px]"
                    >
                      {movementCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="debt-account"
                      className="block text-[12px] text-muted-foreground"
                    >
                      من حساب
                    </label>
                    <select
                      id="debt-account"
                      value={activeAccountId}
                      onChange={(event) => setAccountId(event.target.value)}
                      className="h-10 w-full rounded-lg border border-input bg-card px-2.5 text-[13px]"
                    >
                      {data.accounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="debt-installments" className="text-[13px] text-muted-foreground">
                عدد الدفعات
              </Label>
              <Input
                id="debt-installments"
                inputMode="numeric"
                value={installments}
                onChange={(event) => {
                  const next = Number.parseInt(event.target.value.replace(/\D/g, ''), 10);
                  setInstallments(Number.isNaN(next) ? '' : String(Math.min(next, 120)));
                  setError('');
                }}
                placeholder="1"
                className="num h-11 rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <span className="block text-[13px] text-muted-foreground">قيمة الدفعة</span>
              <div className="num flex h-11 items-center rounded-xl border border-border bg-secondary/60 px-3 text-[14px] font-semibold text-foreground">
                {perInstallment > 0
                  ? `${formatMoney(perInstallment, data.settings.currency, { decimals: true })}${
                      installmentCount > 1 ? ` × ${installmentCount}` : ''
                    }`
                  : '—'}
              </div>
            </div>
          </div>

          <p className="text-[11.5px] leading-6 text-muted-foreground">
            {installmentCount > 1
              ? `مثال: ${formatMoney(parsedAmount || 0, data.settings.currency)} على ${installmentCount} دفعات — كل دفعة ${formatMoney(perInstallment, data.settings.currency, { decimals: true })} على ${installmentCount} شهرًا.`
              : 'اتركها 1 إن كان المبلغ يُسدَّد مرة واحدة.'}
          </p>

          <div className="space-y-2">
            <Label htmlFor="debt-due" className="text-[13px] text-muted-foreground">
              موعد السداد <span className="font-normal">(اختياري)</span>
            </Label>
            <Input
              id="debt-due"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className="num h-11 rounded-xl"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="debt-note" className="text-[13px] text-muted-foreground">
              ملاحظة <span className="font-normal">(اختياري)</span>
            </Label>
            <Input
              id="debt-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="مثال: 6 أقساط شهرية"
              className="h-11 rounded-xl"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <Button onClick={submit} className="h-11 flex-1 rounded-xl text-sm font-semibold">
              حفظ الالتزام
            </Button>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-11 rounded-xl px-4 text-muted-foreground"
            >
              إلغاء
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PaymentDialog({
  debt,
  onOpenChange,
  onSubmit,
}: {
  debt: Debt | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (amount: number, date: string, note: string) => void;
}) {
  const { data } = useLedger();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIso());
  const [error, setError] = useState('');

  const remaining = debt ? debtRemaining(debt) : 0;

  return (
    <Dialog
      open={Boolean(debt)}
      onOpenChange={(next) => {
        if (!next) {
          setAmount('');
          setError('');
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="w-[calc(100vw-24px)] max-w-sm rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle className="text-lg font-semibold">تسجيل دفعة</DialogTitle>
          <DialogDescription className="text-[13px]">
            المتبقي على «{debt?.counterparty}»:{' '}
            <span className="num font-semibold text-foreground">
              {formatMoney(remaining, data.settings.currency)}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="pay-amount" className="text-[13px] text-muted-foreground">
              مبلغ الدفعة
            </Label>
            <AmountInput
              id="pay-amount"
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setError('');
              }}
              placeholder="0.00"
              suffix={CURRENCIES[data.settings.currency].symbol}
              aria-label="مبلغ الدفعة"
            />
            {error && <p className="text-[13px] text-destructive">{error}</p>}
            <button
              type="button"
              onClick={() => setAmount(String(remaining))}
              className="text-[11.5px] font-medium text-primary hover:underline"
            >
              سداد المبلغ بالكامل
            </button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pay-date" className="text-[13px] text-muted-foreground">
              التاريخ
            </Label>
            <Input
              id="pay-date"
              type="date"
              value={date}
              max={todayIso()}
              onChange={(event) => setDate(event.target.value || todayIso())}
              className="num h-11 rounded-xl"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <Button
              onClick={() => {
                const parsed = resolveAmount(amount);
                if (parsed <= 0) {
                  setError('أدخل مبلغًا أكبر من صفر');
                  return;
                }
                onSubmit(parsed, date, '');
                setAmount('');
              }}
              className="h-11 flex-1 rounded-xl text-sm font-semibold"
            >
              تأكيد الدفعة
            </Button>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-11 rounded-xl px-4 text-muted-foreground"
            >
              إلغاء
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { CURRENCIES };