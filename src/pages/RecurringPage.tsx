import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Pause, Play, Plus, Repeat, Trash2 } from 'lucide-react';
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
import { categoryIcon } from '@/lib/icons';
import { useI18n, type MessageKey } from '@/i18n';
import {
  nextOccurrence,
  ruleOccurrenceDates,
  upcomingRecurring,
} from '@/lib/recurring';
import { recurringForecast, recurringMonthlyCommitment } from '@/lib/calc';
import { RecurringForecast } from '@/components/RecurringForecast';
import { resolveAmount } from '@/lib/mathEval';
import {
  CURRENCIES,
  getAccountDisplayName,
  getCategoryDisplayName,
  monthKeyOf,
  todayIso,
  type RecurringRule,
  type TxType,
} from '@/lib/ledger';

const INTERVAL_OPTIONS: { value: number; key: MessageKey }[] = [
  { value: 1, key: 'recurring.interval.monthly' },
  { value: 2, key: 'recurring.interval.every2' },
  { value: 3, key: 'recurring.interval.every3' },
  { value: 6, key: 'recurring.interval.every6' },
  { value: 12, key: 'recurring.interval.yearly' },
];

export default function RecurringPage() {
  const { t, formatCurrency, formatNumber, formatDate } = useI18n();
  const { data, addRule, updateRule, deleteRule } = useLedger();
  const currency = data.settings.currency;

  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringRule | null>(null);
  const [pendingDelete, setPendingDelete] = useState<RecurringRule | null>(null);

  const commitment = useMemo(() => recurringMonthlyCommitment(data.recurring), [data.recurring]);
  const upcoming = useMemo(() => upcomingRecurring(data.recurring, 30), [data.recurring]);
  const forecast = useMemo(() => recurringForecast(data.recurring, 6), [data.recurring]);
  const categoryById = useMemo(
    () => new Map(data.categories.map((category) => [category.id, category])),
    [data.categories],
  );

  const rules = useMemo(
    () =>
      [...data.recurring].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        const aNext = nextOccurrence(a) ?? '9999-12-31';
        const bNext = nextOccurrence(b) ?? '9999-12-31';
        return aNext.localeCompare(bNext);
      }),
    [data.recurring],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-foreground md:text-[26px]">
            {t('recurring.title')}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">{t('recurring.subtitle')}</p>
          <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-primary">
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            {t('recurring.addHint')}
          </p>
        </div>
        <Button
          onClick={() => setAddOpen(true)}
          className="h-10 gap-1.5 rounded-xl px-3 text-[13px] font-semibold"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          {t('recurring.addButton')}
        </Button>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-primary p-4 text-primary-foreground">
          <p className="flex items-center gap-1.5 text-[12px] text-primary-foreground/70">
            <Repeat className="h-3.5 w-3.5" strokeWidth={2} />
            {t('recurring.fixedCommitment')}
          </p>
          <p className="num mt-1.5 text-[21px] font-semibold">
            {formatCurrency(commitment, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[12px] text-muted-foreground">{t('recurring.activeRules')}</p>
          <p className="num mt-1.5 text-[21px] font-semibold text-foreground">
            {formatNumber(data.recurring.filter((rule) => rule.active).length)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[12px] text-muted-foreground">{t('recurring.due30')}</p>
          <p className="num mt-1.5 text-[21px] font-semibold text-foreground">
            {formatNumber(upcoming.length)}
          </p>
        </div>
      </section>

      {upcoming.length > 0 && (
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="text-[14px] font-semibold text-foreground">{t('recurring.upcoming')}</h2>
          <ul className="mt-2 space-y-2">
            {upcoming.slice(0, 4).map(({ rule, date }) => {
              const category = categoryById.get(rule.categoryId);
              const Icon = categoryIcon(category?.icon ?? 'dots');
              return (
                <li key={`${rule.id}_${date}`} className="flex items-center gap-2.5">
                  <span
                    className="grid h-8 w-8 place-items-center rounded-lg"
                    style={{
                      backgroundColor: `${category?.color ?? '#6B7A75'}14`,
                      color: category?.color ?? '#6B7A75',
                    }}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                    {rule.note || getCategoryDisplayName(category, 'common.uncategorized')}
                  </span>
                  <span className="num text-[11.5px] text-muted-foreground">
                    {formatDate(new Date(`${date}T12:00:00`), { day: 'numeric', month: 'short' })}
                  </span>
                  <span className="num text-[13px] font-semibold text-foreground">
                    {formatCurrency(rule.amount, currency)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <RecurringForecast months={forecast} currency={currency} categoryById={categoryById} />

      {rules.length === 0 ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card px-5 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary">
            <Repeat className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <p className="text-[14px] font-medium text-foreground">{t('recurring.noRulesTitle')}</p>
          <p className="max-w-sm text-[13px] leading-6 text-muted-foreground">
            {t('recurring.noRulesDesc')}
          </p>
          <Button
            onClick={() => setAddOpen(true)}
            className="mt-1 h-10 gap-1.5 rounded-xl px-4 text-[13px] font-semibold"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            {t('recurring.addFirst')}
          </Button>
        </section>
      ) : (
        <section className="rounded-2xl border border-border bg-card">
          <ul className="divide-y divide-border">
            {rules.map((rule) => {
              const category = categoryById.get(rule.categoryId);
              const Icon = categoryIcon(category?.icon ?? 'dots');
              const next = nextOccurrence(rule);
              const occurrences = ruleOccurrenceDates(rule).length;
              const finished = rule.occurrences !== null && occurrences >= rule.occurrences;

              return (
                <li key={rule.id} className="flex items-start gap-3 p-4">
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                    style={{
                      backgroundColor: `${category?.color ?? '#6B7A75'}14`,
                      color: category?.color ?? '#6B7A75',
                    }}
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[14px] font-medium text-foreground">
                        {rule.note || getCategoryDisplayName(category, 'common.recurringExpense')}
                      </p>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10.5px] font-medium',
                          rule.active && !finished
                            ? 'bg-[hsl(var(--income))]/10 text-[hsl(var(--income))]'
                            : 'bg-secondary text-muted-foreground',
                        )}
                      >
                        {finished
                          ? t('recurring.statusFinished')
                          : rule.active
                            ? t('recurring.statusActive')
                            : t('recurring.statusPaused')}
                      </span>
                    </div>
                    <p className="num mt-0.5 text-[11.5px] text-muted-foreground">
                      {t(
                        INTERVAL_OPTIONS.find((option) => option.value === rule.intervalMonths)
                          ?.key ?? 'recurring.interval.everyN',
                        { count: rule.intervalMonths },
                      )}
                      {' · '}
                      {t('recurring.dayLabel', { day: rule.dayOfMonth })}
                      {' · '}
                      {rule.occurrences
                        ? t('recurring.limitTimes', { count: rule.occurrences })
                        : t('recurring.noLimit')}
                    </p>
                    {next && (
                      <p className="mt-1 flex items-center gap-1 text-[11.5px] text-primary">
                        <CalendarClock className="h-3 w-3" strokeWidth={1.9} />
                        {t('recurring.nextOn', {
                          date: formatDate(new Date(`${next}T12:00:00`), {
                            day: 'numeric',
                            month: 'short',
                          }),
                        })}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      dir="ltr"
                      style={{ unicodeBidi: 'isolate' }}
                      className={cn(
                        'num text-[14px] font-semibold',
                        rule.type === 'income' ? 'text-[hsl(var(--income))]' : 'text-foreground',
                      )}
                    >
                      {rule.type === 'income' ? '+' : '−'}
                      {formatCurrency(rule.amount, currency)}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => updateRule(rule.id, { active: !rule.active })}
                        aria-label={
                          rule.active ? t('recurring.pauseRule') : t('recurring.resumeRule')
                        }
                        className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {rule.active ? (
                          <Pause className="h-3.5 w-3.5" strokeWidth={1.9} />
                        ) : (
                          <Play className="h-3.5 w-3.5" strokeWidth={1.9} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(rule)}
                        className="rounded-lg px-2 py-1 text-[11.5px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {t('common.edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(rule)}
                        aria-label={t('recurring.deleteRule')}
                        className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <RecurringDialog
        open={addOpen || Boolean(editing)}
        rule={editing}
        onOpenChange={(open) => {
          if (!open) {
            setAddOpen(false);
            setEditing(null);
          }
        }}
        onSubmit={(input) => {
          if (editing) {
            updateRule(editing.id, input);
            toast.success(t('recurring.updated'));
          } else {
            addRule(input);
            toast.success(t('recurring.added'));
          }
          setAddOpen(false);
          setEditing(null);
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t('recurring.deleteTitle')}
        description={t('recurring.deleteDesc')}
        onConfirm={() => {
          if (pendingDelete) deleteRule(pendingDelete.id);
          setPendingDelete(null);
          toast.success(t('recurring.deleted'));
        }}
      />
    </div>
  );
}

type RuleForm = Omit<RecurringRule, 'id'>;

function RecurringDialog({
  open,
  rule,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  rule: RecurringRule | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: RuleForm) => void;
}) {
  const { t, formatDate } = useI18n();
  const { data } = useLedger();
  const [type, setType] = useState<TxType>(rule?.type ?? 'expense');
  const [note, setNote] = useState(rule?.note ?? '');
  const [amount, setAmount] = useState(rule ? String(rule.amount) : '');
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? '');
  const [accountId, setAccountId] = useState(rule?.accountId ?? data.accounts[0]?.id ?? '');
  const [interval, setInterval] = useState(rule?.intervalMonths ?? 1);
  const [day, setDay] = useState(rule?.dayOfMonth ?? 1);
  const [startMonth, setStartMonth] = useState(rule?.startMonth ?? monthKeyOf(todayIso()));
  const [limited, setLimited] = useState(rule?.occurrences !== null && rule?.occurrences !== undefined);
  const [occurrences, setOccurrences] = useState(rule?.occurrences ? String(rule.occurrences) : '12');
  const [error, setError] = useState('');

  const categories = data.categories.filter((category) => category.type === type);
  const activeCategoryId = categories.some((category) => category.id === categoryId)
    ? categoryId
    : (categories[0]?.id ?? '');

  const [initialised, setInitialised] = useState(false);

  useEffect(() => {
    if (!open || rule || initialised) return;
    setInitialised(true);
    setCategoryId(categories[0]?.id ?? '');
    setAccountId(data.accounts[0]?.id ?? '');
  }, [open, rule, initialised, categories, data.accounts]);

  const submit = () => {
    const parsed = resolveAmount(amount);
    if (parsed <= 0) {
      setError(t('common.enterPositiveAmount'));
      return;
    }
    if (!activeCategoryId) {
      setError(t('recurring.chooseCategory'));
      return;
    }
    onSubmit({
      type,
      amount: parsed,
      categoryId: activeCategoryId,
      accountId: accountId || data.accounts[0]?.id || '',
      note: note.trim(),
      intervalMonths: interval,
      dayOfMonth: Math.min(Math.max(day, 1), 28),
      startMonth,
      occurrences: limited ? Math.max(Number.parseInt(occurrences, 10) || 1, 1) : null,
      active: true,
    });
    setError('');
    setInitialised(false);
  };

  const startMonthLabel = (() => {
    const [year, month] = startMonth.split('-').map(Number);
    return formatDate(new Date(year, month - 1, 1), { month: 'long', year: 'numeric' });
  })();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setError('');
          setInitialised(false);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[92vh] w-[calc(100vw-24px)] max-w-lg overflow-y-auto rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle className="text-lg font-semibold">
            {rule ? t('recurring.editTitle') : t('recurring.newTitle')}
          </DialogTitle>
          <DialogDescription className="text-[13px]">
            {t('recurring.dialogDesc')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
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
                {value === 'expense' ? t('common.expense') : t('common.income')}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rec-note" className="text-[13px] text-muted-foreground">
                {t('recurring.noteLabel')}
              </Label>
              <Input
                id="rec-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('recurring.notePlaceholder')}
                className="h-11 rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rec-amount" className="text-[13px] text-muted-foreground">
                {t('recurring.amountLabel')}
              </Label>
              <AmountInput
                id="rec-amount"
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
          {error && <p className="text-[13px] text-destructive">{error}</p>}

          <div className="space-y-2">
            <span className="block text-[13px] text-muted-foreground">
              {t('recurring.categoryLabel')}
            </span>
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setCategoryId(category.id)}
                  aria-pressed={activeCategoryId === category.id}
                  className={cn(
                    'h-9 rounded-full border px-3 text-[12.5px] font-medium transition-colors',
                    activeCategoryId === category.id
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-foreground hover:bg-secondary',
                  )}
                >
                  {getCategoryDisplayName(category)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rec-interval" className="text-[13px] text-muted-foreground">
                {t('recurring.intervalLabel')}
              </Label>
              <select
                id="rec-interval"
                value={interval}
                onChange={(event) => setInterval(Number(event.target.value))}
                className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
              >
                {INTERVAL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {t(option.key, { count: option.value })}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="rec-day" className="text-[13px] text-muted-foreground">
                {t('recurring.dueDayLabel')}
              </Label>
              <Input
                id="rec-day"
                inputMode="numeric"
                value={String(day)}
                onChange={(event) => {
                  const next = Number.parseInt(event.target.value.replace(/\D/g, ''), 10);
                  setDay(Number.isNaN(next) ? 1 : Math.min(Math.max(next, 1), 28));
                }}
                className="num h-11 rounded-xl"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rec-account" className="text-[13px] text-muted-foreground">
                {type === 'income' ? t('common.toWhichAccount') : t('common.fromWhichAccount')}
              </Label>
              <select
                id="rec-account"
                value={accountId}
                onChange={(event) => setAccountId(event.target.value)}
                className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
              >
                {data.accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {getAccountDisplayName(account)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="rec-start" className="text-[13px] text-muted-foreground">
                {t('recurring.startFrom')}
              </Label>
              <select
                id="rec-start"
                value={startMonth}
                onChange={(event) => setStartMonth(event.target.value)}
                className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
              >
                {Array.from({ length: 12 }, (_, index) => {
                  const d = new Date();
                  d.setMonth(d.getMonth() - index);
                  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                  return (
                    <option key={key} value={key}>
                      {formatDate(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1), {
                        month: 'long',
                        year: 'numeric',
                      })}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="rounded-xl bg-secondary px-3 py-3">
            <label className="flex items-start gap-2 text-[13px] text-foreground">
              <input
                type="checkbox"
                checked={limited}
                onChange={(event) => setLimited(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
              />
              {t('recurring.limitedCount')}
            </label>
            {limited && (
              <div className="mt-2 flex items-center gap-2">
                <Input
                  inputMode="numeric"
                  value={occurrences}
                  onChange={(event) => setOccurrences(event.target.value.replace(/\D/g, ''))}
                  aria-label={t('recurring.timesAria')}
                  className="num h-10 w-24 rounded-lg bg-card text-center"
                />
                <span className="text-[12px] text-muted-foreground">{t('recurring.timesOnly')}</span>
              </div>
            )}
            <p className="mt-2 text-[11.5px] leading-6 text-muted-foreground">
              {t('recurring.startHint', { month: startMonthLabel, day })}
            </p>
          </div>

          <div className="flex gap-2 pt-1">
            <Button onClick={submit} className="h-11 flex-1 rounded-xl text-sm font-semibold">
              {rule ? t('common.saveEdit') : t('recurring.saveRule')}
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

export { CURRENCIES };