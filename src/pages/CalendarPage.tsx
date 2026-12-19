import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLedger } from '@/state/LedgerContext';
import { useI18n } from '@/i18n';
import { useReminders } from '@/useReminders';
import { monthlyDuesForecast, type ForecastItem } from '@/lib/calc';
import { monthKeyOf, daysInMonth, monthLabel, shiftMonth, getCategoryDisplayName } from '@/lib/ledger';

export default function CalendarPage() {
  const { data, updateSettings } = useLedger();
  const { dir, t, formatCurrency, formatDate, formatNumber } = useI18n();
  const label = (ar: string, en: string) => (dir === 'rtl' ? ar : en);
  const { today, items, budgets, days } = useReminders(data);
  const [month, setMonth] = useState<string | null>(null);
  const key = month ?? monthKeyOf(today);
  const [selected, select] = useState('');
  function go(next: string | null) {
    setMonth(next);
    select('');
  }
  const entries = useMemo(
    () =>
      monthlyDuesForecast(data, 1, key)[0]
        .items.filter((i) => i.type === 'expense')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [key, data],
  );
  const visible = entries.filter((i) => !selected || i.date === selected);
  const offset = new Date(key + '-01T12:00:00').getDay();
  const money = (n: number) => formatCurrency(n, data.settings.currency);
  const row = (i: ForecastItem) => {
    const late = i.date < today && (i.source === 'bill' || i.source === 'commitment');
    const path = {
      bill: '/bills?month=' + monthKeyOf(i.date),
      commitment: '/commitments',
      scheduled: '/transactions',
      credit: '/accounts',
      recurring: '/recurring',
    }[i.source];
    return (
      <Link
        to={path}
        key={i.id + i.date}
        className="flex flex-wrap items-center justify-between gap-2 border-b py-3 text-sm last:border-0 hover:text-primary"
      >
        <div className="min-w-0 break-words">
          <strong>
            {i.title || getCategoryDisplayName(data.categories.find((c) => c.id === i.categoryId))}
          </strong>
          <p className={late ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
            {late ? label('متأخر · ', 'Overdue · ') : i.date === today ? t('common.today') + ' · ' : ''}
            {formatDate(new Date(i.date + 'T12:00:00'), {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
        </div>
        <bdi className="font-semibold tabular-nums">{money(i.amount)}</bdi>
      </Link>
    );
  };
  const empty = (
    <p className="py-5 text-center text-sm text-muted-foreground">
      {label('لا توجد استحقاقات في هذه الفترة', 'No dues in this period')}
    </p>
  );
  return (
    <div className="space-y-4">
      <header className="finance-hero rounded-3xl p-5 text-white">
        <h1 className="text-xl font-bold">{t('calendar.title')}</h1>
        <p className="mt-5 text-sm opacity-90">
          {label('إجمالي المصروفات المتوقعة', 'Expected expenses')} · {selected || monthLabel(key)}
        </p>
        <bdi className="text-2xl font-bold">{money(visible.reduce((sum, i) => sum + i.amount, 0))}</bdi>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="min-w-0 rounded-3xl border bg-card p-3 sm:p-5">
          <div className="flex items-center justify-between font-semibold">
            <button
              className="p-2 rtl:rotate-180"
              aria-label={t('dashboard.prevMonthAria')}
              onClick={() => go(shiftMonth(key, -1))}
            >
              <ChevronLeft />
            </button>
            {monthLabel(key)}
            <button
              className="p-2 rtl:rotate-180"
              aria-label={t('dashboard.nextMonthAria')}
              onClick={() => go(shiftMonth(key, 1))}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="my-3 grid grid-cols-7 gap-1 text-center text-sm">
            {Array.from({ length: 7 }, (_, n) => (
              <span key={n} className="text-muted-foreground">
                {formatDate(new Date(2024, 0, 7 + n), { weekday: 'narrow' })}
              </span>
            ))}
            {Array.from({ length: offset }, (_, n) => (
              <span key={n} />
            ))}
            {Array.from({ length: daysInMonth(key) }, (_, n) => {
              const date = key + '-' + String(n + 1).padStart(2, '0');
              const count = entries.filter((i) => i.date === date).length;
              return (
                <button
                  key={date}
                  aria-label={date + ' · ' + count}
                  aria-pressed={selected === date}
                  onClick={() => select(selected === date ? '' : date)}
                  className={
                    'relative h-11 rounded-xl hover:ring-1 ' +
                    (selected === date
                      ? 'bg-primary text-primary-foreground'
                      : date === today
                        ? 'ring-1 ring-primary'
                        : count
                          ? 'bg-secondary text-primary'
                          : '')
                  }
                >
                  {formatNumber(n + 1)}
                  {count > 0 && (
                    <span className="absolute inset-x-0 bottom-1 mx-auto size-1.5 rounded-full bg-current" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex justify-between text-sm font-semibold text-primary">
            <button onClick={() => go(null)}>{t('common.today')}</button>
            <button onClick={() => select('')}>{label('كل الشهر', 'Full month')}</button>
          </div>
          {visible.length ? visible.map(row) : empty}
        </section>
        <section className="min-w-0 rounded-3xl border bg-card p-5">
          <h2 className="flex items-center gap-2 font-bold">
            <BellRing className="text-primary" size={19} />
            {label('تنبيهات الاستحقاق', 'Due reminders')}
          </h2>
          <label className="my-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            {label('التذكير قبل الموعد بالأيام', 'Days in advance')}
            <select
              className="rounded-lg bg-secondary px-3 py-2"
              value={days}
              onChange={(e) => updateSettings({ calendarLeadDays: Number(e.target.value) })}
            >
              {[0, 1, 3, 7, 14].map((d) => (
                <option key={d} value={d}>
                  {d ? formatNumber(d) : t('common.today')}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-muted-foreground">
            {label(
              'تشمل التنبيهات الفواتير الدورية المتأخرة لهذا الشهر وأقدم قسط سابق غير مسدد لكل التزام.',
              'Includes overdue recurring bills this month and the oldest unpaid prior instalment per commitment.',
            )}
          </p>
          {items.length ? items.map(row) : empty}
          {budgets.length > 0 && (
            <h2 className="mt-6 font-bold">{label('ميزانيات الشهر الحالي', 'Current month budgets')}</h2>
          )}
          {budgets.map(({ category, budgetRatio, total }) => (
            <Link key={category.id} to="/budgets" className="mt-4 block text-sm">
              <div className="flex flex-wrap justify-between">
                <strong>{getCategoryDisplayName(category)}</strong>
                <bdi>
                  {money(total)} / {money(category.budget!)}
                </bdi>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
                <div
                  className={budgetRatio! >= 1 ? 'h-full bg-destructive' : 'h-full bg-amber-500'}
                  style={{ width: Math.min(100, budgetRatio! * 100) + '%' }}
                />
              </div>
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
