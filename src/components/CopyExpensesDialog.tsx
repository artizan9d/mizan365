import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Copy, ListChecks, Receipt, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AmountInput } from '@/components/AmountInput';
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { categoryIcon } from '@/lib/icons';
import { useI18n } from '@/i18n';
import { resolveAmount } from '@/lib/mathEval';
import {
  daysInMonth,
  getAccountDisplayName,
  getCategoryDisplayName,
  monthKeyOf,
  shiftMonth,
  todayIso,
  type Transaction,
} from '@/lib/ledger';

/** كيف يُسجَّل تاريخ الحركات المنسوخة في الشهر الحالي. */
type DateMode = 'today' | 'sameDay';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** الشهر المصدر الافتراضي (عادةً الشهر السابق للشهر المعروض). */
  defaultMonth?: string;
}

export function CopyExpensesDialog({ open, onOpenChange, defaultMonth }: Props) {
  const { t, formatCurrency, formatDate } = useI18n();
  const { data, addTransactions } = useLedger();
  const currency = data.settings.currency;
  const fallbackMonth = shiftMonth(monthKeyOf(todayIso()), -1);
  const monthName = (key: string) => {
    const [year, month] = key.split('-').map(Number);
    return formatDate(new Date(year, month - 1, 1), { month: 'long', year: 'numeric' });
  };

  const [month, setMonth] = useState(defaultMonth ?? fallbackMonth);
  const [query, setQuery] = useState('');
  const [dateMode, setDateMode] = useState<DateMode>('today');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [amounts, setAmounts] = useState<Record<string, string>>({});

  const categoryById = useMemo(
    () => new Map(data.categories.map((category) => [category.id, category])),
    [data.categories],
  );
  const accountById = useMemo(
    () => new Map(data.accounts.map((account) => [account.id, account])),
    [data.accounts],
  );

  // Months that contain expenses, plus the preselected source month.
  const monthOptions = useMemo(() => {
    const keys = new Set<string>();
    data.transactions.forEach((tx) => {
      if (tx.type === 'expense') keys.add(monthKeyOf(tx.date));
    });
    if (defaultMonth) keys.add(defaultMonth);
    if (keys.size === 0) keys.add(fallbackMonth);
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [data.transactions, defaultMonth, fallbackMonth]);

  const sourceRows = useMemo(
    () =>
      data.transactions
        .filter((tx) => tx.type === 'expense' && monthKeyOf(tx.date) === month)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.transactions, month],
  );

  const visibleRows = useMemo(() => {
    const term = query.trim();
    if (!term) return sourceRows;
    return sourceRows.filter((tx) => {
      const category = categoryById.get(tx.categoryId);
      const categoryName = category ? getCategoryDisplayName(category) : '';
      return `${tx.note} ${categoryName}`.includes(term);
    });
  }, [sourceRows, query, categoryById]);

  // Re-seed the selection and editable amounts whenever the dialog opens or the month changes.
  useEffect(() => {
    if (!open) return;
    const nextSelected: Record<string, boolean> = {};
    const nextAmounts: Record<string, string> = {};
    sourceRows.forEach((tx) => {
      nextSelected[tx.id] = true;
      nextAmounts[tx.id] = String(tx.amount);
    });
    setSelected(nextSelected);
    setAmounts(nextAmounts);
    setQuery('');
    setDateMode('today');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, month]);

  useEffect(() => {
    if (open) setMonth(defaultMonth ?? fallbackMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultMonth]);

  const allVisibleSelected =
    visibleRows.length > 0 && visibleRows.every((tx) => selected[tx.id]);

  const toggleVisible = () => {
    setSelected((prev) => {
      const next = { ...prev };
      visibleRows.forEach((tx) => {
        next[tx.id] = !allVisibleSelected;
      });
      return next;
    });
  };

  const amountOf = (tx: Transaction) => resolveAmount(amounts[tx.id] ?? '');

  const chosenRows = sourceRows.filter((tx) => selected[tx.id]);
  const hasInvalidAmount = chosenRows.some((tx) => amountOf(tx) <= 0);
  const total = chosenRows.reduce((sum, tx) => sum + Math.max(amountOf(tx), 0), 0);

  // Target date inside the current month.
  const targetDate = (sourceDate: string) => {
    if (dateMode === 'today') return todayIso();
    const key = monthKeyOf(todayIso());
    const day = Number(sourceDate.slice(8, 10)) || 1;
    const clamped = Math.min(day, daysInMonth(key));
    return `${key}-${String(clamped).padStart(2, '0')}`;
  };

  const submit = () => {
    if (chosenRows.length === 0 || hasInvalidAmount) return;
    addTransactions(
      chosenRows.map((tx) => ({
        type: 'expense' as const,
        amount: amountOf(tx),
        categoryId: tx.categoryId,
        accountId: tx.accountId,
        date: targetDate(tx.date),
        note: tx.note,
        method: tx.method,
      })),
    );
    toast.success(
      t('common.copiedExpenses', {
        count: chosenRows.length,
        month: monthName(monthKeyOf(todayIso())),
      }),
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] min-w-0 max-w-full overflow-x-hidden sm:max-w-lg">
        <DialogHeader className="text-start">
          <DialogTitle className="text-lg font-semibold">{t('common.copyPrevMonthTitle')}</DialogTitle>
          <DialogDescription className="text-[13px] leading-6">
            {t('common.copyPrevMonthDesc')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-3 pt-1">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="copy-month" className="block text-[12px] text-muted-foreground">
                {t('common.sourceMonth')}
              </label>
              <select
                id="copy-month"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
                className="h-10 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-[13px]"
              >
                {monthOptions.map((key) => (
                  <option key={key} value={key}>
                    {monthName(key)}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="copy-search" className="block text-[12px] text-muted-foreground">
                {t('common.quickSearch')}
              </label>
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="copy-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('common.searchPlaceholder')}
                  className="h-10 min-w-0 rounded-xl pe-9 text-[13px]"
                />
              </div>
            </div>
          </div>

          {sourceRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary/60 px-3 py-2">
              <span className="num text-[12px] text-muted-foreground">
                {t('common.expensesInMonth', {
                  count: sourceRows.length,
                  month: monthName(month),
                })}
              </span>
              <button
                type="button"
                onClick={toggleVisible}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium text-primary hover:bg-primary/10"
              >
                <ListChecks className="h-3.5 w-3.5" strokeWidth={2} />
                {allVisibleSelected ? t('common.deselectAll') : t('common.selectAll')}
              </button>
            </div>
          )}

          {sourceRows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-secondary text-muted-foreground">
                <Receipt className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <p className="text-[13px] font-medium text-foreground">
                {t('common.noExpensesInMonth', { month: monthName(month) })}
              </p>
              <p className="text-[12px] leading-6 text-muted-foreground">
                {t('common.pickAnotherMonth')}
              </p>
            </div>
          ) : visibleRows.length === 0 ? (
            <p className="rounded-xl bg-secondary/60 px-3 py-6 text-center text-[12.5px] text-muted-foreground">
              {t('common.noSearchResults')}
            </p>
          ) : (
            <ul className="max-h-[42dvh] min-w-0 divide-y divide-border/70 overflow-y-auto rounded-xl border border-border">
              {visibleRows.map((tx) => {
                const category = categoryById.get(tx.categoryId);
                const Icon = categoryIcon(category?.icon ?? 'dots');
                const invalid = Boolean(selected[tx.id]) && amountOf(tx) <= 0;
                return (
                  <li key={tx.id} className="flex min-w-0 items-start gap-2.5 px-3 py-2.5">
                    <Checkbox
                      id={`copy-${tx.id}`}
                      checked={Boolean(selected[tx.id])}
                      onCheckedChange={(value) =>
                        setSelected((prev) => ({ ...prev, [tx.id]: value === true }))
                      }
                      className="mt-1"
                    />
                    <label
                      htmlFor={`copy-${tx.id}`}
                      className="mt-0.5 grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg bg-secondary text-foreground"
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.9} />
                    </label>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {getCategoryDisplayName(category, 'common.deletedCategory')}
                      </p>
                      {tx.note && (
                        <p className="truncate text-[11.5px] text-muted-foreground">{tx.note}</p>
                      )}
                      <p className="truncate text-[11px] text-muted-foreground">
                        {getAccountDisplayName(accountById.get(tx.accountId), 'common.deletedAccount')} ·{' '}
                        {formatDate(new Date(`${tx.date}T12:00:00`), {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </p>
                    </div>
                    <div className="w-[92px] shrink-0 sm:w-28">
                      <AmountInput
                        value={amounts[tx.id] ?? ''}
                        onChange={(value) =>
                          setAmounts((prev) => ({ ...prev, [tx.id]: value }))
                        }
                        variant="sm"
                        showKeypad={false}
                        invalid={invalid}
                        aria-label={t('common.amountAria', { name: getCategoryDisplayName(category) })}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="min-w-0 space-y-2">
            <p className="text-[12px] font-medium text-muted-foreground">
              {t('common.recordDate')}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(
                [
                  {
                    value: 'today',
                    label: t('common.todayDate'),
                    hint: formatDate(new Date(`${todayIso()}T12:00:00`), {
                      day: 'numeric',
                      month: 'short',
                    }),
                  },
                  {
                    value: 'sameDay',
                    label: t('common.sameDayOfMonth'),
                    hint: t('common.sameDayHint'),
                  },
                ] as { value: DateMode; label: string; hint: string }[]
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setDateMode(option.value)}
                  aria-pressed={dateMode === option.value}
                  className={cn(
                    'flex min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-start transition-colors',
                    dateMode === option.value
                      ? 'border-primary bg-primary/10'
                      : 'border-border hover:bg-secondary',
                  )}
                >
                  <CalendarDays className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.9} />
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-medium text-foreground">
                      {option.label}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {option.hint}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="min-w-0">
            <p className="num text-[12.5px] text-foreground">
              {t('common.selectedTotal', {
                selected: chosenRows.length,
                total: formatCurrency(total, currency),
              })}
            </p>
            {hasInvalidAmount && (
              <p className="text-[11.5px] text-destructive">{t('common.amountsInvalid')}</p>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-11 rounded-xl px-4 text-muted-foreground"
            >
              {t('common.cancel')}
            </Button>
            <Button
              onClick={submit}
              disabled={chosenRows.length === 0 || hasInvalidAmount}
              className="h-11 gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <Copy className="h-4 w-4" strokeWidth={2} />
              {t('common.copySelected')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
