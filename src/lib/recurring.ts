import {
  createId,
  daysInMonth,
  monthDiff,
  monthKeyOf,
  shiftMonth,
  todayIso,
  type LedgerData,
  type RecurringRule,
  type Transaction,
} from './ledger';

export function dueDatesFor(rule: RecurringRule, upToMonth: string): string[] {
  if (!rule.active) return [];
  const span = monthDiff(rule.startMonth, upToMonth);
  if (span < 0) return [];

  const interval = Math.max(rule.intervalMonths, 1);
  const limit = rule.occurrences ?? Number.POSITIVE_INFINITY;
  const dates: string[] = [];

  for (let index = 0, offset = 0; offset <= span; offset += interval, index += 1) {
    if (index >= limit) break;
    const key = shiftMonth(rule.startMonth, offset);
    const day = Math.min(Math.max(rule.dayOfMonth, 1), daysInMonth(key));
    dates.push(`${key}-${String(day).padStart(2, '0')}`);
  }
  return dates;
}

export function recurringTransactionId(ruleId: string, date: string): string {
  return `rec_${ruleId}_${date}`;
}

/** Creates any missing occurrence of every recurring rule, idempotently. */
export function materializeRecurring(data: LedgerData): LedgerData {
  if (data.recurring.length === 0) return data;

  const today = todayIso();
  const existing = new Set(data.transactions.map((tx) => tx.id));
  const upTo = shiftMonth(monthKeyOf(today), 1);
  const generated: Transaction[] = [];

  data.recurring.forEach((rule) => {
    dueDatesFor(rule, upTo)
      .filter((date) => date <= today)
      .forEach((date) => {
        const id = recurringTransactionId(rule.id, date);
        if (existing.has(id)) return;
        existing.add(id);
        generated.push({
          id,
          type: rule.type,
          amount: rule.amount,
          categoryId: rule.categoryId,
          accountId: rule.accountId,
          date,
          note: rule.note,
        });
      });
  });

  if (generated.length === 0) return data;
  return { ...data, transactions: [...data.transactions, ...generated] };
}

export function ruleOccurrenceDates(rule: RecurringRule): string[] {
  const upTo = shiftMonth(monthKeyOf(todayIso()), 1);
  return dueDatesFor(rule, upTo).filter((date) => date <= todayIso());
}

export function nextOccurrence(rule: RecurringRule): string | null {
  if (!rule.active) return null;
  const today = todayIso();
  const upcoming = dueDatesFor(rule, shiftMonth(monthKeyOf(today), 1));
  return upcoming.find((date) => date >= today) ?? null;
}

export function createRecurringRule(input: Omit<RecurringRule, 'id'>): RecurringRule {
  return { ...input, id: createId('rec') };
}

export function upcomingRecurring(
  rules: RecurringRule[],
  days = 30,
): { rule: RecurringRule; date: string }[] {
  const today = todayIso();
  const limit = new Date();
  limit.setDate(limit.getDate() + days);
  const limitIso = `${limit.getFullYear()}-${String(limit.getMonth() + 1).padStart(2, '0')}-${String(
    limit.getDate(),
  ).padStart(2, '0')}`;

  const items: { rule: RecurringRule; date: string }[] = [];
  rules
    .filter((rule) => rule.active)
    .forEach((rule) => {
      dueDatesFor(rule, monthKeyOf(limitIso))
        .filter((date) => date >= today && date <= limitIso)
        .forEach((date) => items.push({ rule, date }));
    });

  return items.sort((a, b) => a.date.localeCompare(b.date));
}