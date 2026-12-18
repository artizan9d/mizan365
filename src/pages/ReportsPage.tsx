import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, ChartNoAxesCombined, Printer, Target, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useLedger } from '@/state/LedgerContext';
import { useI18n } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { createId, monthKeyOf, monthLabel, shiftMonth, todayIso, type SavingsGoal } from '@/lib/ledger';
import { annualReport, goalPlan, outlook, validGoal } from '@/lib/reports';
import { resolveAmount } from '@/lib/mathEval';

export default function ReportsPage() {
  const { data, updateSettings } = useLedger();
  const { dir, t, formatCurrency, formatNumber } = useI18n();
  const text = (ar: string, en: string) => (dir === 'rtl' ? ar : en);
  const current = monthKeyOf(todayIso());
  const [year, setYear] = useState(Number(current.slice(0, 4)));
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [removing, setRemoving] = useState<SavingsGoal | null>(null);
  const [busy, setBusy] = useState(false);
  const goals = data.settings.goals ?? [];
  const annual = useMemo(() => annualReport(data, year), [data, year]);
  const forecast = useMemo(() => outlook(data, current), [data, current]);
  const currency = data.settings.currency;
  const amount = (value: number) => formatCurrency(value, currency);
  const net = text('الصافي', 'Net');
  const titles = [text('الشهر', 'Month'), t('common.income'), t('common.expense'), net];
  const totals = [annual.income, annual.expense, annual.net];
  const scale = Math.max(1, ...annual.months.flatMap((m) => [m.income, m.expense]));
  const yearTotal = text('الإجمالي', 'Total');
  const pct = (n: number) => formatNumber(n, { style: 'percent', maximumFractionDigits: 1 });

  async function download() {
    setBusy(true);
    try {
      const { default: write } = await import('write-excel-file');
      const row = (label: string, values: number[]) => [
        { value: label },
        ...values.map((value) => ({ value, format: '#,##0.00' })),
      ];
      await write(
        [
          titles.map((value) => ({
            value,
            fontWeight: 'bold' as const,
            backgroundColor: '#113A45',
            color: '#FFFFFF',
          })),
          ...annual.months.map((m) => row(m.key, [m.income, m.expense, m.balance])),
          row(yearTotal, totals),
        ],
        {
          columns: titles.map(() => ({ width: 22 })),
          sheet: year + ' ' + currency,
          fileName: 'Mizan365-' + year + '-' + currency + '.xlsx',
        },
      );
    } catch {
      toast.error(t('common.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="report space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('reports.insights')}</h1>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" asChild>
            <Link to="/statement">{t('reports.title')}</Link>
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer size={16} />
            PDF
          </Button>
          <Button disabled={busy} onClick={download}>
            <ArrowDownToLine size={16} />
            Excel
          </Button>
        </div>
      </div>
      <section className="finance-hero rounded-3xl p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <ChartNoAxesCombined className="text-teal-200" />
            {text('التقرير السنوي', 'Annual report')} · {year} · {currency}
          </h2>
          <div className="flex gap-2 print:hidden">
            {[-1, 1].map((delta) => (
              <button
                key={delta}
                disabled={year + delta < 1000 || year + delta > 9999}
                className="rounded-lg bg-white/15 px-3 py-2 text-sm hover:bg-white/25"
                onClick={() => setYear(year + delta)}
              >
                {year + delta}
              </button>
            ))}
          </div>
        </div>
        <div className="my-5 grid gap-4 sm:grid-cols-3">
          {totals.map((n, i) => (
            <div key={i} className="min-w-0 rounded-2xl bg-white/10 p-4">
              <p className="text-sm text-teal-100">{titles[i + 1]}</p>
              <p className="num mt-1 break-words text-2xl font-semibold">{amount(n)}</p>
            </div>
          ))}
        </div>
        <p className="text-sm">
          {text('معدل الادخار من الدخل', 'Savings rate')} ·{' '}
          {annual.rate === null ? '—' : pct(annual.rate)}
        </p>
        <p className="mt-2 text-xs leading-6 text-white/80">
          {text(
            'حسب الحركات المسجلة للسنة المختارة، بما فيها المؤرخة مستقبلاً. تستبعد التحويلات والحسابات المستبعدة.',
            'Based on entries dated within the year, including future entries. Transfers and excluded accounts are omitted.',
          )}
        </p>
      </section>
      <section className="overflow-x-auto rounded-2xl border bg-card p-3 sm:p-5">
        <table className="w-full whitespace-nowrap text-start text-sm">
          <thead>
            <tr>
              {titles.map((label) => (
                <th className="p-2 text-start text-muted-foreground" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {annual.months.map((m) => (
              <tr key={m.key} className="border-t hover:bg-muted/50">
                <th className="p-2 text-start font-medium">{monthLabel(m.key)}</th>
                {[m.income, m.expense, m.balance].map((n, i) => (
                  <td key={i} className="num min-w-24 p-2 text-start">
                    {formatNumber(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    {i < 2 && (
                      <div className="mt-1 h-1 rounded-full bg-muted">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: (100 * n) / scale + '%',
                            background: i ? 'hsl(var(--expense))' : 'hsl(var(--income))',
                          }}
                        />
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="grid gap-4 lg:grid-cols-2 print:hidden">
        <section className="space-y-4 rounded-2xl border bg-card p-5">
          <h2 className="font-semibold">
            {text('مؤشرات السيولة الحالية', 'Current liquidity indicators')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {text('تغطية السيولة لمتوسط المصروف الشهري', 'Months of expenses covered')}
          </p>
          <p className="num text-3xl font-bold text-primary">
            {forecast.coverage === null
              ? '—'
              : formatNumber(forecast.coverage, { maximumFractionDigits: 1 }) + ' ' + text('شهر', 'mo')}
          </p>
          <p className="text-sm">
            {text('متوسط المصروف', 'Average expenses')} ·{' '}
            {forecast.historyCount ? amount(forecast.averageExpense) : '—'}
          </p>
          <p className="text-sm">
            {text('متوسط الدخل', 'Average income')} ·{' '}
            {forecast.historyCount ? amount(forecast.averageIncome) : '—'}
          </p>
          <p className="text-xs leading-6 text-muted-foreground">
            {text(
              'نعتمد الأشهر ذات الحركات من آخر ثلاثة أشهر مكتملة. عدد الأشهر المحتسبة',
              'Active months in the last three complete months',
            )}{' '}
            · {forecast.historyCount}
          </p>
        </section>
        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="font-semibold">
            {text(
              'الاستحقاقات المتوقعة للأشهر الثلاثة المقبلة',
              'Upcoming payments for the next three months',
            )}
          </h2>
          {forecast.upcoming.map((m) => (
            <details key={m.key} className="rounded-xl bg-muted/60 p-3 text-sm">
              <summary className="cursor-pointer">
                {monthLabel(m.key)} · <strong>{amount(m.expense)}</strong>
              </summary>
              {m.items
                .filter((item) => item.type === 'expense')
                .map((item) => (
                  <p key={item.id} className="mt-3 border-t pt-2">
                    {item.date} · {item.title || t('common.expense')} · {amount(item.amount)}
                  </p>
                ))}
              {!m.expense && <p className="mt-2">{t('bills.emptyDueTitle')}</p>}
            </details>
          ))}
          <p className="text-xs leading-6 text-muted-foreground">
            {text(
              'تشمل الاستحقاقات المسجّلة فقط. اضغط على الشهر لرؤية التفاصيل.',
              'Only recorded obligations are included. Select a month for details.',
            )}
          </p>
        </section>
      </div>
      <section className="space-y-4 rounded-2xl border bg-card p-5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <Target size={19} />
            {text('أهداف الادخار', 'Savings goals')}
          </h2>
          <Button
            onClick={() =>
              setEditing({
                id: createId('goal'),
                name: '',
                saved: 0,
                target: 0,
                deadline: shiftMonth(current, 11),
              })
            }
          >
            <Plus size={16} />
            {text('هدف جديد', 'New goal')}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          {text(
            'حدّث المبلغ المدّخر يدويًا. لا يغيّر ذلك رصيد الحسابات. يشمل القسط المقترح الشهر الحالي وشهر الهدف.',
            'Update savings manually. Account balances stay unchanged. The plan includes this month and the target month.',
          )}
        </p>
        {goals.map((goal) => {
          const plan = goalPlan(goal, current);
          return (
            <article key={goal.id} className="space-y-3 rounded-xl border p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <strong className="break-all">{goal.name}</strong>
                <span>{monthLabel(goal.deadline)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary" style={{ width: plan.progress + '%' }} />
              </div>
              <p className="text-sm">
                {amount(goal.saved)} / {amount(goal.target)} · {pct(plan.progress / 100)}
              </p>
              <p className="text-sm text-primary">
                {!plan.remaining
                  ? text('اكتمل الهدف', 'Goal reached')
                  : plan.monthly === null
                    ? text('انتهى الموعد، حدّث الهدف', 'Deadline passed. Update goal')
                    : text('المطلوب شهريًا', 'Monthly savings needed') + ' · ' + amount(plan.monthly)}
              </p>
              <Button variant="secondary" onClick={() => setEditing(goal)}>
                {t('common.edit')}
              </Button>
              <Button variant="ghost" onClick={() => setRemoving(goal)}>
                {t('common.delete')}
              </Button>
            </article>
          );
        })}
      </section>
      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        {editing && (
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogTitle>{text('هدف الادخار', 'Savings goal')}</DialogTitle>
            <DialogDescription>
              {text('أدخل الهدف والمبلغ المتوفر حاليًا', 'Enter your target and current savings')} ·{' '}
              {currency}
            </DialogDescription>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                const fields = new FormData(event.currentTarget);
                const goal = {
                  id: editing.id,
                  name: String(fields.get('name')).trim(),
                  target: resolveAmount(String(fields.get('target'))),
                  saved: resolveAmount(String(fields.get('saved'))),
                  deadline: String(fields.get('deadline')),
                };
                if (!validGoal(goal)) return toast.error(t('common.enterPositiveAmount'));
                updateSettings({ goals: [...goals.filter((g) => g.id !== goal.id), goal] });
                setEditing(null);
              }}
            >
              <label className="block">
                {text('اسم الهدف', 'Goal name')}
                <Input name="name" required maxLength={65} defaultValue={editing.name} />
              </label>
              <label className="block">
                {text('المبلغ المستهدف', 'Target amount')}
                <Input
                  name="target"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  defaultValue={editing.target || ''}
                />
              </label>
              <label className="block">
                {text('المبلغ المدّخر', 'Saved amount')}
                <Input
                  name="saved"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={editing.saved}
                />
              </label>
              <label className="block">
                {text('شهر الهدف', 'Target month')}
                <Input name="deadline" type="month" required defaultValue={editing.deadline} />
              </label>
              <Button type="submit" className="w-full">
                {text('حفظ الهدف', 'Save goal')}
              </Button>
            </form>
          </DialogContent>
        )}
      </Dialog>
      <ConfirmDeleteDialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={text('حذف الهدف؟', 'Delete goal?')}
        description={removing?.name ?? ''}
        onConfirm={() => {
          updateSettings({ goals: goals.filter((g) => g.id !== removing?.id) });
          setRemoving(null);
        }}
      />
    </div>
  );
}
