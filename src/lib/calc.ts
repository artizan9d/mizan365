import {
  daysInMonth,
  getAccountDisplayName,
  getCategoryDisplayName,
  monthDiff,
  monthKeyOf,
  monthLabel,
  shiftMonth,
  todayIso,
  type Account,
  type Bill,
  type Category,
  type Debt,
  type LedgerData,
  type RecurringRule,
  type Transaction,
  type Transfer,
  type TxType,
} from './ledger';
import { dueDatesFor } from './recurring';
import { translate, type MessageKey } from '@/i18n';

export interface MonthSummary {
  key: string;
  income: number;
  expense: number;
  balance: number;
  savingRate: number;
}

export function transactionsOfMonth(transactions: Transaction[], key: string): Transaction[] {
  return transactions.filter((tx) => monthKeyOf(tx.date) === key);
}

// Amount inputs are recorded to two decimal places. Sum integer minor units.
const cents = (value: number) => Math.round(value * 100);

export function sumByType(transactions: Transaction[], type: Transaction['type']): number {
  return transactions.reduce((total, tx) => (tx.type === type ? total + cents(tx.amount) : total), 0) / 100;
}

/** Ids of accounts the user excluded from totals (hidden accounts). */
export function excludedAccountIds(accounts: Account[]): Set<string> {
  return new Set(
    accounts.filter((account) => account.includeInTotal === false).map((account) => account.id),
  );
}

/**
 * Monthly totals. When `accounts` is given, movements booked on accounts
 * excluded from the total are left out of income/expense/balance — they stay
 * visible in the account page and statement, but never inflate the month panel.
 */
export function monthSummary(
  transactions: Transaction[],
  key: string,
  accounts?: Account[],
): MonthSummary {
  const excluded = accounts ? excludedAccountIds(accounts) : null;
  const rows = transactionsOfMonth(transactions, key).filter(
    (tx) => !excluded?.has(resolveAccountId(tx.accountId, accounts ?? [])),
  );
  const income = sumByType(rows, 'income');
  const expense = sumByType(rows, 'expense');
  return {
    key,
    income,
    expense,
    balance: (cents(income) - cents(expense)) / 100,
    savingRate: income > 0 ? (income - expense) / income : 0,
  };
}

export function lastMonthKeys(count: number, from: string = monthKeyOf(todayIso())): string[] {
  const keys: string[] = [];
  const [year, month] = from.split('-').map(Number);
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(year, month - 1 - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return keys;
}

export interface MonthPoint extends MonthSummary {
  label: string;
}

export function monthlySeries(
  transactions: Transaction[],
  keys: string[],
  accounts?: Account[],
): MonthPoint[] {
  return keys.map((key) => {
    const summary = monthSummary(transactions, key, accounts);
    const [, month] = key.split('-').map(Number);
    return { ...summary, label: `${month}` };
  });
}

export interface CategoryTotal {
  category: Category;
  total: number;
  count: number;
  share: number;
  budgetRatio: number | null;
}

export function categoryTotals(
  transactions: Transaction[],
  categories: Category[],
  key: string,
  type: 'expense' | 'income' = 'expense',
  accounts?: Account[],
): CategoryTotal[] {
  const excluded = accounts ? excludedAccountIds(accounts) : null;
  const rows = transactionsOfMonth(transactions, key)
    .filter((tx) => tx.type === type)
    .filter((tx) => !excluded?.has(resolveAccountId(tx.accountId, accounts ?? [])));
  const total = sumByType(rows, type);
  const map = new Map<string, { total: number; count: number }>();
  rows.forEach((tx) => {
    const current = map.get(tx.categoryId) ?? { total: 0, count: 0 };
    current.total += tx.amount;
    current.count += 1;
    map.set(tx.categoryId, current);
  });

  return categories
    .filter((category) => category.type === type)
    .map((category) => {
      const entry = map.get(category.id) ?? { total: 0, count: 0 };
      return {
        category,
        total: entry.total,
        count: entry.count,
        share: total > 0 ? entry.total / total : 0,
        budgetRatio: category.budget && category.budget > 0 ? entry.total / category.budget : null,
      };
    })
    .sort((a, b) => b.total - a.total);
}

export function spentByCategory(
  transactions: Transaction[],
  categoryId: string,
  key: string,
  accounts?: Account[],
): number {
  const excluded = accounts ? excludedAccountIds(accounts) : null;
  return transactionsOfMonth(transactions, key)
    .filter((tx) => tx.type === 'expense' && tx.categoryId === categoryId)
    .filter((tx) => !excluded?.has(resolveAccountId(tx.accountId, accounts ?? [])))
    .reduce((total, tx) => total + tx.amount, 0);
}

export interface Insight {
  tone: 'good' | 'warn' | 'neutral';
  key: MessageKey;
  params?: Record<string, string | number>;
}

export function buildInsight(
  summary: MonthSummary,
  top: CategoryTotal | undefined,
  percent: (ratio: number) => string,
): Insight {
  if (summary.income === 0 && summary.expense === 0) {
    return { tone: 'neutral', key: 'ledger.insight.empty' };
  }
  if (summary.income === 0) {
    return { tone: 'warn', key: 'ledger.insight.noIncome' };
  }
  if (summary.expense > summary.income) {
    return { tone: 'warn', key: 'ledger.insight.overspent' };
  }
  if (top && top.budgetRatio && top.budgetRatio > 1) {
    return {
      tone: 'warn',
      key: 'ledger.insight.budgetOver',
      params: { category: getCategoryDisplayName(top.category), percent: percent(top.budgetRatio - 1) },
    };
  }
  if (summary.savingRate >= 0.2) {
    return {
      tone: 'good',
      key: 'ledger.insight.savingGood',
      params: { percent: percent(summary.savingRate) },
    };
  }
  return { tone: 'neutral', key: 'ledger.insight.withinBudget' };
}

export function averageDailyExpense(
  transactions: Transaction[],
  key: string,
  accounts?: Account[],
): number {
  const expense = monthSummary(transactions, key, accounts).expense;
  const today = todayIso();
  const dayCount = monthKeyOf(today) === key ? Number(today.slice(8, 10)) : daysInMonth(key);
  return dayCount > 0 ? expense / dayCount : 0;
}

export function noSpendDays(
  transactions: Transaction[],
  key: string,
  accounts?: Account[],
): number {
  const excluded = accounts ? excludedAccountIds(accounts) : null;
  const rows = transactionsOfMonth(transactions, key)
    .filter((tx) => tx.type === 'expense')
    .filter((tx) => !excluded?.has(resolveAccountId(tx.accountId, accounts ?? [])));
  const days = new Set(rows.map((tx) => tx.date));
  const today = todayIso();
  const total = monthKeyOf(today) === key ? Number(today.slice(8, 10)) : daysInMonth(key);
  return Math.max(total - days.size, 0);
}

export function groupByDate(transactions: Transaction[]): { date: string; items: Transaction[] }[] {
  const map = new Map<string, Transaction[]>();
  [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .forEach((tx) => {
      const list = map.get(tx.date) ?? [];
      list.push(tx);
      map.set(tx.date, list);
    });
  return Array.from(map.entries()).map(([date, items]) => ({ date, items }));
}

/* ---------- accounts & transfers ---------- */

export const FALLBACK_ACCOUNT_ID = 'acc_cash';

export function resolveAccountId(accountId: string | undefined, accounts: Account[]): string {
  if (accountId && accounts.some((account) => account.id === accountId)) return accountId;
  return accounts[0]?.id ?? FALLBACK_ACCOUNT_ID;
}

export interface AccountBreakdown {
  /** Opening balance captured when the account was created. */
  opening: number;
  /** Cumulative income across every recorded movement. */
  income: number;
  /** Cumulative expense across every recorded movement. */
  expense: number;
  /** Net transfers for the account (incoming − outgoing). */
  netTransfers: number;
  balance: number;
}

export function accountBreakdown(
  account: Account,
  transactions: Transaction[],
  transfers: Transfer[],
  accounts: Account[],
): AccountBreakdown {
  const own = transactions.filter(
    (tx) => resolveAccountId(tx.accountId, accounts) === account.id,
  );
  const income = sumByType(own, 'income');
  const expense = sumByType(own, 'expense');
  const incoming = transfers
    .filter((item) => item.toAccountId === account.id)
    .reduce((sum, item) => sum + item.amount, 0);
  const outgoing = transfers
    .filter((item) => item.fromAccountId === account.id)
    .reduce((sum, item) => sum + item.amount, 0);
  return {
    opening: account.openingBalance,
    income,
    expense,
    netTransfers: (cents(incoming) - cents(outgoing)) / 100,
    balance: (cents(account.openingBalance) + cents(income) - cents(expense) + cents(incoming) - cents(outgoing)) / 100,
  };
}

export function accountBalance(
  account: Account,
  transactions: Transaction[],
  transfers: Transfer[],
  accounts: Account[],
): number {
  return accountBreakdown(account, transactions, transfers, accounts).balance;
}

export interface AccountBalanceRow {
  account: Account;
  balance: number;
  opening: number;
  income: number;
  expense: number;
  netTransfers: number;
  monthIncome: number;
  monthExpense: number;
  activity: number;
}

export function accountsOverview(
  data: Pick<LedgerData, 'accounts' | 'transactions' | 'transfers'>,
  month: string,
): AccountBalanceRow[] {
  return data.accounts.map((account) => {
    const own = transactionsOfMonth(data.transactions, month).filter(
      (tx) => resolveAccountId(tx.accountId, data.accounts) === account.id,
    );
    const monthIncome = sumByType(own, 'income');
    const monthExpense = sumByType(own, 'expense');
    const breakdown = accountBreakdown(account, data.transactions, data.transfers, data.accounts);
    return {
      account,
      balance: breakdown.balance,
      opening: breakdown.opening,
      income: breakdown.income,
      expense: breakdown.expense,
      netTransfers: breakdown.netTransfers,
      monthIncome,
      monthExpense,
      activity: monthIncome + monthExpense,
    };
  });
}

export function totalBalance(
  data: Pick<LedgerData, 'accounts' | 'transactions' | 'transfers'>,
): number {
  return data.accounts.reduce((sum, account) => {
    if (account.includeInTotal === false) return sum;
    return sum + cents(accountBalance(account, data.transactions, data.transfers, data.accounts));
  }, 0) / 100;
}

export function portfolioTotals(rows: AccountBalanceRow[]) {
  let liquid = 0;
  let outstanding = 0;
  let limit = 0;
  let available = 0;
  for (const { account, balance } of rows) {
    if (account.kind !== 'credit') {
      if (account.includeInTotal !== false) liquid += cents(balance);
      continue;
    }
    // All cards remain visible for repayment, even if excluded from net worth.
    const owed = Math.max(-cents(balance), 0);
    const ceiling = cents(account.creditLimit ?? 0);
    outstanding += owed;
    limit += ceiling;
    available += Math.max(ceiling - owed, 0);
  }
  return {
    liquidity: liquid / 100,
    cardOutstandingTotal: outstanding / 100,
    cardLimitTotal: limit / 100,
    cardAvailable: available / 100,
  };
}

/* ---------- debts, loans & advances ---------- */

export function debtPaid(debt: Debt): number {
  return debt.payments.reduce((sum, payment) => sum + cents(payment.amount), 0) / 100;
}

/** Count of instalments planned, never less than one. */
export function debtInstallments(debt: Debt): number {
  return Math.max(Math.round(debt.installments || 1), 1);
}

export function debtInstallmentAmount(debt: Debt): number {
  return debt.amount / debtInstallments(debt);
}

export function debtInstallmentsPaid(debt: Debt): number {
  const principal = cents(debt.amount);
  if (principal <= 0) return 0;
  const count = debtInstallments(debt);
  const paid = cents(debtPaid(debt));
  if (paid >= principal) return count;
  // Completed instalments are based on cumulative amounts rounded to the cent.
  return Math.max(0, Math.ceil((paid + 0.5) * count / principal) - 1);
}

export function debtRemaining(debt: Debt): number {
  return Math.max(cents(debt.amount) - cents(debtPaid(debt)), 0) / 100;
}

export function debtProgress(debt: Debt): number {
  return debt.amount > 0 ? Math.min(debtPaid(debt) / debt.amount, 1) : 0;
}

// Allocate repayments oldest first, using cumulative cents to avoid rounding drift.
export function debtDue(debt: Debt, month?: string) {
  if (!debt.dueDate || debtRemaining(debt) <= 0) return null;
  const first = monthKeyOf(debt.dueDate);
  const count = debt.monthlySchedule ? debtInstallments(debt) : 1;
  const index = month ? monthDiff(first, month) : count > 1 ? debtInstallmentsPaid(debt) : 0;
  if (index < 0 || index >= count) return null;
  const boundary = (n: number) => Math.round(cents(debt.amount) * n / count);
  const amount = boundary(index + 1) - Math.max(boundary(index), cents(debtPaid(debt)));
  if (amount <= 0) return null;
  const key = shiftMonth(first, index);
  const day = Math.min(Number(debt.dueDate.slice(8,10)), daysInMonth(key));
  return { date: key + '-' + String(day).padStart(2, '0'), amount: amount / 100, number: index + 1 };
}

export interface DebtSummary {
  owedByMe: number;
  owedToMe: number;
  net: number;
  activeCount: number;
  overdueCount: number;
  dueSoonCount: number;
}

export function debtSummary(debts: Debt[]): DebtSummary {
  const today = todayIso();
  const soon = new Date();
  soon.setDate(soon.getDate() + 14);
  const soonIso = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(
    soon.getDate(),
  ).padStart(2, '0')}`;

  let owedByMe = 0;
  let owedToMe = 0;
  let activeCount = 0;
  let overdueCount = 0;
  let dueSoonCount = 0;

  debts.forEach((debt) => {
    const remaining = debtRemaining(debt);
    if (remaining <= 0) return;
    activeCount += 1;
    if (debt.direction === 'owed_by_me') owedByMe += remaining;
    else owedToMe += remaining;
    const due = debtDue(debt);
    if (due && due.date < today) overdueCount += 1;
    else if (due && due.date <= soonIso) dueSoonCount += 1;
  });

  return {
    owedByMe: cents(owedByMe) / 100,
    owedToMe: cents(owedToMe) / 100,
    net: (cents(owedToMe) - cents(owedByMe)) / 100,
    activeCount,
    overdueCount,
    dueSoonCount,
  };
}

export function sortDebts(debts: Debt[]): Debt[] {
  return [...debts].sort((a, b) => {
    const aRemaining = debtRemaining(a);
    const bRemaining = debtRemaining(b);
    if ((aRemaining > 0) !== (bRemaining > 0)) return aRemaining > 0 ? -1 : 1;
    const aDue = debtDue(a)?.date;
    const bDue = debtDue(b)?.date;
    if (aDue !== bDue) return (aDue ?? '9999-12-31').localeCompare(bDue ?? '9999-12-31');
    return b.startDate.localeCompare(a.startDate);
  });
}

/* ---------- bills ---------- */

/** ISO due date of a bill within the given month, or null when it falls outside. */
export function billDueDate(bill: Bill, periodKey: string): string | null {
  if (bill.frequency === 'once') return bill.dueDate ?? null;
  if (bill.frequency === 'yearly') {
    if (!bill.dueDate || !isBillDueIn(bill, periodKey)) return null;
    const day = Math.min(Number(bill.dueDate.slice(8,10)), daysInMonth(periodKey));
    return periodKey + '-' + String(day).padStart(2,'0');
  }
  const [year, month] = periodKey.split('-').map(Number);
  const day = Math.min(Math.max(bill.dueDay || 1, 1), daysInMonth(periodKey));
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** True when the bill is active and comes due within the given month. */
export function isBillDueIn(bill: Bill, periodKey: string): boolean {
  if (!bill.active) return false;
  if (bill.frequency === 'monthly') return true;
  const due = bill.dueDate;
  if (!due) return false;
  const start = monthKeyOf(due);
  return bill.frequency === 'yearly'
    ? periodKey >= start && periodKey.slice(5) === start.slice(5)
    : start === periodKey;
}

/** Total amount already settled for the given period. */
export function billPaidIn(bill: Bill, periodKey: string): number {
  return bill.payments
    .filter((payment) => payment.periodKey === periodKey)
    .reduce((sum, payment) => sum + cents(payment.amount), 0) / 100;
}

export function billRemaining(bill: Bill, periodKey: string): number {
  return Math.max(0, Math.round((bill.amount - billPaidIn(bill, periodKey)) * 100) / 100);
}

export function isBillPaidIn(bill: Bill, periodKey: string): boolean {
  return billRemaining(bill, periodKey) === 0;
}

/** Outstanding balance owed on a credit card (never negative). */
export function creditCardOutstanding(
  account: Account,
  transactions: Transaction[],
  transfers: Transfer[],
  accounts: Account[],
): number {
  const balance = accountBalance(account, transactions, transfers, accounts);
  return balance < 0 ? Math.round(-balance * 100) / 100 : 0;
}

/** True when a repayment into the card was recorded within the given month. */
export function creditCardPaidIn(
  account: Account,
  transfers: Transfer[],
  periodKey: string,
): boolean {
  return transfers.some(
    (transfer) =>
      transfer.toAccountId === account.id &&
      transfer.fromAccountId !== account.id &&
      monthKeyOf(transfer.date) === periodKey,
  );
}

/* ---------- recurring ---------- */

export function recurringMonthlyCommitment(rules: RecurringRule[]): number {
  return rules
    .filter((rule) => rule.active && rule.type === 'expense')
    .reduce((sum, rule) => sum + rule.amount / Math.max(rule.intervalMonths, 1), 0);
}

export function recurringRemainingCount(rule: RecurringRule): number | null {
  if (rule.occurrences === null) return null;
  const passed = dueDatesFor(rule, monthKeyOf(todayIso())).length;
  return Math.max(rule.occurrences - passed, 0);
}

export function isRecurringFinished(rule: RecurringRule): boolean {
  const remaining = recurringRemainingCount(rule);
  return remaining !== null && remaining <= 0;
}

export function upcomingRecurring(rules: RecurringRule[], days = 30): { rule: RecurringRule; date: string }[] {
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
      const nextMonth = monthKeyOf(limitIso);
      dueDatesFor(rule, nextMonth)
        .filter((date) => date >= today && date <= limitIso)
        .forEach((date) => items.push({ rule, date }));
    });
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

export function recurringGrowth(monthsBack = 4): { key: string; total: number }[] {
  return Array.from({ length: monthsBack }, (_, index) => {
    const d = new Date();
    d.setMonth(d.getMonth() - (monthsBack - 1 - index));
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, total: 0 };
  });
}

export function ruleMonthsPassed(rule: RecurringRule): number {
  return Math.max(monthDiff(rule.startMonth, monthKeyOf(todayIso())), 0);
}

/** Where a forecast item comes from: recurring rule, scheduled movement, commitment, bill or credit card statement. */
export type ForecastSource = 'recurring' | 'scheduled' | 'commitment' | 'credit' | 'bill';

export interface ForecastItem {
  /** Stable key for lists. */
  id: string;
  source: ForecastSource;
  title: string;
  categoryId: string | null;
  date: string;
  amount: number;
  type: TxType;
}

export interface ForecastMonth {
  key: string;
  label: string;
  expense: number;
  income: number;
  net: number;
  items: ForecastItem[];
}

function buildForecastMonth(key: string, items: ForecastItem[]): ForecastMonth {
  const expense = items.reduce(
    (sum, item) => (item.type === 'expense' ? sum + item.amount : sum),
    0,
  );
  const income = items.reduce((sum, item) => (item.type === 'income' ? sum + item.amount : sum), 0);
  return {
    key,
    label: monthLabel(key),
    expense,
    income,
    net: income - expense,
    items: [...items].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

/** Projects the recurring rules onto the coming months, honouring interval and occurrence limits. */
export function recurringForecast(
  rules: RecurringRule[],
  months = 6,
  from: string = monthKeyOf(todayIso()),
): ForecastMonth[] {
  const active = rules.filter((rule) => rule.active);

  return Array.from({ length: months }, (_, index) => {
    const key = shiftMonth(from, index);
    const items: ForecastItem[] = [];

    active.forEach((rule) => {
      dueDatesFor(rule, key)
        .filter((date) => monthKeyOf(date) === key)
        .forEach((date) =>
          items.push({
            id: `rec_${rule.id}_${date}`,
            source: 'recurring',
            title: rule.note,
            categoryId: rule.categoryId,
            date,
            amount: rule.amount,
            type: rule.type,
          }),
        );
    });

    return buildForecastMonth(key, items);
  });
}

export interface DuesForecastInput {
  recurring: RecurringRule[];
  transactions: Transaction[];
  debts: Debt[];
  accounts: Account[];
  transfers?: Transfer[];
  bills?: Bill[];
}

const pad2 = (value: number) => String(value).padStart(2, '0');

const lastDayOfMonth = (year: number, month: number) => new Date(year, month, 0).getDate();

function isValidBillingDay(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 31;
}

/** ISO date of the statement closing that a movement dated `iso` belongs to. */
function statementClosingDate(iso: string, closingDay: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const closingThisMonth = Math.min(closingDay, lastDayOfMonth(year, month));
  if (day <= closingThisMonth) return `${year}-${pad2(month)}-${pad2(closingThisMonth)}`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextClosing = Math.min(closingDay, lastDayOfMonth(nextYear, nextMonth));
  return `${nextYear}-${pad2(nextMonth)}-${pad2(nextClosing)}`;
}

/** First due date strictly after the given statement closing date. */
function statementDueDate(closingIso: string, dueDay: number): string {
  const [year, month, day] = closingIso.split('-').map(Number);
  const sameMonthDue = Math.min(dueDay, lastDayOfMonth(year, month));
  if (sameMonthDue > day) return `${year}-${pad2(month)}-${pad2(sameMonthDue)}`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return `${nextYear}-${pad2(nextMonth)}-${pad2(Math.min(dueDay, lastDayOfMonth(nextYear, nextMonth)))}`;
}

interface CreditCardAccount extends Account {
  statementClosingDay: number;
  statementDueDay: number;
}

function isBillingCard(account: Account): account is CreditCardAccount {
  return (
    account.kind === 'credit' &&
    isValidBillingDay(account.statementClosingDay) &&
    isValidBillingDay(account.statementDueDay)
  );
}

// Older entries had only the statement label and a date. An explicit false
// lets the user keep a regular purchase on the same day.
export function isCardStatement(account: Account | undefined, tx: Pick<Transaction, 'note' | 'date' | 'cardStatement'>) {
  if (!account || !isBillingCard(account) || !tx.date) return false;
  const due = Math.min(account.statementDueDay, daysInMonth(monthKeyOf(tx.date)));
  if (Number(tx.date.slice(8, 10)) !== due) return false;
  return tx.cardStatement ?? /^مستحقات\s+(?:ال)?بطاق[ةه]/u.test(tx.note?.trim() ?? '');
}

/** Billing-cycle details of a credit card, resolved against a reference day. */
export interface CreditCardCycleInfo {
  /** Day of month the statement closes. */
  closingDay: number;
  /** Day of month the payment is due. */
  dueDay: number;
  /** ISO date of the statement closing the upcoming due belongs to. */
  statementClosingDate: string;
  /** ISO date of the next payment due on or after the reference day. */
  nextDueDate: string;
  /** Month key (YYYY-MM) of the next due date. */
  dueMonthKey: string;
  /** Month key (YYYY-MM) of the statement closing. */
  closingMonthKey: string;
}

/** Next occurrence of `day` (clamped to the month length) on or after `reference`. */
function nextDayOnOrAfter(day: number, reference: string): string {
  const [year, month, refDay] = reference.split('-').map(Number);
  const thisMonthDay = Math.min(day, lastDayOfMonth(year, month));
  if (refDay <= thisMonthDay) return `${year}-${pad2(month)}-${pad2(thisMonthDay)}`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return `${nextYear}-${pad2(nextMonth)}-${pad2(Math.min(day, lastDayOfMonth(nextYear, nextMonth)))}`;
}

/**
 * Resolves the upcoming payment cycle of a credit card from its statement
 * closing day and due day. The next due date is the next occurrence of the due
 * day on or after the reference day; the statement it settles closed either the
 * same month (due day after closing day) or the month before. Returns null for
 * accounts that are not credit cards or lack a valid billing cycle.
 */
export function getCreditCardCycleInfo(
  account: Account,
  reference: string = todayIso(),
): CreditCardCycleInfo | null {
  if (!isBillingCard(account)) return null;
  const closingDay = account.statementClosingDay;
  const dueDay = account.statementDueDay;

  const nextDueDate = nextDayOnOrAfter(dueDay, reference);
  const [dueYear, dueMonth] = nextDueDate.split('-').map(Number);

  const closingSameMonth = dueDay > closingDay;
  const closingYear = closingSameMonth ? dueYear : dueMonth === 1 ? dueYear - 1 : dueYear;
  const closingMonth = closingSameMonth ? dueMonth : dueMonth === 1 ? 12 : dueMonth - 1;
  const statementClosingDate = `${closingYear}-${pad2(closingMonth)}-${pad2(
    Math.min(closingDay, lastDayOfMonth(closingYear, closingMonth)),
  )}`;

  return {
    closingDay,
    dueDay,
    statementClosingDate,
    nextDueDate,
    dueMonthKey: monthKeyOf(nextDueDate),
    closingMonthKey: monthKeyOf(statementClosingDate),
  };
}

/**
 * Everything the user owes in a month, merged without duplication: active
 * recurring rules, scheduled future expenses (strictly after today), payables
 * (debts owed by the user) due in that month and the net credit-card
 * statements falling due in that month.
 * Movements of accounts hidden from totals are ignored.
 */
export function monthlyDuesForecast(
  data: DuesForecastInput,
  months = 6,
  from: string = monthKeyOf(todayIso()),
): ForecastMonth[] {
  const excluded = excludedAccountIds(data.accounts);
  const isHidden = (accountId: string | undefined) =>
    excluded.has(resolveAccountId(accountId, data.accounts));
  const today = todayIso();
  const debtMovementIds = new Set(
    data.debts.map((debt) => debt.movementId).filter((id): id is string => Boolean(id)),
  );
  const transfers = data.transfers ?? [];

  const activeRules = data.recurring.filter((rule) => rule.active && !isHidden(rule.accountId));
  const billingCards = data.accounts.filter(
    (account) => isBillingCard(account),
  );
  const billingCardIds = new Set(billingCards.map((account) => account.id));

  // Movements generated from recurring rules are already counted through the
  // rule, and card charges are rolled over into their statement due date.
  const scheduled = data.transactions.filter(
    (tx) =>
      tx.type === 'expense' &&
      !tx.id.startsWith('rec_') &&
      !debtMovementIds.has(tx.id) &&
      !isHidden(tx.accountId) &&
      !billingCardIds.has(resolveAccountId(tx.accountId, data.accounts)),
  );
  const payables = data.debts.filter(
    (debt) => debt.direction === 'owed_by_me' && debtRemaining(debt) > 0 && Boolean(debt.dueDate),
  );
  const bills = (data.bills ?? []).filter((bill) => bill.active);

  const cardDues = new Map<string, ForecastItem[]>();
  billingCards.forEach((account) => {
    const closingDay = account.statementClosingDay;
    const dueDay = account.statementDueDay;
    const cycles = new Map<string, { purchases: number; statement: number }>();
    data.transactions.forEach((tx) => {
      if (tx.type !== 'expense' || resolveAccountId(tx.accountId, data.accounts) !== account.id) return;
      const statement = isCardStatement(account, tx);
      if (!statement && isHidden(account.id)) return;
      const due = statement ? tx.date : statementDueDate(statementClosingDate(tx.date, closingDay), dueDay);
      const entry = cycles.get(due) ?? { purchases: 0, statement: 0 };
      if (statement) entry.statement += cents(tx.amount);
      else entry.purchases += cents(tx.amount);
      cycles.set(due, entry);
    });

    // Settle the oldest open statement first, even for payments made after closing.
    let paid = transfers.reduce((sum, transfer) =>
      transfer.toAccountId === account.id && transfer.fromAccountId !== account.id
        ? sum + cents(transfer.amount) : sum, 0);
    const cardName = getAccountDisplayName(account);
    [...cycles.keys()].sort().forEach((due) => {
      const entry = cycles.get(due)!;
      const amount = entry.statement || entry.purchases;
      const applied = Math.min(amount, paid);
      paid -= applied;
      const net = (amount - applied) / 100;
      if (net <= 0) return;
      const key = monthKeyOf(due);
      const list = cardDues.get(key) ?? [];
      list.push({
        id: `card_${account.id}_${due}`,
        source: 'credit',
        title: translate('ledger.creditCardDue', { name: cardName }),
        categoryId: null,
        date: due,
        amount: net,
        type: 'expense',
      });
      cardDues.set(key, list);
    });
  });

  return Array.from({ length: months }, (_, index) => {
    const key = shiftMonth(from, index);
    const items: ForecastItem[] = [];

    activeRules.forEach((rule) => {
      dueDatesFor(rule, key)
        .filter((date) => monthKeyOf(date) === key)
        .forEach((date) =>
          items.push({
            id: `rec_${rule.id}_${date}`,
            source: 'recurring',
            title: rule.note,
            categoryId: rule.categoryId,
            date,
            amount: rule.amount,
            type: rule.type,
          }),
        );
    });

    scheduled.forEach((tx) => {
      // Same-day movements are already logged, so only future dates are dues.
      if (monthKeyOf(tx.date) !== key || tx.date <= today) return;
      items.push({
        id: `tx_${tx.id}`,
        source: 'scheduled',
        title: tx.note,
        categoryId: tx.categoryId,
        date: tx.date,
        amount: tx.amount,
        type: 'expense',
      });
    });

    payables.forEach((debt) => {
      const due = debtDue(debt, key);
      if (!due) return;
      items.push({
        id: `debt_${debt.id}`,
        source: 'commitment',
        title: debt.counterparty || debt.note,
        categoryId: null,
        date: due.date,
        amount: due.amount,
        type: 'expense',
      });
    });

    (cardDues.get(key) ?? []).forEach((item) => items.push(item));

    // Bills that fall due this month and have not been settled yet.
    bills.forEach((bill) => {
      if (!isBillDueIn(bill, key) || isBillPaidIn(bill, key)) return;
      const due = billDueDate(bill, key);
      if (!due) return;
      items.push({
        id: `bill_${bill.id}_${key}`,
        source: 'bill',
        title: bill.name,
        categoryId: bill.categoryId,
        date: due,
        amount: billRemaining(bill, key),
        type: 'expense',
      });
    });

    return buildForecastMonth(key, items);
  });
}