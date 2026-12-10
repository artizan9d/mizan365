import {
  monthKeyOf,
  todayIso,
  type Account,
  type Category,
  type LedgerData,
  type Transaction,
} from './ledger';

export type StatementFlow = 'income' | 'expense' | 'transfer';
export type StatementFilter = 'all' | StatementFlow;

export interface StatementEntry {
  id: string;
  date: string;
  kind: StatementFlow;
  /** Positive amount for income/transfer-in, negative for expense/transfer-out. */
  amount: number;
  label: string;
  detail: string;
  category?: Category;
  accountId: string;
  accountName: string;
  /** Present for transfers only. */
  counterparty?: string;
  note?: string;
}

export interface StatementSummary {
  inflow: number;
  outflow: number;
  net: number;
  count: number;
}

export interface StatementResult {
  entries: StatementEntry[];
  summary: StatementSummary;
  openingBalance: number;
  closingBalance: number;
}

export interface StatementOptions {
  /** 'all' or a concrete account id. */
  accountId: string;
  filter: StatementFilter;
  from: string;
  to: string;
}

export function matchesStatementPeriod(date: string, from: string, to: string): boolean {
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

export function statementOpeningBalance(
  data: Pick<LedgerData, 'accounts' | 'transactions' | 'transfers'>,
  accountId: string,
  from: string,
): number {
  const accounts = data.accounts;
  const base =
    accountId === 'all'
      ? accounts.reduce((sum, account) => sum + account.openingBalance, 0)
      : (accounts.find((account) => account.id === accountId)?.openingBalance ?? 0);

  const inScope = (id: string) => accountId === 'all' || id === accountId;
  const before = (date: string) => (from ? date < from : false);

  const txDelta = data.transactions.reduce((sum, tx) => {
    if (!before(tx.date) || !inScope(tx.accountId)) return sum;
    return sum + (tx.type === 'income' ? tx.amount : -tx.amount);
  }, 0);

  const transferDelta = data.transfers.reduce((sum, transfer) => {
    if (!before(transfer.date)) return sum;
    let delta = 0;
    if (inScope(transfer.fromAccountId)) delta -= transfer.amount;
    if (inScope(transfer.toAccountId)) delta += transfer.amount;
    return sum + delta;
  }, 0);

  return base + txDelta + transferDelta;
}

/**
 * Builds a chronological statement for one account (or all) restricted to a
 * period and an optional flow filter. The summary always reflects what is
 * visible in the filtered result.
 */
export function buildStatement(
  data: Pick<LedgerData, 'accounts' | 'transactions' | 'transfers'>,
  options: StatementOptions,
): StatementResult {
  const { accountId, filter, from, to } = options;
  const accountById = new Map(data.accounts.map((account) => [account.id, account]));
  const nameOf = (id: string) => accountById.get(id)?.name ?? 'حساب محذوف';
  const inScope = (id: string) => accountId === 'all' || id === accountId;
  const wantFlow = (flow: StatementFlow) => filter === 'all' || filter === flow;

  const entries: StatementEntry[] = [];

  data.transactions.forEach((tx: Transaction) => {
    if (!inScope(tx.accountId)) return;
    if (!matchesStatementPeriod(tx.date, from, to)) return;
    const kind: StatementFlow = tx.type === 'income' ? 'income' : 'expense';
    if (!wantFlow(kind)) return;
    entries.push({
      id: tx.id,
      date: tx.date,
      kind,
      amount: kind === 'income' ? tx.amount : -tx.amount,
      label: tx.note || (kind === 'income' ? 'دخل' : 'مصروف'),
      detail: kind === 'income' ? 'دخل' : 'مصروف',
      accountId: tx.accountId,
      accountName: nameOf(tx.accountId),
      note: tx.note,
    });
  });

  data.transfers.forEach((transfer) => {
    if (!wantFlow('transfer')) return;
    if (!matchesStatementPeriod(transfer.date, from, to)) return;

    if (accountId === 'all') {
      entries.push({
        id: `${transfer.id}_out`,
        date: transfer.date,
        kind: 'transfer',
        amount: 0,
        label: 'تحويل بين الحسابات',
        detail: `${nameOf(transfer.fromAccountId)} ← ${nameOf(transfer.toAccountId)}`,
        accountId: transfer.fromAccountId,
        accountName: 'كل الحسابات',
        counterparty: nameOf(transfer.toAccountId),
        note: transfer.note,
      });
      return;
    }

    const outgoing = transfer.fromAccountId === accountId;
    const incoming = transfer.toAccountId === accountId;
    if (!outgoing && !incoming) return;

    entries.push({
      id: transfer.id,
      date: transfer.date,
      kind: 'transfer',
      amount: outgoing ? -transfer.amount : transfer.amount,
      label: outgoing ? 'تحويل صادر' : 'تحويل وارد',
      detail: outgoing
        ? `إلى ${nameOf(transfer.toAccountId)}`
        : `من ${nameOf(transfer.fromAccountId)}`,
      accountId,
      accountName: nameOf(accountId),
      counterparty: outgoing
        ? nameOf(transfer.toAccountId)
        : nameOf(transfer.fromAccountId),
      note: transfer.note,
    });
  });

  entries.sort((a, b) => b.date.localeCompare(a.date) || a.label.localeCompare(b.label));

  const inflow = entries.reduce((sum, entry) => (entry.amount > 0 ? sum + entry.amount : sum), 0);
  const outflow = entries.reduce(
    (sum, entry) => (entry.amount < 0 ? sum + Math.abs(entry.amount) : sum),
    0,
  );
  const openingBalance = statementOpeningBalance(data, accountId, from);

  return {
    entries,
    summary: { inflow, outflow, net: inflow - outflow, count: entries.length },
    openingBalance,
    closingBalance: openingBalance + inflow - outflow,
  };
}

/** Splits entries into "اليوم/أمس/تاريخ" groups while keeping order. */
export function groupStatementByDate(
  entries: StatementEntry[],
): { date: string; items: StatementEntry[] }[] {
  const map = new Map<string, StatementEntry[]>();
  entries.forEach((entry) => {
    const list = map.get(entry.date) ?? [];
    list.push(entry);
    map.set(entry.date, list);
  });
  return Array.from(map.entries()).map(([date, items]) => ({ date, items }));
}

/**
 * Default statement window: the last three months up to the end of the current
 * month, so movements dated later in the month (future-dated) stay visible.
 * An optional latest transaction date extends the end further when it falls
 * beyond the current month.
 */
export function defaultStatementRange(latestDate?: string | null): { from: string; to: string } {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const iso = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
  // Last calendar day of the current month.
  const monthEnd = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const latest = latestDate && /^\d{4}-\d{2}-\d{2}/.test(latestDate) ? latestDate.slice(0, 10) : '';
  const to = [todayIso(), monthEnd, latest].reduce((max, value) => (value > max ? value : max));
  return { from: iso(first), to };
}

export function accountTransactions(
  data: Pick<LedgerData, 'accounts' | 'transactions' | 'transfers'>,
  accountId: string,
): StatementResult {
  return buildStatement(data, {
    accountId,
    filter: 'all',
    from: '',
    to: '',
  });
}

export function accountLabel(accounts: Account[], accountId: string): string {
  if (accountId === 'all') return 'جميع الحسابات';
  return accounts.find((account) => account.id === accountId)?.name ?? 'حساب محذوف';
}

export function statementMonthLabel(entry: StatementEntry): string {
  return monthKeyOf(entry.date);
}