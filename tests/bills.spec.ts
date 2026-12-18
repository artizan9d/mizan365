import { test, expect } from '@playwright/test';
import { billDueDate, isBillDueIn, isBillPaidIn, billRemaining } from '../src/lib/calc';
import type { Bill } from '../src/lib/ledger';

const bill: Bill = {
  id:'a', name:'Water', frequency:'yearly', amount:120, active:true,
  dueDate:'2024-02-29', dueDay:29, categoryId:'water', payments:[],
};

test('annual billing starts on the original date and clamps leap days', () => {
  expect(isBillDueIn(bill,'2023-02')).toBe(false);
  expect(billDueDate(bill,'2025-02')).toBe('2025-02-28');
  expect(billDueDate(bill,'2028-02')).toBe('2028-02-29');
  expect(isBillDueIn({...bill,frequency:'once'},'2025-02')).toBe(false);
});

test('payments reduce only their own period until settled', () => {
  const payment = { id:'p', amount:30, periodKey:'2025-02', paidDate:'2025-02-10',
    accountId:'cash', transactionId:'tx' };
  const partial = {...bill, payments:[payment]};
  expect(billRemaining(partial,'2025-02')).toBe(90);
  expect(isBillPaidIn(partial,'2025-02')).toBe(false);
  expect(billRemaining(partial,'2026-02')).toBe(120);
  expect(isBillPaidIn({...bill,payments:[payment,{...payment,id:'q',amount:90,transactionId:'tx2'}]},'2025-02')).toBe(true);
});
