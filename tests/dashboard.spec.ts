import { expect, test } from '@playwright/test';

// Run against a local Vite preview with MIZAN_PREVIEW_URL set to its origin.
const preview = process.env.MIZAN_PREVIEW_URL;
test.skip(!preview, 'Requires a running local preview');
test.use({ locale:'ar-EG', colorScheme:'light', serviceWorkers:'block' });

test('Arabic dashboard adapts to screen width and remembers appearance', async ({ page }) => {
  const origin = new URL(preview!).origin;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith('/api/')
      ? route.continue() : route.abort();
  });
  await page.goto(origin + '/?lang=ar');
  const toggle = page.getByRole('button', { name:'الوضع الليلي' });
  await expect(toggle).toBeVisible();
  await page.waitForFunction(() => localStorage.getItem('mizan.ledger.v3') !== null);
  await page.evaluate(() => {
    const key = 'mizan.ledger.v3';
    const ledger = JSON.parse(localStorage.getItem(key)!);
    const now = new Date();
    ledger.transactions = [{
      id:'sample', type:'income', amount:500, accountId:ledger.accounts[0].id,
      categoryId:'cat_extra', note:'', date:new Date(now.getFullYear(),now.getMonth(),5).toISOString().slice(0,10),
    }];
    localStorage.setItem(key,JSON.stringify(ledger));
  });
  await page.reload();
  await page.getByRole('button',{name:'رسم خطي'}).click();
  await expect(page.locator('.recharts-line').first()).toBeVisible();
  await toggle.click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  for (const width of [1360,820,390,320]) {
    await page.setViewportSize({width,height:850});
    await expect(page.locator('nav:visible a[href="/accounts"]').first()).toBeVisible();
    await expect.poll(() => page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.reload();
  await expect(page.getByRole('button',{name:'الوضع الفاتح'})).toBeVisible();
  await page.getByRole('button',{name:'الوضع الفاتح'}).click();
  await expect(toggle).toBeVisible();
});
