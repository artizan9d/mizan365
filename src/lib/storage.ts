import {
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
    if (opening <= 0) return account;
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

export function loadLedger(): LedgerData {
  if (typeof window === 'undefined') return EMPTY_LEDGER;
  try {
    const rawV3 = window.localStorage.getItem(STORAGE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<LedgerData>;
      const normalized = normalize(parsed);
      return materializeRecurring(normalized);
    }

    const legacy = window.localStorage.getItem('mizan.ledger.v2');
    if (legacy) {
      const parsed = JSON.parse(legacy) as Partial<LedgerData>;
      return materializeRecurring(normalize(parsed));
    }

    return materializeRecurring(firstRunLedger());
  } catch {
    return firstRunLedger();
  }
}

export function saveLedger(data: LedgerData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* storage full or unavailable: keep the in-memory state */
  }
}

export function clearLedger(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem('mizan.ledger.v2');
  } catch {
    /* ignore */
  }
}

/** Automatic safety copy kept before the local ledger is replaced by cloud data. */
export const LEDGER_BACKUP_KEY = 'mizan.ledger.backup.v1';

export function backupLedger(data: LedgerData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LEDGER_BACKUP_KEY, JSON.stringify(data));
  } catch {
    /* storage full or unavailable */
  }
}

export function readLedgerBackup(): LedgerData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LEDGER_BACKUP_KEY);
    return raw ? (JSON.parse(raw) as LedgerData) : null;
  } catch {
    return null;
  }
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
    if (!Array.isArray(candidate.accounts) && !Array.isArray(candidate.transactions)) return null;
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
  const snapshotSettings = snapshot.settings ?? {};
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