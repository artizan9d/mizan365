import { test, expect } from '@playwright/test';
import { EMPTY_LEDGER, type Debt } from '../src/lib/ledger';
import { debtDue } from '../src/lib/calc';
import { reminders } from '../src/lib/calendar';
const debt: Debt = {
  id: 'a',
  direction: 'owed_by_me',
  kind: 'loan',
  counterparty: 'A',
  note: '',
  amount: 100,
  installments: 3,
  monthlySchedule: true,
  dueDate: '2028-01-31',
  startDate: '2028-01-01',
  payments: [],
};
test('cent allocation, leap year, partial repayment and legacy date', () => {
  expect(debtDue(debt, '2028-02')).toEqual({
    date: '2028-02-29',
    number: 2,
    amount: 33.34,
  });
  expect(debtDue(debt, '2028-03')?.amount).toBe(33.33);
  expect(debtDue({ ...debt, monthlySchedule: false })?.amount).toBe(100);
  expect(
    debtDue({
      ...debt,
      payments: [{ id: 'p', date: '2028-01-30', note: '', amount: 40 }],
    })?.amount,
  ).toBe(26.67);
});
test('early bill settlement removes cross-year reminder', () => {
  const bill = {
    id: 'b',
    name: 'B',
    active: true,
    dueDate: '2028-01-01',
    dueDay: 1,
    frequency: 'once' as const,
    amount: 100,
    categoryId: 'x',
    payments: [],
  };
  expect(
    reminders({ ...EMPTY_LEDGER, bills: [bill] }, '2027-12-31').items,
  ).toHaveLength(1);
  expect(
    reminders(
      {
        ...EMPTY_LEDGER,
        bills: [
          {
            ...bill,
            payments: [
              {
                id: 'p',
                amount: 100,
                paidDate: '2027-12-30',
                accountId: 'x',
                periodKey: '2028-01',
              },
            ],
          },
        ],
      },
      '2027-12-31',
    ).items,
  ).toHaveLength(0);
});
test('mobile calendar saves lead time', async ({ page }) => {
  const url = process.env.MIZAN_PREVIEW_URL;
  test.skip(!url, 'Requires local preview');
  await page.route('**/*', (r) =>
    r.request().url().startsWith(url!) ? r.continue() : r.abort(),
  );
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(url + '/?lang=ar');
  await page.locator('a[href="/calendar"]').first().click();
  const select = page.locator('main select').first();
  await select.selectOption('7');
  await expect(select).toHaveValue('7');
  await page.reload();
  await expect(select).toHaveValue('7');
  await page.getByRole('button', { name: 'الشهر السابق' }).first().click();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
test('budget threshold includes 85 percent', () => {
  const data = {
    ...EMPTY_LEDGER,
    categories: [{ ...EMPTY_LEDGER.categories[0], budget: 100 }],
    transactions: [
      {
        id: '1',
        amount: 85,
        date: '2028-01-01',
        categoryId: EMPTY_LEDGER.categories[0].id,
        accountId: EMPTY_LEDGER.accounts[0].id,
        type: 'expense' as const,
        note: '',
      },
    ],
  };
  expect(reminders(data, '2028-01-01').budgets).toHaveLength(1);
  data.transactions[0].amount = 84.99;
  expect(reminders(data, '2028-01-01').budgets).toHaveLength(0);
});
test('mobile amounts fit and gradient cards use white text', async ({
  page,
}) => {
  const url = process.env.MIZAN_PREVIEW_URL;
  test.skip(!url, 'Requires local preview');
  await page.route('**/*', (r) =>
    r.request().url().startsWith(url!) ? r.continue() : r.abort(),
  );
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(url + '/transactions?lang=ar');
  await page.locator('main h1').waitFor();
  const data = {
    ...EMPTY_LEDGER,
    settings: { ...EMPTY_LEDGER.settings, currency: 'BRL', onboarded: true },
    transactions: [
      {
        id: '1',
        amount: 2464.66,
        date: new Date().toISOString().slice(0, 10),
        categoryId: EMPTY_LEDGER.categories[0].id,
        accountId: EMPTY_LEDGER.accounts[0].id,
        type: 'expense',
        note: 'مستحقات بطاقة ائتمان',
      },
    ],
  };
  await page.evaluate(
    (d) => localStorage.setItem('mizan.ledger.v3', JSON.stringify(d)),
    data,
  );
  await page.reload();
  await expect(page.getByText('مستحقات بطاقة ائتمان').first()).toBeVisible();
  for (const path of ['transactions', 'budgets']) {
    if (path === 'budgets') await page.goto(url + '/budgets?lang=ar');
    const card = page.locator('main [class*="07261d"]').first();
    await card.waitFor();
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await expect(card).toHaveCSS('color', 'rgb(255, 255, 255)');
    expect(
      await card
        .locator('.num')
        .evaluateAll((els) =>
          els.every((el) => el.scrollWidth <= el.clientWidth + 1),
        ),
    ).toBeTruthy();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  }
});
