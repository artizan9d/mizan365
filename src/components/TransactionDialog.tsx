import { paymentLimit } from '@/lib/linkedPayments';
import { useEffect, useMemo, useState } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { Bell, CalendarDays, Check, Info, Landmark, Plus, Star, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AmountInput } from '@/components/AmountInput';
import { CategoryFormDialog } from '@/components/CategoryFormDialog';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { categoryIcon } from '@/lib/icons';
import { useI18n } from '@/i18n';
import {
  CURRENCIES,
  getAccountDisplayName,
  getCategoryDisplayName,
  monthKeyOf,
  todayIso,
  type Transaction,
  type TxType,
} from '@/lib/ledger';
import { isCardStatement, resolveAccountId, spentByCategory, transactionsOfMonth } from '@/lib/calc';
import { resolveAmount } from '@/lib/mathEval';

interface Props {
  open: boolean;
  transaction: Transaction | null;
  defaultType: TxType;
  /** Account preselected for a new movement (ignored when editing). */
  defaultAccountId?: string | null;
  /** Date preselected for a new movement (e.g. the month being viewed). */
  defaultDate?: string | null;
  onOpenChange: (open: boolean) => void;
}

export function TransactionDialog({
  open,
  transaction,
  defaultType,
  defaultAccountId,
  defaultDate,
  onOpenChange,
}: Props) {
  const { t, formatCurrency } = useI18n();
  const { data, addTransaction, updateTransaction } = useLedger();
  const { currency } = data.settings;
  const location = useLocation();

  // Fallback: when the user is inside an account page, new movements default to it.
  const routeAccountId =
    matchPath('/accounts/:accountId', location.pathname)?.params.accountId ?? null;

  const [type, setType] = useState<TxType>(defaultType);
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState(data.accounts[0]?.id ?? 'acc_cash');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [statement, setStatement] = useState<boolean>();
  const [isImportant, setIsImportant] = useState(false);
  const [remindByEmail, setRemindByEmail] = useState(false);
  const [error, setError] = useState('');
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);

  const categories = useMemo(
    () => data.categories.filter((category) => category.type === type),
    [data.categories, type],
  );

  useEffect(() => {
    if (!open) return;
    if (transaction) {
      setType(transaction.type);
      setAmount(String(transaction.amount));
      setCategoryId(transaction.categoryId);
      setAccountId(resolveAccountId(transaction.accountId, data.accounts));
      setDate(transaction.date);
      setStatement(transaction.cardStatement);
      setNote(transaction.note);
      setIsImportant(transaction.isImportant === true);
      setRemindByEmail(transaction.remindByEmail === true);
    } else {
      setType(defaultType);
      setAmount('');
      setStatement(undefined);
      setNote('');
      setIsImportant(false);
      setRemindByEmail(false);
      setDate(defaultDate || todayIso());
      // Prefer the account opened on screen, then any explicit default, then the first.
      const preferred = defaultAccountId ?? routeAccountId;
      setAccountId(
        preferred && data.accounts.some((account) => account.id === preferred)
          ? preferred
          : data.accounts[0]?.id ?? 'acc_cash',
      );
      const first = data.categories.find((category) => category.type === defaultType);
      setCategoryId(first?.id ?? '');
    }
    setError('');
  }, [open, transaction, defaultType, defaultAccountId, defaultDate, routeAccountId, data.categories, data.accounts]);

  useEffect(() => {
    if (!open) return;
    if (!categories.some((category) => category.id === categoryId)) {
      setCategoryId(categories[0]?.id ?? '');
    }
  }, [categories, categoryId, open]);

  const budgetHint = useMemo(() => {
    const category = data.categories.find((item) => item.id === categoryId);
    if (!category?.budget || type !== 'expense') return null;
    const key = monthKeyOf(date);
    const already = spentByCategory(
      data.transactions.filter((tx) => tx.id !== transaction?.id),
      categoryId,
      key,
      data.accounts,
    );
    const nextTotal = already + resolveAmount(amount);
    const remaining = category.budget - nextTotal;
    if (remaining < 0) {
      return {
        tone: 'over' as const,
        text: t('common.budgetOverHint', {
          category: getCategoryDisplayName(category),
          amount: formatCurrency(Math.abs(remaining), currency),
        }),
      };
    }
    return {
      tone: 'safe' as const,
      text: t('common.budgetLeftHint', {
        amount: formatCurrency(remaining, currency),
        category: getCategoryDisplayName(category),
      }),
    };
  }, [amount, categoryId, currency, data.accounts, data.categories, data.transactions, date, transaction, type, t, formatCurrency]);

  const card = data.accounts.find(account => account.id === accountId);
  const canMarkStatement = type === 'expense' && isCardStatement(card, { date, note, cardStatement: true });
  const marked = canMarkStatement && isCardStatement(card, { date, note, cardStatement: statement });

  const submit = () => {
    const parsed = resolveAmount(amount);
    if (parsed <= 0) {
      setError(t('common.enterPositiveAmount'));
      return;
    }
    if (!categoryId) {
      setError(t('common.chooseCategory'));
      return;
    }
    const payload = {
      type,
      amount: parsed,
      categoryId,
      accountId,
      date,
      note: note.trim(),
      cardStatement: canMarkStatement ? marked : undefined,
      isImportant: isImportant || remindByEmail,
      remindByEmail,
    };
    if (transaction) {
      const limit = paymentLimit(data, transaction.id);
      if (limit !== null && type !== transaction.type) {
        setError(t('common.linkedPaymentType'));
        return;
      }
      if (limit !== null && parsed > limit) {
        setError(t('commitments.remaining') + ' · ' + formatCurrency(limit, currency));
        return;
      }
      updateTransaction(transaction.id, payload);
      toast.success(t('common.txUpdated'));
    } else {
      addTransaction(payload);
      toast.success(type === 'expense' ? t('common.expenseSaved') : t('common.incomeSaved'));
    }
    onOpenChange(false);
  };

  const hasIncome = transactionsOfMonth(data.transactions, monthKeyOf(todayIso())).some(
    (tx) => tx.type === 'income',
  );

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:rounded-2xl">
        <div className="-mx-4 -mt-4 border-b border-border px-4 py-4 sm:-mx-6 sm:-mt-6 sm:px-6 sm:py-5">
          <DialogHeader className="text-start">
            <DialogTitle className="text-lg font-semibold">
              {transaction
                ? t('common.editMovement')
                : type === 'expense'
                  ? t('common.addExpense')
                  : t('common.addIncome')}
            </DialogTitle>
            <DialogDescription className="text-[13px]">
              {t('common.txDialogDesc')}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="min-w-0 max-w-full space-y-5 text-foreground">
          <div className="grid min-w-0 max-w-full grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
            {(['expense', 'income'] as TxType[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setType(value)}
                aria-pressed={type === value}
                className={cn(
                  'h-10 min-w-0 rounded-lg text-sm font-semibold transition-colors duration-150',
                  type === value
                    ? value === 'expense'
                      ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(20,35,31,0.08)]'
                      : 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {value === 'expense' ? t('common.expense') : t('common.income')}
              </button>
            ))}
          </div>

          <div className="min-w-0 max-w-full space-y-2">
            <Label htmlFor="tx-amount" className="text-[13px] font-medium text-muted-foreground">
              {t('common.amount')}
            </Label>
            <AmountInput
              id="tx-amount"
              variant="lg"
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setError('');
              }}
              placeholder="0.00"
              suffix={CURRENCIES[currency].symbol}
              invalid={Boolean(error) && resolveAmount(amount) <= 0}
              aria-label={t('common.amount')}
            />
            {error && <p className="text-[13px] text-destructive">{error}</p>}
          </div>

          <div className="min-w-0 max-w-full space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-[13px] font-medium text-muted-foreground">
                {t('common.category')}
              </span>
              <button
                type="button"
                onClick={() => setCategoryDialogOpen(true)}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-medium text-primary transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
                {t('common.newCategory')}
              </button>
            </div>
            <div className="flex min-w-0 max-w-full flex-wrap gap-2">
              {categories.map((category) => {
                const Icon = categoryIcon(category.icon);
                const active = category.id === categoryId;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(category.id);
                      setError('');
                    }}
                    aria-pressed={active}
                    className={cn(
                      'flex h-10 min-w-0 max-w-full items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors duration-150',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-foreground hover:bg-secondary',
                    )}
                  >
                    <Icon
                      className="h-4 w-4"
                      strokeWidth={1.8}
                      style={active ? undefined : { color: category.color }}
                    />
                    {getCategoryDisplayName(category)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 max-w-full space-y-2">
            <span className="block text-[13px] font-medium text-muted-foreground">
              {type === 'income' ? t('common.toWhichAccount') : t('common.fromWhichAccount')}
            </span>
            <div className="grid min-w-0 max-w-full grid-cols-2 gap-2">
              {data.accounts.map((account) => (
                <button
                  key={account.id}
                  type="button"
                  onClick={() => setAccountId(account.id)}
                  aria-pressed={account.id === accountId}
                  className={cn(
                    'flex h-11 min-w-0 max-w-full items-center gap-2 rounded-xl border px-3 text-[13px] font-medium transition-colors',
                    account.id === accountId
                      ? 'border-primary bg-secondary text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Landmark className="h-4 w-4" strokeWidth={1.8} style={{ color: account.color }} />
                  <span className="truncate">{getAccountDisplayName(account)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="min-w-0 max-w-full space-y-2">
            <Label htmlFor="tx-date" className="text-[13px] font-medium text-muted-foreground">
              {t('common.date')}
            </Label>
            <div className="relative min-w-0 max-w-full">
              <CalendarDays className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="tx-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value || todayIso())}
                className="num h-11 rounded-xl bg-card pe-10"
              />
            </div>
          </div>

          <div className="min-w-0 max-w-full space-y-2">
            <Label htmlFor="tx-note" className="text-[13px] font-medium text-muted-foreground">
              {type === 'expense' ? t('common.expenseNote') : t('common.incomeNote')}
            </Label>
            <Textarea
              id="tx-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                type === 'expense'
                  ? t('common.expenseNotePlaceholder')
                  : t('common.incomeNotePlaceholder')
              }
              rows={2}
              className="resize-none rounded-xl bg-card text-sm"
            />
          </div>

          {canMarkStatement && (
            <label className="flex items-center gap-3 rounded-xl border p-3 text-sm">
              <input type="checkbox" checked={marked} onChange={event => setStatement(event.target.checked)} />
              {t('calendar.statement')}
            </label>
          )}

          <div className="min-w-0 max-w-full space-y-2">
            <label
              htmlFor="tx-important"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3"
            >
              <Checkbox
                id="tx-important"
                checked={isImportant}
                onCheckedChange={(value) => setIsImportant(value === true)}
                className="mt-0.5"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                  <Star className="h-3.5 w-3.5 text-primary" strokeWidth={1.9} />
                  {t('common.importantLabel')}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-5 text-muted-foreground">
                  {t('common.importantHint')}
                </span>
              </span>
            </label>
            <label
              htmlFor="tx-remind"
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-3"
            >
              <Checkbox
                id="tx-remind"
                checked={remindByEmail}
                onCheckedChange={(value) => setRemindByEmail(value === true)}
              />
              <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-foreground">
                <Bell className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={1.9} />
                {t('common.remindByEmailLabel')}
              </span>
            </label>
          </div>

          {budgetHint && (
            <div
              className={cn(
                'flex min-w-0 max-w-full items-start gap-2 rounded-xl px-3 py-2.5 text-[13px] leading-6',
                budgetHint.tone === 'over'
                  ? 'bg-destructive/10 text-destructive'
                  : 'bg-secondary text-muted-foreground',
              )}
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span className="min-w-0 break-words">{budgetHint.text}</span>
            </div>
          )}

          {type === 'income' && !hasIncome && !transaction && (
            <div className="flex min-w-0 max-w-full items-start gap-2 rounded-xl bg-secondary px-3 py-2.5 text-[13px] leading-6 text-muted-foreground">
              <Wallet className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span className="min-w-0 break-words">{t('common.firstIncomeHint')}</span>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 -mx-4 -mb-4 flex min-w-0 max-w-full gap-2 border-t border-border bg-card px-4 py-4 sm:-mx-6 sm:-mb-6 sm:px-6">
          <Button onClick={submit} className="h-11 min-w-0 flex-1 gap-2 rounded-xl font-semibold">
            <Check className="h-4 w-4 shrink-0" strokeWidth={2.2} />
            {transaction ? t('common.saveEdit') : t('common.saveMovement')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="h-11 shrink-0 rounded-xl px-4 text-muted-foreground"
          >
            {t('common.cancel')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    <CategoryFormDialog
      open={categoryDialogOpen}
      onOpenChange={setCategoryDialogOpen}
      type={type}
      onSaved={(created) => {
        setCategoryId(created.id);
        setError('');
      }}
    />
    </>
  );
}