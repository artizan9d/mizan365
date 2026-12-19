import { billRemaining, categoryTotals, debtDue, monthlyDuesForecast } from './calc';
import { monthKeyOf, toIso, type LedgerData } from './ledger';

export function reminders(data: LedgerData, today: string) {
  const key = monthKeyOf(today);
  const days = data.settings.calendarLeadDays ?? 3;
  const end = new Date(today + 'T12:00:00');
  end.setDate(end.getDate() + days);
  const until = toIso(end);
  const items = monthlyDuesForecast(data, monthKeyOf(until) === key ? 1 : 2, key)
    .flatMap((m) => m.items)
    .filter(
      (i) =>
        i.type === 'expense' &&
        i.date <= until &&
        (i.date >= today || i.source === 'bill' || i.source === 'commitment'),
    );
  // Older monthly bills lack a start date, so don't infer historical arrears.
  for (const bill of data.bills) {
    if (!bill.active || bill.frequency !== 'once' || !bill.dueDate || monthKeyOf(bill.dueDate) >= key)
      continue;
    const amount = billRemaining(bill, monthKeyOf(bill.dueDate));
    if (amount > 0)
      items.push({
        id: 'bill_' + bill.id,
        title: bill.name,
        amount,
        date: bill.dueDate,
        type: 'expense',
        categoryId: bill.categoryId,
        source: 'bill',
      });
  }
  for (const debt of data.debts) {
    const due = debtDue(debt);
    if (debt.direction === 'owed_by_me' && due && monthKeyOf(due.date) < key)
      items.push({
        ...due,
        id: 'debt_' + debt.id,
        title: debt.counterparty || debt.note,
        type: 'expense',
        categoryId: null,
        source: 'commitment',
      });
  }
  const budgets = categoryTotals(
    data.transactions,
    data.categories,
    key,
    'expense',
    data.accounts,
  ).filter(
    (r) =>
      r.category.budget !== null &&
      r.category.budget > 0 &&
      Math.round(r.total * 100) * 100 >= 85 * Math.round(r.category.budget * 100),
  );
  return { items: items.sort((a, b) => a.date.localeCompare(b.date)), budgets, days };
}
