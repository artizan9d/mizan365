import { reviseMovement } from '@/lib/linkedPayments';
import { debtRemaining, billRemaining } from '@/lib/calc';
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { useRef } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  createId,
  openingIncomeCategoryId,
  todayIso,
  type Account,
  type Bill,
  type Category,
  type Debt,
  type DebtPayment,
  type LedgerData,
  type RecurringRule,
  type Settings,
  type Transaction,
  type Transfer,
} from '@/lib/ledger';
import { demoLedgerPayload } from '@/lib/demo';
import {
  freshLedger,
  fromSnapshot,
  ledgerStore,
  type SaveStatus,

  type RemoteSnapshot,
} from '@/lib/storage';
import { materializeRecurring } from '@/lib/recurring';
import { markExplicitCloudClear } from '@/lib/sync';
import { translate } from '@/i18n';
import {
  applyCardCategoryMigration,
  type CardCategoryMigrationItem,
  type CardCategoryMigrationResult,
} from '@/lib/cardMigration';

/** Fields captured when settling a bill for a given period. */
export interface BillPaymentInput {
  amount: number;
  accountId: string;
  paidDate: string;
  periodKey: string;
}

interface LedgerContextValue {
  data: LedgerData;
  ready: boolean;
  previous: () => LedgerData | null;
  restore: (snapshot: LedgerData) => boolean;
  addTransaction: (input: Omit<Transaction, 'id'>) => void;
  addTransactions: (inputs: Omit<Transaction, 'id'>[]) => void;
  updateTransaction: (id: string, input: Omit<Transaction, 'id'>) => void;
  deleteTransaction: (id: string) => void;
  addTransfer: (input: Omit<Transfer, 'id'>) => void;
  deleteTransfer: (id: string) => void;
  addAccount: (input: Omit<Account, 'id'>) => void;
  updateAccount: (id: string, patch: Partial<Omit<Account, 'id'>>) => void;
  deleteAccount: (id: string) => boolean;
  addRule: (input: Omit<RecurringRule, 'id'>) => void;
  updateRule: (id: string, patch: Partial<Omit<RecurringRule, 'id'>>) => void;
  deleteRule: (id: string) => void;
  addDebt: (input: Omit<Debt, 'id' | 'payments'>, movement?: Omit<Transaction, 'id'>) => void;
  updateDebt: (id: string, patch: Partial<Omit<Debt, 'id'>>) => void;
  deleteDebt: (id: string) => void;
  addDebtPayment: (debtId: string, payment: Omit<DebtPayment, 'id'>, accountId?: string | null) => void;
  deleteDebtPayment: (debtId: string, paymentId: string) => void;
  addBill: (input: Omit<Bill, 'id' | 'payments'>) => void;
  updateBill: (id: string, patch: Partial<Omit<Bill, 'id'>>) => void;
  deleteBill: (id: string) => void;
  /** Records a settlement for the given period and books the matching expense. */
  payBill: (billId: string, payment: BillPaymentInput) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  upsertBudget: (categoryId: string, budget: number | null) => void;
  addCategory: (input: Omit<Category, 'id'>) => Category;
  updateCategory: (id: string, patch: Partial<Omit<Category, 'id'>>) => void;
  deleteCategory: (id: string) => boolean;
  migrateCardCategories: (items: CardCategoryMigrationItem[]) => CardCategoryMigrationResult;
  loadDemo: () => void;
  resetAll: () => boolean;
  startFresh: () => boolean;
  applyRemote: (snapshot: Partial<RemoteSnapshot>) => boolean;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

/**
 * Stamps a strictly increasing modification time so two quick edits (e.g. the
 * alerts toggle right before saving) can never share the same timestamp and
 * be ignored by the upload effect or a timestamp-based cloud merge.
 */
const touch = (data: LedgerData): LedgerData => {
  let stamp = new Date().toISOString();
  if (data.updatedAt && stamp <= data.updatedAt) {
    stamp = new Date(new Date(data.updatedAt).getTime() + 1).toISOString();
  }
  return { ...data, updatedAt: stamp };
};

export function LedgerProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading && !user) return null;
  return <AccountLedger key={user ? 'account:' + user.id : 'guest'} owner={user?.id ?? null}>{children}</AccountLedger>;
}

function AccountLedger({ owner, children }: { owner: string | null; children: ReactNode }) {
  const [store] = useState(() => ledgerStore(owner));
  const [data, setData] = useState(store.load);
  const notice = useRef("");
  const [status, setStatus] = useState<SaveStatus>('saved');
  const ready = status === 'saved';
  const persist = useCallback((next: LedgerData, erase = false) => {
    const result = store.save(next, erase);
    setStatus(result);
    return result === 'saved';
  }, [store]);

  useEffect(() => {
    if (persist(data) && notice.current) toast.success(notice.current);
    notice.current = "";
  }, [data, persist]);

  useEffect(() => {
    if (ready) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [ready]);

  const mutate = useCallback((updater: (prev: LedgerData) => LedgerData) => {
    setData((prev) => touch(updater(prev)));
  }, []);

  const addTransaction = useCallback(
    (input: Omit<Transaction, 'id'>) => {
      mutate((prev) => ({
        ...prev,
        transactions: [...prev.transactions, { ...input, id: createId('tx') }],
      }));
    },
    [mutate],
  );

  const addTransactions = useCallback(
    (inputs: Omit<Transaction, 'id'>[]) => {
      if (inputs.length === 0) return;
      mutate((prev) => ({
        ...prev,
        transactions: [
          ...prev.transactions,
          ...inputs.map((input) => ({ ...input, id: createId('tx') })),
        ],
      }));
    },
    [mutate],
  );

  const updateTransaction = useCallback(
    (id: string, input: Omit<Transaction, 'id'>) => {
      mutate(prev => reviseMovement(prev, id, input));
    },
    [mutate],
  );

  const deleteTransaction = useCallback(
    (id: string) => mutate(prev => reviseMovement(prev, id)),
    [mutate],
  );

  const addTransfer = useCallback(
    (input: Omit<Transfer, 'id'>) => {
      if (input.fromAccountId === input.toAccountId || !(input.amount > 0)) return;
      mutate((prev) => ({
        ...prev,
        transfers: [...prev.transfers, { ...input, id: createId('trf') }],
      }));
    },
    [mutate],
  );

  const deleteTransfer = useCallback(
    (id: string) => {
      mutate((prev) => ({ ...prev, transfers: prev.transfers.filter((item) => item.id !== id) }));
    },
    [mutate],
  );

  const addAccount = useCallback(
    (input: Omit<Account, 'id'>) => {
      const includeInTotal = input.includeInTotal !== false;
      const opening = Number(input.openingBalance) || 0;
      mutate((prev) => {
        // Accounts excluded from the total keep their opening balance on the
        // account itself (shown, but never added to the month's income).
        const account: Account = includeInTotal
          ? { ...input, openingBalance: 0, id: createId('acc') }
          : { ...input, id: createId('acc') };
        const categoryId = openingIncomeCategoryId(prev.categories);
        const openingMovement: Transaction | null =
          includeInTotal && opening > 0 && categoryId
            ? {
                id: createId('tx'),
                type: 'income',
                amount: opening,
                categoryId,
                accountId: account.id,
                date: todayIso(),
                note: 'رصيد افتتاحي',
              }
            : null;
        return {
          ...prev,
          accounts: [...prev.accounts, account],
          transactions: openingMovement
            ? [...prev.transactions, openingMovement]
            : prev.transactions,
        };
      });
    },
    [mutate],
  );

  const updateAccount = useCallback(
    (id: string, patch: Partial<Omit<Account, 'id'>>) => {
      mutate((prev) => ({
        ...prev,
        accounts: prev.accounts.map((account) =>
          account.id === id ? { ...account, ...patch } : account,
        ),
      }));
    },
    [mutate],
  );

  const deleteAccount = useCallback((id: string) => {
    let removed = false;
    setData((prev) => {
      if (prev.accounts.length <= 1) return prev;
      const used =
        prev.transactions.some((tx) => tx.accountId === id) ||
        prev.recurring.some((rule) => rule.accountId === id) ||
        prev.transfers.some((item) => item.fromAccountId === id || item.toAccountId === id);
      if (used) return prev;
      removed = true;
      return touch({ ...prev, accounts: prev.accounts.filter((account) => account.id !== id) });
    });
    return removed;
  }, []);

  const addRule = useCallback(
    (input: Omit<RecurringRule, 'id'>) => {
      mutate((prev) =>
        materializeRecurring({
          ...prev,
          recurring: [...prev.recurring, { ...input, id: createId('rec') }],
        }),
      );
    },
    [mutate],
  );

  const updateRule = useCallback(
    (id: string, patch: Partial<Omit<RecurringRule, 'id'>>) => {
      mutate((prev) =>
        materializeRecurring({
          ...prev,
          recurring: prev.recurring.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)),
        }),
      );
    },
    [mutate],
  );

  const deleteRule = useCallback(
    (id: string) => {
      mutate((prev) => {
        const rule = prev.recurring.find((item) => item.id === id);
        return {
          ...prev,
          recurring: prev.recurring.filter((item) => item.id !== id),
          transactions: rule
            ? prev.transactions.filter((tx) => !tx.id.startsWith(`rec_${rule.id}_`))
            : prev.transactions,
        };
      });
    },
    [mutate],
  );

  const addDebt = useCallback(
    (input: Omit<Debt, 'id' | 'payments'>, movement?: Omit<Transaction, 'id'>) => {
      mutate((prev) => {
        const transactionId = movement ? createId('tx') : null;
        return {
          ...prev,
          transactions: movement
            ? [...prev.transactions, { ...movement, id: transactionId as string }]
            : prev.transactions,
          debts: [
            ...prev.debts,
            {
              ...input,
              id: createId('debt'),
              movementId: transactionId,
              payments: [],
            },
          ],
        };
      });
    },
    [mutate],
  );

  const updateDebt = useCallback(
    (id: string, patch: Partial<Omit<Debt, 'id'>>) => {
      mutate((prev) => ({
        ...prev,
        debts: prev.debts.map((debt) => (debt.id === id ? { ...debt, ...patch } : debt)),
      }));
    },
    [mutate],
  );

  const deleteDebt = useCallback(
    (id: string) => {
      mutate((prev) => {
        const debt = prev.debts.find((item) => item.id === id);
        const movementIds = new Set<string>();
        if (debt?.movementId) movementIds.add(debt.movementId);
        debt?.payments.forEach((payment) => {
          if (payment.movementId) movementIds.add(payment.movementId);
        });
        return {
          ...prev,
          debts: prev.debts.filter((item) => item.id !== id),
          transactions: movementIds.size
            ? prev.transactions.filter((tx) => !movementIds.has(tx.id))
            : prev.transactions,
        };
      });
    },
    [mutate],
  );

  const addDebtPayment = useCallback(
    (debtId: string, payment: Omit<DebtPayment, 'id'>, accountId?: string | null) => {
      mutate((prev) => {
        const debt = prev.debts.find((item) => item.id === debtId);
        if (!debt || !(payment.amount > 0) || payment.amount > debtRemaining(debt)) return prev;
        const isIncoming = debt.direction === 'owed_to_me';
        // A chosen account books a matching income (money received) or expense
        // (money paid) so the account balance moves with the commitment.
        const hasAccount =
          Boolean(accountId) && prev.accounts.some((account) => account.id === accountId);
        const categoryId = isIncoming
          ? (prev.categories.find((category) => category.id === 'cat_extra')?.id ??
            prev.categories.find((category) => category.type === 'income')?.id)
          : (prev.categories.find((category) => category.id === 'cat_loans')?.id ??
            prev.categories.find((category) => category.type === 'expense')?.id);
        let movement: Transaction | null = null;
        if (hasAccount && categoryId) {
          movement = {
            id: createId('tx'),
            type: isIncoming ? 'income' : 'expense',
            amount: payment.amount,
            categoryId,
            accountId: accountId as string,
            date: payment.date,
            note: isIncoming
              ? translate('commitments.paymentIncomeNote', { name: debt.counterparty })
              : translate('commitments.paymentExpenseNote', { name: debt.counterparty }),
          };
        }
        return {
          ...prev,
          transactions: movement ? [...prev.transactions, movement] : prev.transactions,
          debts: prev.debts.map((item) =>
            item.id === debtId
              ? {
                  ...item,
                  payments: [
                    ...item.payments,
                    { ...payment, id: createId('pay'), movementId: movement?.id ?? null },
                  ],
                }
              : item,
          ),
        };
      });
    },
    [mutate],
  );

  const deleteDebtPayment = useCallback(
    (debtId: string, paymentId: string) => {
      mutate((prev) => {
        const debt = prev.debts.find((item) => item.id === debtId);
        const payment = debt?.payments.find((item) => item.id === paymentId);
        return {
          ...prev,
          transactions: payment?.movementId
            ? prev.transactions.filter((tx) => tx.id !== payment.movementId)
            : prev.transactions,
          debts: prev.debts.map((item) =>
            item.id === debtId
              ? { ...item, payments: item.payments.filter((entry) => entry.id !== paymentId) }
              : item,
          ),
        };
      });
    },
    [mutate],
  );

  const addBill = useCallback(
    (input: Omit<Bill, 'id' | 'payments'>) => {
      notice.current = translate("bills.toastAdded");
      mutate((prev) => ({
        ...prev,
        bills: [...prev.bills, { ...input, id: createId('bill'), payments: [] }],
      }));
    },
    [mutate],
  );

  const updateBill = useCallback(
    (id: string, patch: Partial<Omit<Bill, 'id'>>) => {
      notice.current = translate("bills.toastUpdated");
      mutate((prev) => ({
        ...prev,
        bills: prev.bills.map((bill) => (bill.id === id ? { ...bill, ...patch } : bill)),
      }));
    },
    [mutate],
  );

  const deleteBill = useCallback(
    (id: string) => {
      notice.current = translate("bills.toastDeleted");
      mutate((prev) => ({ ...prev, bills: prev.bills.filter((bill) => bill.id !== id) }));
    },
    [mutate],
  );

  const payBill = useCallback(
    (billId: string, payment: BillPaymentInput) => {
      mutate((prev) => {
        const bill = prev.bills.find((item) => item.id === billId);
        if (!bill || !(payment.amount > 0) || payment.amount > billRemaining(bill, payment.periodKey)) return prev;
        const transactionId = createId('tx');
        const movement: Transaction = {
          id: transactionId,
          type: 'expense',
          amount: payment.amount,
          categoryId: bill.categoryId,
          accountId: payment.accountId,
          date: payment.paidDate,
          note: bill.name,
        };
        return {
          ...prev,
          transactions: [...prev.transactions, movement],
          bills: prev.bills.map((item) =>
            item.id === billId
              ? {
                  ...item,
                  payments: [
                    ...item.payments,
                    {
                      id: createId('pay'),
                      periodKey: payment.periodKey,
                      amount: payment.amount,
                      paidDate: payment.paidDate,
                      accountId: payment.accountId,
                      transactionId,
                    },
                  ],
                }
              : item,
          ),
        };
      });
    },
    [mutate],
  );

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      mutate((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
    },
    [mutate],
  );

  const upsertBudget = useCallback(
    (categoryId: string, budget: number | null) => {
      mutate((prev) => ({
        ...prev,
        categories: prev.categories.map((category) =>
          category.id === categoryId ? { ...category, budget } : category,
        ),
      }));
    },
    [mutate],
  );

  const addCategory = useCallback(
    (input: Omit<Category, 'id'>): Category => {
      const category: Category = { ...input, id: createId('cat') };
      mutate((prev) => ({ ...prev, categories: [...prev.categories, category] }));
      return category;
    },
    [mutate],
  );

  const updateCategory = useCallback(
    (id: string, patch: Partial<Omit<Category, 'id'>>) => {
      mutate((prev) => ({
        ...prev,
        categories: prev.categories.map((category) =>
          category.id === id ? { ...category, ...patch } : category,
        ),
      }));
    },
    [mutate],
  );

  const deleteCategory = useCallback((id: string) => {
    let removed = false;
    setData((prev) => {
      const target = prev.categories.find((category) => category.id === id);
      if (!target) return prev;
      const siblings = prev.categories.filter(
        (category) => category.type === target.type && category.id !== id,
      );
      // Never leave a type without a category: keep at least one.
      if (siblings.length === 0) return prev;
      const fallback =
        siblings.find((category) =>
          category.id === (target.type === 'expense' ? 'cat_other' : 'cat_extra'),
        ) ?? siblings[0];
      removed = true;
      return touch({
        ...prev,
        categories: prev.categories.filter((category) => category.id !== id),
        // Move historical movements safely to the fallback category.
        transactions: prev.transactions.map((tx) =>
          tx.categoryId === id ? { ...tx, categoryId: fallback.id } : tx,
        ),
        recurring: prev.recurring.map((rule) =>
          rule.categoryId === id ? { ...rule, categoryId: fallback.id } : rule,
        ),
      });
    });
    return removed;
  }, []);

  const migrateCardCategories = useCallback(
    (items: CardCategoryMigrationItem[]): CardCategoryMigrationResult => {
      const empty: CardCategoryMigrationResult = {
        accountsCreated: 0,
        movedTransactions: 0,
        deletedCategories: 0,
        accountIds: [],
      };
      if (items.length === 0) return empty;
      const { data: next, result } = applyCardCategoryMigration(data, items);
      if (result.accountsCreated === 0) return result;
      setData(touch(next));
      return result;
    },
    [data],
  );

  const loadDemo = useCallback(() => {
    const demo = demoLedgerPayload();
    mutate((prev) => ({
      ...prev,
      transactions: demo.transactions,
      recurring: demo.recurring,
      settings: { ...prev.settings, hasDemoData: true, onboarded: true },
    }));
  }, [mutate]);

  const resetAll = useCallback(() => {
    const next = touch(freshLedger());
    if (!persist(next, true)) return false;
    markExplicitCloudClear();
    setData(next);
    return true;
  }, [persist]);

  const startFresh = resetAll;

  const applyRemote = useCallback((snapshot: Partial<RemoteSnapshot>) => {
    const next = fromSnapshot(snapshot, data);
    if (!persist(next)) return false;
    setData(next);
    return true;
  }, [data, persist]);

  const restore = useCallback((snapshot: LedgerData) => {
    const next = touch({ ...snapshot, updatedAt: data.updatedAt });
    if (!persist(next)) return false;
    setData(next);
    return true;
  }, [data, persist]);

  const value = useMemo<LedgerContextValue>(
    () => ({
      data,
      ready,
      restore,
      previous: store.previous,
      addTransaction,
      addTransactions,
      updateTransaction,
      deleteTransaction,
      addTransfer,
      deleteTransfer,
      addAccount,
      updateAccount,
      deleteAccount,
      addRule,
      updateRule,
      deleteRule,
      addDebt,
      updateDebt,
      deleteDebt,
      addDebtPayment,
      deleteDebtPayment,
      addBill,
      updateBill,
      deleteBill,
      payBill,
      updateSettings,
      upsertBudget,
      addCategory,
      updateCategory,
      deleteCategory,
      migrateCardCategories,
      loadDemo,
      resetAll,
      startFresh,
      applyRemote,
    }),
    [
      data,
      ready,
      restore,
      store,
      addTransaction,
      addTransactions,
      updateTransaction,
      deleteTransaction,
      addTransfer,
      deleteTransfer,
      addAccount,
      updateAccount,
      deleteAccount,
      addRule,
      updateRule,
      deleteRule,
      addDebt,
      updateDebt,
      deleteDebt,
      addDebtPayment,
      deleteDebtPayment,
      addBill,
      updateBill,
      deleteBill,
      payBill,
      updateSettings,
      upsertBudget,
      addCategory,
      updateCategory,
      deleteCategory,
      migrateCardCategories,
      loadDemo,
      resetAll,
      startFresh,
      applyRemote,
    ],
  );

  return <LedgerContext.Provider value={value}>
    {!ready && <div role="alert" className="fixed inset-x-3 top-2 z-[100] mx-auto max-w-lg rounded-xl bg-red-800 p-4 text-center text-sm text-white shadow-xl">
      {status === 'conflict' ? 'تغيّرت البيانات في نافذة أخرى. صدّر تعديلاتك قبل إعادة التحميل.' :
        status === 'damaged' ? 'تعذّرت قراءة السجل. أوقفنا الحفظ لحماية النسخة الأصلية.' :
        'تعذّر الحفظ على الجهاز. لا تغلق الصفحة. وفّر مساحة ثم'}
      {status === 'unavailable' &&
      <button className="mx-2 underline" onClick={() => persist(data)}>أعد المحاولة</button>}
    </div>}
    {children}</LedgerContext.Provider>;
}

export function useLedger(): LedgerContextValue {
  const context = useContext(LedgerContext);
  if (!context) throw new Error('useLedger must be used inside LedgerProvider');
  return context;
}