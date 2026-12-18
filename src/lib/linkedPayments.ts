import type { LedgerData, Transaction } from './ledger';

type Edit = Omit<Transaction, 'id'>;

/** Preserve the original billing period even if the bank posting date changes. */
export function paymentLimit(data: LedgerData, id: string): number | null {
  for (const bill of data.bills) {
    const linked = bill.payments.find(p => p.transactionId === id);
    if (!linked) continue;
    const others = bill.payments.filter(p =>
      p.periodKey === linked.periodKey && p.transactionId !== id);
    return Math.max(0, Math.round((bill.amount - others.reduce((sum, p) => sum + p.amount, 0)) * 100) / 100);
  }
  for (const debt of data.debts) {
    if (!debt.payments.some(p => p.movementId === id)) continue;
    const others = debt.payments.filter(p => p.movementId !== id);
    return Math.max(0, Math.round((debt.amount - others.reduce((sum, p) => sum + p.amount, 0)) * 100) / 100);
  }
  return null;
}

export function reviseMovement(data: LedgerData, id: string, edit?: Edit): LedgerData {
  const original = data.transactions.find(tx => tx.id === id);
  if (!original) return data;
  if (edit) {
    const limit = paymentLimit(data, id);
    if (limit !== null && (edit.type !== original.type || edit.amount > limit)) return data;
  }
  return {
    ...data,
    transactions: edit
      ? data.transactions.map(tx => tx.id === id ? {...tx, ...edit, id} : tx)
      : data.transactions.filter(tx => tx.id !== id),
    bills: data.bills.map(bill => ({
      ...bill,
      payments: edit
        ? bill.payments.map(p => p.transactionId === id
          ? {...p, amount:edit.amount, paidDate:edit.date, accountId:edit.accountId} : p)
        : bill.payments.filter(p => p.transactionId !== id),
    })),
    debts: data.debts.map(debt => ({
      ...debt,
      movementId: !edit && debt.movementId === id ? null : debt.movementId,
      payments: edit
        ? debt.payments.map(p => p.movementId === id
          ? {...p, amount:edit.amount, date:edit.date} : p)
        : debt.payments.filter(p => p.movementId !== id),
    })),
  };
}
