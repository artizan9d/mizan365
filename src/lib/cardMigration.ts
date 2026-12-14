import {
  createId,
  type Account,
  type LedgerData,
} from './ledger';

/** Name hints that mark a category as a credit card (Arabic + Latin, case-insensitive). */
export const CARD_CATEGORY_HINTS = [
  'بطاقة',
  'بطاقه',
  'كريديت',
  'ايتاو',
  'نو',
  'ميركادو',
  'card',
  'credit',
];

/** True when the category name contains one of the known card keywords. */
export function isLikelyCardCategoryName(name: string): boolean {
  const lower = (name ?? '').trim().toLowerCase();
  if (!lower) return false;
  return CARD_CATEGORY_HINTS.some((hint) => lower.includes(hint));
}

export interface CardCategoryMigrationItem {
  categoryId: string;
  statementClosingDay: number;
  statementDueDay: number;
  fallbackCategoryId: string;
  deleteOldCategory: boolean;
}

export interface CardCategoryMigrationResult {
  accountsCreated: number;
  movedTransactions: number;
  deletedCategories: number;
  accountIds: string[];
}

const clampDay = (value: number, fallback: number) => {
  const rounded = Math.round(Number(value));
  if (!Number.isFinite(rounded)) return fallback;
  return Math.min(Math.max(rounded, 1), 31);
};

/**
 * Converts the selected categories into credit-card accounts:
 *  - creates a `credit` account per category (same name + billing days)
 *  - moves every transaction of that category to the new account and switches
 *    its category to the chosen fallback
 *  - optionally deletes the old category (never leaving a type with none)
 *  - reassigns recurring rules that referenced a deleted category
 */
export function applyCardCategoryMigration(
  data: LedgerData,
  items: CardCategoryMigrationItem[],
): { data: LedgerData; result: CardCategoryMigrationResult } {
  const categoryById = new Map(data.categories.map((category) => [category.id, category]));
  const accountByCategory = new Map<string, Account>();
  const newAccounts: Account[] = [];
  const fallbackByCategory = new Map<string, string>();
  const result: CardCategoryMigrationResult = {
    accountsCreated: 0,
    movedTransactions: 0,
    deletedCategories: 0,
    accountIds: [],
  };

  items.forEach((item) => {
    const category = categoryById.get(item.categoryId);
    if (!category) return;
    if (categoryById.has(item.fallbackCategoryId)) {
      fallbackByCategory.set(category.id, item.fallbackCategoryId);
    }
    const account: Account = {
      id: createId('acc'),
      name: category.name,
      kind: 'credit',
      openingBalance: 0,
      color: category.color || '#3E6F8E',
      note: '',
      statementClosingDay: clampDay(item.statementClosingDay, 25),
      statementDueDay: clampDay(item.statementDueDay, 4),
    };
    newAccounts.push(account);
    accountByCategory.set(category.id, account);
    result.accountsCreated += 1;
    result.accountIds.push(account.id);
  });

  const transactions = data.transactions.map((tx) => {
    const account = accountByCategory.get(tx.categoryId);
    if (!account) return tx;
    result.movedTransactions += 1;
    return {
      ...tx,
      accountId: account.id,
      categoryId: fallbackByCategory.get(tx.categoryId) ?? tx.categoryId,
    };
  });

  const recurring = data.recurring.map((rule) => {
    const fallback = fallbackByCategory.get(rule.categoryId);
    if (!fallback || fallback === rule.categoryId) return rule;
    return { ...rule, categoryId: fallback };
  });

  const toDelete = new Set<string>();
  items.forEach((item) => {
    if (!item.deleteOldCategory) return;
    if (!accountByCategory.has(item.categoryId)) return;
    const fallback = fallbackByCategory.get(item.categoryId);
    if (!fallback || fallback === item.categoryId) return;
    toDelete.add(item.categoryId);
  });

  // Never leave an income/expense type without any category.
  (['expense', 'income'] as const).forEach((type) => {
    const remaining = data.categories.filter(
      (category) => !toDelete.has(category.id) && category.type === type,
    );
    if (remaining.length > 0) return;
    const keep = data.categories.find(
      (category) => toDelete.has(category.id) && category.type === type,
    );
    if (keep) toDelete.delete(keep.id);
  });

  result.deletedCategories = toDelete.size;

  return {
    data: {
      ...data,
      accounts: [...data.accounts, ...newAccounts],
      transactions,
      recurring,
      categories: data.categories.filter((category) => !toDelete.has(category.id)),
    },
    result,
  };
}
