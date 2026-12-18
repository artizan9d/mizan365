import { test, expect } from '@playwright/test';
import { annualReport, goalPlan, outlook } from '../src/lib/reports';
import { EMPTY_LEDGER, type LedgerData } from '../src/lib/ledger';
import {
  buildBackupFile,
  isEmptyLedger,
  parseBackupFile,
  toSnapshot,
  fromSnapshot,
} from '../src/lib/storage';

const goal = { id: 'one', name: 'احتياطي', target: 1000, saved: 200, deadline: '2027-02' };
test('monthly contribution includes both endpoints and rounds up to the nearest cent', () => {
  expect(goalPlan(goal, '2026-12')).toEqual({ remaining: 800, progress: 20, monthly: 266.67 });
  expect(goalPlan(goal, '2027-03').monthly).toBeNull();
  expect(goalPlan({ ...goal, saved: 1200 }, '2027-01').remaining).toBe(0);
});

test('goals alone survive backup and sync and never create movements', () => {
  const data = { ...EMPTY_LEDGER, settings: { ...EMPTY_LEDGER.settings, goals: [goal] } };
  expect(isEmptyLedger(data)).toBe(false);
  const copy = parseBackupFile(JSON.stringify(buildBackupFile(data)))!;
  expect(copy.settings.goals).toEqual([goal]);
  expect(fromSnapshot(toSnapshot(copy), EMPTY_LEDGER).settings.goals).toEqual([goal]);
  expect(copy.transactions).toHaveLength(0);
  expect(parseBackupFile(JSON.stringify({ ...data, settings: { goals: [goal, goal] } }))).toBeNull();
});

test('annual and liquidity reports exclude hidden accounts and respect year boundaries', () => {
  const account = EMPTY_LEDGER.accounts[0];
  const tx = {
    id: 'x',
    accountId: account.id,
    amount: 200,
    type: 'income' as const,
    note: '',
    date: '2026-12-12',
    categoryId: 'cat_extra',
  };
  const data: LedgerData = {
    ...EMPTY_LEDGER,
    accounts: [account, { ...account, id: 'hidden', includeInTotal: false }],
    transactions: [
      tx,
      { ...tx, id: 'b', type: 'expense', amount: 50 },
      { ...tx, id: 'c', accountId: 'hidden' },
      { ...tx, id: 'd', date: '2025-12-12' },
    ],
  };
  expect(annualReport(data, 2026)).toMatchObject({ income: 200, expense: 50, net: 150, rate: 0.75 });
  expect(annualReport(data, 2024).rate).toBeNull();
  expect(outlook(data, '2027-01')).toMatchObject({
    historyCount: 1,
    averageExpense: 50,
    averageIncome: 200,
  });
});

test('goal tracking and Excel export on a small screen', async ({ page }) => {
  const preview = process.env.MIZAN_PREVIEW_URL;
  test.skip(!preview, 'Requires local preview');
  const origin = new URL(preview!).origin;
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto(origin + '/?lang=ar');
  await page.getByRole('link', { name: 'التقارير والأهداف' }).click();
  await page.getByRole('button', { name: 'هدف جديد' }).click();
  await page.locator('input[name=name]').fill('صندوق الطوارئ');
  await page.locator('input[name=target]').fill('5000');
  await page.locator('input[name=saved]').fill('1000');
  await page.getByRole('button', { name: 'حفظ الهدف' }).click();
  await expect(page.getByText('صندوق الطوارئ')).toBeVisible();
  await page.reload();
  await expect(page.getByText('صندوق الطوارئ')).toBeVisible();
  expect(await page.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Excel' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
});
