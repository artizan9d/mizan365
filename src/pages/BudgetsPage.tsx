import { useMemo, useState } from 'react';
import {
  BarChart3 as BarChart3Icon,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  PieChart as PieChartIcon,
  Plus,
  Target,
  Trash2,
  Wallet,
} from 'lucide-react';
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
import { categoryTotals, type CategoryTotal } from '@/lib/calc';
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
  const remaining = totalBudget - totalSpent;
  const usage = totalBudget > 0 ? totalSpent / totalBudget : 0;
  const isCurrentMonth = month === currentKey;
  const [yearPart, monthPart] = month.split('-').map(Number);
  const daysInMonth = new Date(yearPart, monthPart, 0).getDate();
  const daysLeft = isCurrentMonth ? Math.max(daysInMonth - new Date().getDate() + 1, 1) : 0;
  const safeDailyLimit = isCurrentMonth && remaining > 0 ? remaining / daysLeft : 0;
  const chartItems = useMemo(
    () => totals.filter((item) => (item.category.budget ?? 0) > 0 || item.total > 0).slice(0, 8),
    [totals],
  );

  // Localized month name from a YYYY-MM key.
  const monthName = (key: string) => {
    const [year, monthIndex] = key.split('-').map(Number);
    return formatDate(new Date(year, monthIndex - 1, 1), { month: 'long', year: 'numeric' });
  };
  const percent = (ratio: number) =>
    formatNumber(ratio, { style: 'percent', maximumFractionDigits: 0 });

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 overflow-x-hidden">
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

      {/* Budget dashboard summary */}
      <section className="relative overflow-hidden rounded-2xl border border-emerald-300/25 bg-[linear-gradient(135deg,#07261d_0%,#0f3d2f_52%,#051c15_100%)] p-4 text-primary-foreground shadow-[0_20px_50px_-12px_rgba(4,28,21,0.65)] md:p-5">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_80%_at_12%_-10%,rgba(255,255,255,0.2),transparent_58%),linear-gradient(115deg,rgba(255,255,255,0.14)_0%,rgba(255,255,255,0.03)_30%,transparent_48%)]"
        />
        <div className="relative min-w-0">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryStat label={t('budgets.monthlyTotal')} value={formatCurrency(totalBudget, currency)} />
            <SummaryStat label={t('budgets.spent')} value={formatCurrency(totalSpent, currency)} />
            <SummaryStat label={t('transactions.remaining')} value={formatCurrency(remaining, currency)} />
            <SummaryStat label={t('budgets.usageRate')} value={percent(usage)} />
          </div>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${Math.min(usage * 100, 100)}%`,
                backgroundColor:
                  usage > 1 ? '#E0745A' : usage >= 0.85 ? 'hsl(var(--warn))' : 'hsl(var(--income))',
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
                    amount: formatCurrency(Math.max(remaining, 0), currency),
                  })}
          </p>

          {totalBudget > 0 && (
            <>
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-black/25 px-3 py-2.5 backdrop-blur-md">
                <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-primary-foreground/75">
                  <CalendarClock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                  <span className="truncate">{t('budgets.safeDailyLimit')}</span>
                </span>
                <span className="num shrink-0 text-[14px] font-semibold">
                  {formatCurrency(safeDailyLimit, currency)}
                </span>
              </div>
              {isCurrentMonth && (
                <p className="mt-1 text-[11px] text-primary-foreground/60">
                  {t('budgets.daysLeft', { count: formatNumber(daysLeft) })}
                </p>
              )}
            </>
          )}
        </div>
      </section>

      {/* Interactive charts */}
      <div className="grid w-full min-w-0 max-w-full gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
          <div className="flex min-w-0 items-center gap-2">
            <PieChartIcon className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.9} />
            <h2 className="min-w-0 truncate text-[15px] font-semibold text-foreground">
              {t('budgets.donutTitle')}
            </h2>
          </div>
          <div className="mt-3">
            <DonutChart items={totals} currency={currency} />
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
          <div className="flex min-w-0 items-center gap-2">
            <BarChart3Icon className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.9} />
            <h2 className="min-w-0 truncate text-[15px] font-semibold text-foreground">
              {t('budgets.barTitle')}
            </h2>
          </div>
          <div className="mt-3">
            <BudgetBarChart items={chartItems} />
          </div>
        </section>
      </div>


      {/* Category cards */}
      <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-[15px] font-semibold text-foreground">
            {t('budgets.expenseCategories')}
          </h2>
          <Button
            variant="outline"
            onClick={() => setAddOpen(true)}
            className="h-9 shrink-0 gap-1.5 rounded-lg px-3 text-[12px] font-medium"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            {t('budgets.newCategory')}
          </Button>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {totals.map((item) => {
            const category = item.category;
            const Icon = categoryIcon(category.icon);
            const budget = category.budget ?? 0;
            const hasBudget = budget > 0;
            const ratio = hasBudget ? item.total / budget : null;
            const tone = ratio === null ? 'safe' : percentileTone(ratio);
            const barColor =
              tone === 'over'
                ? 'hsl(var(--expense))'
                : tone === 'warn'
                  ? 'hsl(var(--warn))'
                  : 'hsl(var(--primary))';
            const badge = !hasBudget
              ? { label: t('budgets.noCap'), cls: 'bg-secondary text-muted-foreground' }
              : tone === 'over'
                ? { label: t('budgets.badgeOver'), cls: 'bg-destructive/12 text-destructive' }
                : tone === 'warn'
                  ? {
                      label: t('budgets.badgeNear'),
                      cls: 'bg-[hsl(var(--warn))]/15 text-[hsl(var(--warn))]',
                    }
                  : {
                      label: t('budgets.badgeWithin'),
                      cls: 'bg-[hsl(var(--income))]/12 text-[hsl(var(--income))]',
                    };

            return (
              <div
                key={category.id}
                className="min-w-0 rounded-2xl border border-border bg-background/40 p-3.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
                    style={{ backgroundColor: `${category.color}14`, color: category.color }}
                    aria-hidden
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.8} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium text-foreground">
                      {getCategoryDisplayName(category)}
                    </p>
                    <p className="num mt-0.5 truncate text-[11.5px] text-muted-foreground">
                      {hasBudget
                        ? t('budgets.spentOfBudget', {
                            spent: formatCurrency(item.total, currency),
                            budget: formatCurrency(budget, currency),
                          })
                        : t('budgets.spentNoCap', { spent: formatCurrency(item.total, currency) })}
                    </p>
                  </div>

                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
                      badge.cls,
                    )}
                  >
                    {badge.label}
                  </span>
                </div>

                {hasBudget && (
                  <>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{
                          width: `${Math.min((ratio ?? 0) * 100, 100)}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                    <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2 text-[11px]">
                      <span
                        className={cn(
                          'num shrink-0',
                          tone === 'over'
                            ? 'text-destructive'
                            : tone === 'warn'
                              ? 'text-[hsl(var(--warn))]'
                              : 'text-muted-foreground',
                        )}
                      >
                        {tone === 'over'
                          ? t('budgets.overCap', {
                              amount: formatCurrency(item.total - budget, currency),
                            })
                          : t('budgets.usedPercent', { percent: percent(ratio ?? 0) })}
                      </span>
                      <span className="num min-w-0 truncate text-muted-foreground">
                        {t('transactions.remaining')}:{' '}
                        {formatCurrency(Math.max(budget - item.total, 0), currency)}
                      </span>
                    </div>
                  </>
                )}

                <div className="mt-2.5 flex min-w-0 items-center gap-2">
                  <div className="min-w-0 flex-1">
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
                    aria-label={t('budgets.deleteCategoryAria', {
                      name: getCategoryDisplayName(category),
                    })}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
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

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[10.5px] font-medium uppercase tracking-wide text-primary-foreground/55">
        {label}
      </p>
      <p className="num mt-1 truncate text-[15px] font-semibold md:text-[17px]">{value}</p>
    </div>
  );
}

/** Responsive SVG donut showing the share of each expense category. */
function DonutChart({ items, currency }: { items: CategoryTotal[]; currency: CurrencyCode }) {
  const { t, formatCurrency, formatNumber } = useI18n();
  const rows = items.filter((item) => item.total > 0).slice(0, 8);
  const total = rows.reduce((sum, item) => sum + item.total, 0);

  if (total <= 0) {
    return (
      <p className="py-10 text-center text-[13px] text-muted-foreground">{t('budgets.noData')}</p>
    );
  }

  const size = 160;
  const stroke = 22;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="hsl(var(--secondary))"
            strokeWidth={stroke}
          />
          {rows.map((item) => {
            const len = (item.total / total) * circumference;
            const node = (
              <circle
                key={item.category.id}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={item.category.color}
                strokeWidth={stroke}
                strokeDasharray={`${len} ${circumference - len}`}
                strokeDashoffset={-offset}
              />
            );
            offset += len;
            return node;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="text-center">
            <p className="text-[10.5px] text-muted-foreground">{t('budgets.spent')}</p>
            <p className="num text-[15px] font-semibold text-foreground">
              {formatCurrency(total, currency)}
            </p>
          </div>
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {rows.map((item) => (
          <li key={item.category.id} className="flex min-w-0 items-center gap-2 text-[12px]">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: item.category.color }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate text-foreground">
              {getCategoryDisplayName(item.category)}
            </span>
            <span className="num shrink-0 text-muted-foreground">
              {formatNumber(item.total / total, { style: 'percent', maximumFractionDigits: 0 })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Responsive grouped bar chart comparing planned budget vs actual spending. */
function BudgetBarChart({ items }: { items: CategoryTotal[] }) {
  const { t } = useI18n();

  if (items.length === 0) {
    return (
      <p className="py-10 text-center text-[13px] text-muted-foreground">{t('budgets.noData')}</p>
    );
  }

  const chartH = 150;
  const labelH = 48;
  const groupW = 56;
  const barW = 15;
  const gap = 5;
  const padX = 8;
  const width = items.length * groupW + padX * 2;
  const height = chartH + labelH;
  const max = Math.max(...items.map((item) => Math.max(item.category.budget ?? 0, item.total)), 1);
  const ticks = [0, 0.5, 1];

  return (
    <div className="w-full min-w-0">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img">
        {ticks.map((tick) => {
          const y = 8 + chartH - tick * chartH;
          return (
            <line
              key={tick}
              x1={0}
              x2={width}
              y1={y}
              y2={y}
              stroke="hsl(var(--border))"
              strokeWidth={1}
              strokeDasharray={tick === 0 ? '0' : '3 4'}
            />
          );
        })}
        <g transform="translate(0 8)">
          {items.map((item, index) => {
            const budget = item.category.budget ?? 0;
            const actual = item.total;
            const tone =
              budget > 0 ? percentileTone(actual / budget) : actual > 0 ? 'over' : 'safe';
            const actualColor =
              tone === 'over'
                ? 'hsl(var(--expense))'
                : tone === 'warn'
                  ? 'hsl(var(--warn))'
                  : 'hsl(var(--primary))';
            const groupLeft = padX + index * groupW;
            const bx = groupLeft + (groupW - (barW * 2 + gap)) / 2;
            const budgetH = Math.max((budget / max) * chartH, budget > 0 ? 2 : 0);
            const actualH = Math.max((actual / max) * chartH, actual > 0 ? 2 : 0);
            const cx = groupLeft + groupW / 2;
            const label = getCategoryDisplayName(item.category);
            const short = label.length > 8 ? `${label.slice(0, 8)}…` : label;
            return (
              <g key={item.category.id}>
                <rect
                  x={bx}
                  y={chartH - budgetH}
                  width={barW}
                  height={budgetH}
                  rx={3}
                  fill="hsl(var(--primary) / 0.3)"
                />
                <rect
                  x={bx + barW + gap}
                  y={chartH - actualH}
                  width={barW}
                  height={actualH}
                  rx={3}
                  fill={actualColor}
                >
                  <title>{label}</title>
                </rect>
                <text
                  x={cx}
                  y={chartH + 26}
                  textAnchor="end"
                  fontSize={10}
                  fill="hsl(var(--muted-foreground))"
                  transform={`rotate(-40 ${cx} ${chartH + 26})`}
                >
                  {short}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-sm"
            style={{ backgroundColor: 'hsl(var(--primary) / 0.3)' }}
            aria-hidden
          />
          {t('budgets.chartPlanned')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[hsl(var(--primary))]" aria-hidden />
          {t('budgets.badgeWithin')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[hsl(var(--warn))]" aria-hidden />
          {t('budgets.badgeNear')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[hsl(var(--expense))]" aria-hidden />
          {t('budgets.badgeOver')}
        </span>
      </div>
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