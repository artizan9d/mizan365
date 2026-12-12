import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Target, Trash2, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useLedger } from '@/state/LedgerContext';
import { categoryIcon, CATEGORY_ICON_OPTIONS } from '@/lib/icons';
import { categoryTotals } from '@/lib/calc';
import { AmountInput } from '@/components/AmountInput';
import { AdSlotBanner } from '@/components/AdSlotBanner';
import { resolveAmount } from '@/lib/mathEval';
import { useI18n } from '@/i18n';
import {
  CURRENCIES,
  getCategoryDisplayName,
  monthKeyOf,
  percentileTone,
  shiftMonth,
  todayIso,
  type Category,
  type CurrencyCode,
  type TxType,
} from '@/lib/ledger';

const PALETTE = ['#C2563C', '#3E6F8E', '#C08A2E', '#145043', '#8A5A9B', '#4A7C59', '#A9713F', '#6B7A75'];
const CUSTOM_ID = '__custom__';

export default function BudgetsPage() {
  const { data, upsertBudget, addCategory, deleteCategory } = useLedger();
  const { t, formatNumber, formatCurrency, formatDate } = useI18n();
  const [month, setMonth] = useState(monthKeyOf(todayIso()));
  const [addOpen, setAddOpen] = useState(false);

  const currency = data.settings.currency;
  const currentKey = monthKeyOf(todayIso());

  const totals = useMemo(
    () => categoryTotals(data.transactions, data.categories, month, 'expense', data.accounts),
    [data.accounts, data.categories, data.transactions, month],
  );
  const incomeTotals = useMemo(
    () => categoryTotals(data.transactions, data.categories, month, 'income', data.accounts),
    [data.accounts, data.categories, data.transactions, month],
  );

  const totalBudget = useMemo(
    () => data.categories.reduce((sum, category) => sum + (category.budget ?? 0), 0),
    [data.categories],
  );
  const totalSpent = totals.reduce((sum, item) => sum + item.total, 0);

  // Localized month name from a YYYY-MM key.
  const monthName = (key: string) => {
    const [year, monthIndex] = key.split('-').map(Number);
    return formatDate(new Date(year, monthIndex - 1, 1), { month: 'long', year: 'numeric' });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">
            {t('budgets.title')}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">{t('budgets.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setMonth((prev) => shiftMonth(prev, -1))}
              className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t('budgets.prevMonthAria')}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </button>
            <span className="min-w-[100px] text-center text-[13px] font-semibold">
              {monthName(month)}
            </span>
            <button
              type="button"
              onClick={() => setMonth((prev) => shiftMonth(prev, 1))}
              disabled={month >= currentKey}
              className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t('budgets.nextMonthAria')}
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>

      <section className="rounded-2xl bg-primary p-5 text-primary-foreground">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[12px] text-primary-foreground/70">{t('budgets.monthlyTotal')}</p>
            <p className="num mt-1 text-[28px] font-semibold">
              {formatCurrency(totalBudget, currency)}
            </p>
          </div>
          <div className="text-end">
            <p className="text-[12px] text-primary-foreground/70">{t('budgets.spent')}</p>
            <p className="num mt-1 text-[18px] font-semibold">
              {formatCurrency(totalSpent, currency)}
            </p>
          </div>
        </div>
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className={cn(
              'h-full rounded-full',
              totalBudget > 0 && totalSpent > totalBudget ? 'bg-[#E0745A]' : 'bg-[hsl(var(--income))]',
            )}
            style={{
              width: `${totalBudget > 0 ? Math.min((totalSpent / totalBudget) * 100, 100) : 0}%`,
            }}
          />
        </div>
        <p className="mt-2 text-[12px] text-primary-foreground/75">
          {totalBudget === 0
            ? t('budgets.noBudgetYet')
            : totalSpent > totalBudget
              ? t('budgets.overBudget', {
                  amount: formatCurrency(totalSpent - totalBudget, currency),
                })
              : t('budgets.remainingToEnd', {
                  amount: formatCurrency(totalBudget - totalSpent, currency),
                })}
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border p-4">
          <h2 className="text-[15px] font-semibold text-foreground">
            {t('budgets.expenseCategories')}
          </h2>
          <Button
            variant="outline"
            onClick={() => setAddOpen(true)}
            className="h-9 gap-1.5 rounded-lg px-3 text-[12px] font-medium"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            {t('budgets.newCategory')}
          </Button>
        </div>

        <ul className="divide-y divide-border">
          {totals.map((item) => {
            const category = item.category;
            const Icon = categoryIcon(category.icon);
            const ratio =
              category.budget && category.budget > 0 ? item.total / category.budget : null;
            const tone = ratio === null ? 'safe' : percentileTone(ratio);
            const barColor =
              tone === 'over'
                ? 'hsl(var(--expense))'
                : tone === 'warn'
                  ? 'hsl(var(--warn))'
                  : category.color;

            return (
              <li key={category.id} className="p-4">
                <div className="flex items-center gap-3">
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                    style={{ backgroundColor: `${category.color}14`, color: category.color }}
                    aria-hidden
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-foreground">{getCategoryDisplayName(category)}</p>
                    <p className="num mt-0.5 text-[12px] text-muted-foreground">
                      {category.budget
                        ? t('budgets.spentOfBudget', {
                            spent: formatCurrency(item.total, currency),
                            budget: formatCurrency(category.budget, currency),
                          })
                        : t('budgets.spentNoCap', {
                            spent: formatCurrency(item.total, currency),
                          })}
                    </p>
                  </div>

                  <div className="w-[150px]">
                    <BudgetCell
                      category={category}
                      currency={currency}
                      onChange={(normalized) => upsertBudget(category.id, normalized)}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const ok = deleteCategory(category.id);
                      toast[ok ? 'success' : 'error'](
                        ok ? t('budgets.toastCategoryDeleted') : t('budgets.toastLastCategory'),
                      );
                    }}
                    aria-label={t('budgets.deleteCategoryAria', { name: getCategoryDisplayName(category) })}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                  </button>
                </div>

                {ratio !== null && (
                  <>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{ width: `${Math.min(ratio * 100, 100)}%`, backgroundColor: barColor }}
                      />
                    </div>
                    <p
                      className={cn(
                        'num mt-1.5 text-[11px]',
                        tone === 'over'
                          ? 'text-destructive'
                          : tone === 'warn'
                            ? 'text-[hsl(var(--warn))]'
                            : 'text-muted-foreground',
                      )}
                    >
                      {tone === 'over'
                        ? t('budgets.overCap', {
                            amount: formatCurrency(item.total - (category.budget ?? 0), currency),
                          })
                        : t('budgets.usedPercent', {
                            percent: formatNumber(ratio, {
                              style: 'percent',
                              maximumFractionDigits: 0,
                            }),
                          })}
                    </p>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-primary" strokeWidth={1.8} />
          <h2 className="text-[15px] font-semibold text-foreground">
            {t('budgets.incomeThisMonth')}
          </h2>
        </div>
        <div className="mt-3 space-y-2">
          {incomeTotals
            .filter((item) => item.total > 0)
            .map((item) => {
              const Icon = categoryIcon(item.category.icon);
              return (
                <div key={item.category.id} className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" strokeWidth={1.8} style={{ color: item.category.color }} />
                  <span className="flex-1 text-[13px] text-foreground">{getCategoryDisplayName(item.category)}</span>
                  <span className="num text-[13px] font-semibold text-[hsl(var(--income))]">
                    {formatCurrency(item.total, currency)}
                  </span>
                </div>
              );
            })}
          {incomeTotals.every((item) => item.total === 0) && (
            <p className="py-3 text-[13px] text-muted-foreground">{t('budgets.noIncome')}</p>
          )}
        </div>
      </section>

      <AdSlotBanner placement="budget_bottom" />

      <AddCategoryDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onSubmit={(input) => {
          addCategory(input);
          toast.success(t('budgets.toastCategoryAdded'));
          setAddOpen(false);
        }}
      />
    </div>
  );
}

function AddCategoryDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: {
    name: string;
    type: TxType;
    icon: string;
    color: string;
    budget: number | null;
  }) => void;
}) {
  const { data } = useLedger();
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [type, setType] = useState<TxType>('expense');
  const [icon, setIcon] = useState('dots');
  const [color, setColor] = useState(PALETTE[0]);
  const [budget, setBudget] = useState('');
  const [error, setError] = useState('');

  const reset = () => {
    setName('');
    setType('expense');
    setIcon('dots');
    setColor(PALETTE[0]);
    setBudget('');
    setError('');
  };

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('budgets.errorNameRequired'));
      return;
    }
    if (data.categories.some((category) => category.name === trimmed)) {
      setError(t('budgets.errorNameTaken'));
      return;
    }
    onSubmit({
      name: trimmed,
      type,
      icon,
      color,
      budget: type === 'expense' ? resolveAmount(budget) || null : null,
    });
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
          <DialogTitle className="text-lg font-semibold">{t('budgets.newCategory')}</DialogTitle>
          <DialogDescription className="text-[13px]">{t('budgets.dialogDesc')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="cat-name" className="text-[13px] text-muted-foreground">
              {t('budgets.nameLabel')}
            </Label>
            <Input
              id="cat-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError('');
              }}
              placeholder={t('budgets.namePlaceholder')}
              className="h-11 rounded-xl"
            />
            {error && <p className="text-[13px] text-destructive">{error}</p>}
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
            {(['expense', 'income'] as TxType[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setType(value)}
                aria-pressed={type === value}
                className={cn(
                  'h-10 rounded-lg text-[13px] font-semibold transition-colors',
                  type === value
                    ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(20,35,31,0.08)]'
                    : 'text-muted-foreground',
                )}
              >
                {value === 'expense' ? t('budgets.typeExpense') : t('budgets.typeIncome')}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <span className="block text-[13px] text-muted-foreground">{t('budgets.iconLabel')}</span>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_ICON_OPTIONS.map((option) => {
                const Icon = categoryIcon(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setIcon(option.value)}
                    aria-label={option.label}
                    aria-pressed={icon === option.value}
                    className={cn(
                      'grid h-10 w-10 place-items-center rounded-lg border transition-colors',
                      icon === option.value
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border text-muted-foreground hover:bg-secondary',
                    )}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.8} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-[13px] text-muted-foreground">{t('budgets.colorLabel')}</span>
            <div className="flex flex-wrap gap-2">
              {PALETTE.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setColor(item)}
                  aria-label={t('budgets.colorAria', { color: item })}
                  aria-pressed={color === item}
                  className={cn(
                    'h-8 w-8 rounded-full ring-offset-2 ring-offset-card transition-shadow',
                    color === item ? 'ring-2 ring-ring' : '',
                  )}
                  style={{ backgroundColor: item }}
                />
              ))}
            </div>
          </div>

          {type === 'expense' && (
            <div className="space-y-2">
              <Label htmlFor="cat-budget" className="text-[13px] text-muted-foreground">
                {t('budgets.monthlyCapLabel')}{' '}
                <span className="font-normal">{t('budgets.optional')}</span>
              </Label>
              <AmountInput
                id="cat-budget"
                value={budget}
                onChange={setBudget}
                placeholder="0.00"
                suffix={CURRENCIES[data.settings.currency].symbol}
                aria-label={t('budgets.monthlyCapAria')}
              />
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <Button onClick={submit} className="h-11 flex-1 rounded-xl text-sm font-semibold">
              {t('budgets.addButton')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-11 rounded-xl px-4 text-muted-foreground"
            >
              {t('budgets.cancel')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function BudgetCell({
  category,
  currency,
  onChange,
}: {
  category: Category;
  currency: CurrencyCode;
  onChange: (budget: number | null) => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(category.budget ? String(category.budget) : '');

  return (
    <AmountInput
      variant="sm"
      value={draft}
      onChange={setDraft}
      placeholder={t('budgets.noCap')}
      suffix={CURRENCIES[currency].symbol}
      aria-label={t('budgets.budgetAria', { name: getCategoryDisplayName(category) })}
      onCommit={(committed) => {
        const next = resolveAmount(committed);
        const normalized = next > 0 ? next : null;
        if (normalized !== category.budget) {
          onChange(normalized);
          toast.success(
            normalized ? t('budgets.toastBudgetUpdated') : t('budgets.toastBudgetCleared'),
          );
        }
      }}
    />
  );
}

export { CUSTOM_ID };