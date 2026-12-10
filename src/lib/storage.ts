import {
  DEFAULT_ACCOUNTS,
  DEFAULT_SETTINGS,
  EMPTY_LEDGER,
  detectCurrency,
  todayIso,
  type Category,
  type Debt,
  type LedgerData,
  type RecurringRule,
  type Settings,
  type Transaction,
  type Transfer,
  type Account,
} from './ledger';
import { materializeRecurring } from './recurring';

const STORAGE_KEY = 'mizan.ledger.v3';

/** First run: a clean ledger, with a currency guessed from the visitor's locale. */
function firstRunLedger(): LedgerData {
  return {
    ...EMPTY_LEDGER,
    settings: { ...EMPTY_LEDGER.settings, currency: detectCurrency(), onboarded: true },
    accounts: DEFAULT_ACCOUNTS.map((account) => ({ ...account, openingBalance: 0 })),
    transactions: [],
    transfers: [],
    recurring: [],
    debts: [],
    updatedAt: new Date().toISOString(),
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
  const accounts: Account[] =
    Array.isArray(raw.accounts) && raw.accounts.length > 0 ? raw.accounts : DEFAULT_ACCOUNTS;
  const fallbackAccount = accounts[0]?.id ?? 'acc_cash';

  return {
    version: 3,
    settings: { ...DEFAULT_SETTINGS, ...raw.settings } as Settings,
    categories,
    accounts,
    transactions: (raw.transactions ?? []).map((tx) => ({
      ...tx,
      accountId: tx.accountId || fallbackAccount,
    })),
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

export interface RemoteSnapshot {
  settings: Settings;
  categories: Category[];
  accounts: Account[];
  transactions: Transaction[];
  transfers: Transfer[];
  recurring: RecurringRule[];
  debts: Debt[];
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
    updatedAt: data.updatedAt,
  };
}

export function fromSnapshot(snapshot: Partial<RemoteSnapshot>, base: LedgerData): LedgerData {
  const merged = normalize({
    version: 3,
    settings: { ...base.settings, ...snapshot.settings, onboarded: true },
    categories: snapshot.categories ?? base.categories,
    accounts: snapshot.accounts ?? base.accounts,
    transactions: snapshot.transactions ?? base.transactions,
    transfers: snapshot.transfers ?? base.transfers,
    recurring: snapshot.recurring ?? base.recurring,
    debts: snapshot.debts ?? base.debts,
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