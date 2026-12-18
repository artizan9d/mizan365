import { validGoal } from './reports';
import {
  CURRENCIES,
  DEFAULT_ACCOUNTS,
  DEFAULT_SETTINGS,
  EMPTY_LEDGER,
  detectCurrency,
  openingIncomeCategoryId,
  todayIso,
  type Category,
  type Debt,
  type LedgerData,
  type RecurringRule,
  type Settings,
  type Transaction,
  type Transfer,
  type Account,
  type Bill,
} from './ledger';
import { normalizeAlertSettings } from './alerts';
import { materializeRecurring } from './recurring';

const STORAGE_KEY = 'mizan.ledger.v3';

/**
 * First run: a clean ledger, with a currency guessed from the visitor's locale.
 *
 * The timestamp stays at the epoch on purpose: a brand-new device must never
 * look "newer" than a real cloud copy, otherwise it could win a timestamp
 * comparison and overwrite the user's data.
 */
function firstRunLedger(): LedgerData {
  return {
    ...EMPTY_LEDGER,
    settings: { ...EMPTY_LEDGER.settings, currency: detectCurrency(), onboarded: true },
    accounts: DEFAULT_ACCOUNTS.map((account) => ({ ...account, openingBalance: 0 })),
    transactions: [],
    transfers: [],
    recurring: [],
    debts: [],
    updatedAt: EMPTY_LEDGER.updatedAt,
  };
}

/** Keeps stored categories but adds any default category the ledger never had. */
function mergeDefaultCategories(stored?: Category[]): Category[] {
  const existing = Array.isArray(stored) && stored.length > 0 ? stored : [];
  const knownIds = new Set(existing.map((category) => category.id));
  const missing = EMPTY_LEDGER.categories.filter((category) => !knownIds.has(category.id));
  return missing.length > 0 ? [...existing, ...missing] : existing;
}

function normalize(raw: Partial<LedgerData>): LedgerData {
  const categories = mergeDefaultCategories(raw.categories);
  const accounts: Account[] = (
    Array.isArray(raw.accounts) && raw.accounts.length > 0 ? raw.accounts : DEFAULT_ACCOUNTS
  ).map((account) => ({
    ...account,
    // Keep the flag in sync across devices; only an explicit `false` opts out.
    includeInTotal: account.includeInTotal === false ? false : undefined,
  }));
  const fallbackAccount = accounts[0]?.id ?? 'acc_cash';

  const transactions: Transaction[] = (raw.transactions ?? []).map((tx) => ({
    ...tx,
    accountId: tx.accountId || fallbackAccount,
  }));

  // Legacy ledgers kept the opening balance on the account itself. Turn it into
  // an explicit income movement exactly once, then zero the field so the amount
  // is never counted twice in the account balance.
  const knownTxIds = new Set(transactions.map((tx) => tx.id));
  const openingCategoryId = openingIncomeCategoryId(categories);
  const normalizedAccounts = accounts.map((account) => {
    const opening = Number(account.openingBalance) || 0;
    if (account.includeInTotal === false || opening <= 0) return account;
    const openingTxId = `opening-${account.id}`;
    if (knownTxIds.has(openingTxId)) return { ...account, openingBalance: 0 };
    if (!openingCategoryId) return account;
    transactions.push({
      id: openingTxId,
      type: 'income',
      amount: opening,
      categoryId: openingCategoryId,
      accountId: account.id,
      date: todayIso(),
      note: 'رصيد افتتاحي',
    });
    knownTxIds.add(openingTxId);
    return { ...account, openingBalance: 0 };
  });

  return {
    version: 3,
    settings: {
      ...DEFAULT_SETTINGS,
      ...raw.settings,
      alerts: normalizeAlertSettings((raw.settings as Partial<Settings> | undefined)?.alerts),
    } as Settings,
    categories,
    accounts: normalizedAccounts,
    transactions,
    transfers: raw.transfers ?? [],
    recurring: (raw.recurring ?? []).map((rule) => ({
      ...rule,
      accountId: rule.accountId || fallbackAccount,
      occurrences: rule.occurrences ?? null,
    })),
    debts: (raw.debts ?? []).map((debt) => ({
      ...debt,
      installments: debt.installments && debt.installments > 0 ? debt.installments : 1,
      movementId: debt.movementId ?? null,
    })),
    bills: (raw.bills ?? []).map((bill) => ({
      ...bill,
      amount: Number(bill.amount) || 0,
      dueDay: bill.dueDay && bill.dueDay >= 1 && bill.dueDay <= 31 ? bill.dueDay : 1,
      frequency: bill.frequency ?? 'monthly',
      dueDate: bill.dueDate ?? null,
      defaultAccountId: bill.defaultAccountId || undefined,
      active: bill.active !== false,
      payments: Array.isArray(bill.payments) ? bill.payments : [],
    })),
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
  };
}

export type SaveStatus = 'saved' | 'conflict' | 'unavailable' | 'damaged';

/** One instance per mounted account. Never assign unowned legacy records to a login. */
export function ledgerStore(owner: string | null, storage = () => window.localStorage) {
  const suffix = owner ? '.user.' + encodeURIComponent(owner) : '';
  const key = STORAGE_KEY + suffix;
  const backupKey = 'mizan.ledger.backup.v1' + suffix;
  let baseline: string | null = null;
  let readable = false;

  function load(): LedgerData {
    readable = false;
    try {
      const db = storage();
      baseline = db.getItem(key);
      const raw = baseline ?? (!owner ? db.getItem('mizan.ledger.v2') : null);
      const data = raw === null ? materializeRecurring(normalize(firstRunLedger())) : parseBackupFile(raw);
      if (!data) return firstRunLedger();
      readable = true;
      return data;
    } catch {
      return firstRunLedger();
    }
  }

  function previous(): LedgerData | null {
    try {
      const raw = storage().getItem(backupKey);
      return raw ? parseBackupFile(raw) : null;
    } catch {
      return null;
    }
  }

  function save(data: LedgerData, eraseHistory = false): SaveStatus {
    if (!readable) return 'damaged';
    try {
      const db = storage();
      if (db.getItem(key) !== baseline) return 'conflict';
      const next = JSON.stringify(data);
      if (eraseHistory) {
        db.removeItem(backupKey);
        if (!owner) db.removeItem('mizan.ledger.v2');
      } else if (baseline && baseline !== next) {
        // Keep one undo point. Do not replace it on an unchanged reload.
        const before = JSON.parse(baseline) as LedgerData;
        if (!isEmptyLedger(before) && before.updatedAt !== data.updatedAt) {
          db.setItem(backupKey, baseline);
        }
      }
      if (baseline !== next) db.setItem(key, next);
      baseline = next;
      return 'saved';
    } catch {
      return 'unavailable';
    }
  }
  return {load, previous, save};
}

/** Anything carrying the ledger's record collections and account balances. */
export interface LedgerLike {
  transactions?: Transaction[] | null;
  transfers?: Transfer[] | null;
  recurring?: RecurringRule[] | null;
  debts?: Debt[] | null;
  bills?: Bill[] | null;
  accounts?: Account[] | null;
  categories?: Category[] | null;
  settings?: Partial<Settings> | null;
}

const DEFAULT_ACCOUNT_IDS = new Set(DEFAULT_ACCOUNTS.map((account) => account.id));
const DEFAULT_CATEGORY_IDS = new Set(EMPTY_LEDGER.categories.map((category) => category.id));

/**
 * True when the ledger carries no real user data: no movements of any kind, no
 * custom accounts or categories, no budgets and no owner name. Used to protect
 * cloud data from being wiped by an empty (freshly installed) local ledger.
 */
export function isEmptyLedger(data: LedgerLike): boolean {
  if (data.settings?.goals?.length) return false;
  const noRecords =
    (data.transactions?.length ?? 0) === 0 &&
    (data.transfers?.length ?? 0) === 0 &&
    (data.recurring?.length ?? 0) === 0 &&
    (data.debts?.length ?? 0) === 0 &&
    (data.bills?.length ?? 0) === 0;
  if (!noRecords) return false;

  const accounts = data.accounts ?? [];
  const noBalances = accounts.every((account) => Number(account.openingBalance || 0) === 0);
  if (!noBalances) return false;
  // Custom accounts are user data even when they hold no movements.
  if (accounts.some((account) => !DEFAULT_ACCOUNT_IDS.has(account.id))) return false;

  const categories = data.categories ?? [];
  if (categories.some((category) => !DEFAULT_CATEGORY_IDS.has(category.id))) return false;

  return (data.settings?.ownerName ?? '').trim().length === 0;
}

export interface LedgerBackupFile {
  app: string;
  kind: string;
  version: number;
  exportedAt: string;
  data: LedgerData;
}

/** Wraps the whole ledger in a portable, versioned JSON envelope. */
export function buildBackupFile(data: LedgerData): LedgerBackupFile {
  return {
    app: 'mizan365',
    kind: 'ledger-backup',
    version: 3,
    exportedAt: new Date().toISOString(),
    data,
  };
}

/**
 * Parses an imported backup file (either the wrapped envelope or a bare ledger)
 * and normalises it. Returns null when the content is not a valid ledger.
 */
export function parseBackupFile(text: string): LedgerData | null {
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const candidate = ((parsed as { data?: unknown }).data ?? parsed) as Partial<LedgerData>;
    if ('data' in parsed) {
      const envelope = parsed as Partial<LedgerBackupFile>;
      if (envelope.app !== 'mizan365' || envelope.kind !== 'ledger-backup' || envelope.version !== 3) return null;
    }
    const goals = candidate.settings?.goals;
    if (goals !== undefined && (!Array.isArray(goals) || !goals.every(validGoal) ||
        new Set(goals.map(g => g.id)).size !== goals.length)) return null;
    if (candidate.settings?.currency && !Object.prototype.hasOwnProperty.call(CURRENCIES, candidate.settings.currency)) return null;
    if (candidate.bills?.some(bill => !Number.isFinite(bill.amount) ||
      (bill.payments != null && (!Array.isArray(bill.payments) ||
        bill.payments.some(payment => !Number.isFinite(payment.amount)))))) return null;
    if (!Array.isArray(candidate.accounts) || !Array.isArray(candidate.transactions)) return null;
    if (candidate.updatedAt && !Number.isFinite(Date.parse(candidate.updatedAt))) return null;
    for (const rows of [candidate.accounts, candidate.transactions, candidate.bills,
      candidate.transfers, candidate.recurring, candidate.debts, candidate.categories]) {
      if (rows === undefined) continue;
      if (!Array.isArray(rows) || rows.some(row => !row || typeof row.id !== 'string' || !row.id)) return null;
      if (new Set(rows.map(row => row.id)).size !== rows.length) return null;
    }
    if (candidate.transactions.some(tx => !Number.isFinite(tx.amount))) return null;
    return materializeRecurring(normalize(candidate));
  } catch {
    return null;
  }
}

export interface RemoteSnapshot {
  settings: Settings;
  categories: Category[];
  accounts: Account[];
  transactions: Transaction[];
  transfers: Transfer[];
  recurring: RecurringRule[];
  debts: Debt[];
  bills: Bill[];
  updatedAt: string;
}

export function toSnapshot(data: LedgerData): RemoteSnapshot {
  return {
    settings: { ...data.settings, hasDemoData: false },
    categories: data.categories,
    accounts: data.accounts,
    transactions: data.transactions,
    transfers: data.transfers,
    recurring: data.recurring,
    debts: data.debts,
    bills: data.bills,
    updatedAt: data.updatedAt,
  };
}

export function fromSnapshot(snapshot: Partial<RemoteSnapshot>, base: LedgerData): LedgerData {
  // Older cloud copies have no `alerts` block: never let a missing field reset
  // the user's saved email-alert settings to the disabled defaults.
  const snapshotSettings: Partial<Settings> = snapshot.settings ?? {};
  const alerts = snapshotSettings.alerts ?? base.settings.alerts;
  const merged = normalize({
    version: 3,
    settings: { ...base.settings, ...snapshotSettings, alerts, onboarded: true },
    categories: snapshot.categories ?? base.categories,
    accounts: snapshot.accounts ?? base.accounts,
    transactions: snapshot.transactions ?? base.transactions,
    transfers: snapshot.transfers ?? base.transfers,
    recurring: snapshot.recurring ?? base.recurring,
    debts: snapshot.debts ?? base.debts,
    bills: snapshot.bills ?? base.bills,
    updatedAt: snapshot.updatedAt ?? base.updatedAt,
  });
  return materializeRecurring(merged);
}

export function freshLedger(): LedgerData {
  return {
    ...EMPTY_LEDGER,
    settings: { ...EMPTY_LEDGER.settings, onboarded: true },
    accounts: DEFAULT_ACCOUNTS.map((account) => ({ ...account, openingBalance: 0 })),
    updatedAt: new Date(todayIso()).toISOString(),
  };
}