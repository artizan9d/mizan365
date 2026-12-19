import { test, expect } from '@playwright/test';
import { EMPTY_LEDGER, type Account, type Debt, type LedgerData, type Transaction } from '../src/lib/ledger';
import {
  accountsOverview, monthlyDuesForecast, billRemaining, debtInstallmentsPaid, debtRemaining, monthSummary,
  portfolioTotals, totalBalance,
} from '../src/lib/calc';
import { paymentLimit, reviseMovement } from '../src/lib/linkedPayments';
import { parseBackupFile } from '../src/lib/storage';

const date = '2026-02-01';
const month = '2026-02';
const account = (id: string, kind: Account['kind'], openingBalance = 0): Account => ({
  id, kind, openingBalance, name:id, color:'#123456', note:'',
});
const expense: Transaction = {
  type:'expense', id:'tx', accountId:'cash', categoryId:'water', amount:30, date, note:'',
};
const debt: Debt = {
  id:'loan', direction:'owed_by_me', kind:'loan', counterparty:'Bank', amount:100,
  installments:3, startDate:date, dueDate:null, note:'',
  payments:[{id:'p', amount:30, movementId:'tx', date, note:''}],
};

test('transfers conserve net worth and excluded balances survive reload', () => {
  const data = {
    ...EMPTY_LEDGER,
    accounts:[account('cash','cash',100), account('wallet','wallet'),
      {...account('hidden','bank',150), includeInTotal:false}],
    transfers:[{id:'move', fromAccountId:'cash', toAccountId:'wallet', amount:20.15,date,note:''}],
  };
  const rows = accountsOverview(data,month);
  expect(rows.map(r=>r.balance)).toEqual([79.85,20.15,150]);
  expect(totalBalance(data)).toBe(100);
  expect(portfolioTotals(rows).liquidity).toBe(100);
  const restored = parseBackupFile(JSON.stringify(data))!;
  expect(restored.accounts[2].openingBalance).toBe(150);
  expect(totalBalance(restored)).toBe(100);
});

test('card limits are independent and repayments do not count as new expenses', () => {
  const data = {
    accounts:[account('cash','cash',100), ...['one','two'].map(id=>({...account(id,'credit'),creditLimit:100}))],
    transactions:[{...expense, accountId:'one', amount:150}],
    transfers:[{id:'move',fromAccountId:'cash',toAccountId:'one',amount:30,date,note:''}],
  };
  expect(portfolioTotals(accountsOverview(data,month))).toEqual({
    liquidity:70,cardOutstandingTotal:120,cardAvailable:100,cardLimitTotal:200,
  });
  expect(totalBalance(data)).toBe(-50);
  expect(monthSummary(data.transactions,month,data.accounts).expense).toBe(150);
});

test('only completed instalments count and deleting a payment reopens the debt', () => {
  const data = {...EMPTY_LEDGER,debts:[debt],transactions:[expense]};
  expect(debtInstallmentsPaid(debt)).toBe(0);
  const edited = reviseMovement(data,'tx',{...expense, amount:33.33});
  expect(debtInstallmentsPaid(edited.debts[0])).toBe(1);
  expect(debtRemaining(edited.debts[0])).toBe(66.67);
  expect(debtRemaining(reviseMovement(edited,'tx').debts[0])).toBe(100);
});

test('bill payment edits retain the due period and respect the other payments', () => {
  const pay = {id:'p',periodKey:month,paidDate:date,amount:30,accountId:'cash',transactionId:'tx'};
  const data: LedgerData = {...EMPTY_LEDGER, transactions:[expense], bills:[{
    id:'b',name:'Water',amount:100,categoryId:'water',active:true,dueDay:1,dueDate:null,
    frequency:'monthly',payments:[pay,{...pay,id:'q',transactionId:'other',amount:20}],
  }]};
  expect(paymentLimit(data,'tx')).toBe(80);
  expect(reviseMovement(data,'tx',{...expense,amount:81})).toBe(data);
  expect(reviseMovement(data,'tx',{...expense,type:'income'})).toBe(data);
  const edited = reviseMovement(data,'tx',{...expense,date:'2026-03-01',amount:80,accountId:'bank'});
  expect(billRemaining(edited.bills[0],month)).toBe(0);
  expect(edited.bills[0].payments[0]).toMatchObject({accountId:'bank',paidDate:'2026-03-01'});
  expect(billRemaining(reviseMovement(edited,'tx').bills[0],month)).toBe(80);
});

test('statement entered on the 28th stays in December and settlements reduce it only once', () => {
  const card = {...account('itau','credit'), statementClosingDay:21, statementDueDay:28};
  const statement = {...expense, accountId:card.id, note:'مستحقات بطاقة إيتاو', date:'2026-12-28', amount:1765};
  const data: LedgerData = {...EMPTY_LEDGER, accounts:[account('cash','cash'),card],transactions:[statement]};
  const dues = () => monthlyDuesForecast(data,2,'2026-12').flatMap(m=>m.items).map(i=>[i.date,i.amount]);
  expect(dues()).toEqual([['2026-12-28',1765]]);
  card.includeInTotal=false;
  expect(dues()).toEqual([['2026-12-28',1765]]);
  card.includeInTotal=true;
  data.transactions.push({...statement,id:'purchase',note:'shop',amount:100});
  data.transactions.push({...statement,id:'included',date:'2026-12-19',note:'shop',amount:80});
  expect(dues()).toEqual([['2026-12-28',1765],['2027-01-28',100]]);
  data.transfers=[{id:'p',fromAccountId:'cash',toAccountId:'itau',date:'2026-12-28',amount:765,note:''}];
  expect(dues()).toEqual([['2026-12-28',1000],['2027-01-28',100]]);
  data.transfers[0].amount=1765;
  expect(dues()).toEqual([['2027-01-28',100]]);
  data.transfers=[];
  data.transactions=[{...statement,cardStatement:false}];
  expect(dues()).toEqual([['2027-01-28',1765]]);
});
