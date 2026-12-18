import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

test('production entry stays under 250 KiB gzipped', () => {
  test.skip(!existsSync('dist/index.html'), 'Run npm run build first');
  const html = readFileSync('dist/index.html', 'utf8');
  const scripts = new Set(Array.from(html.matchAll(/"(\/assets\/[^"]+\.js)"/g), m => m[1]));
  expect(scripts.size).toBeGreaterThan(0);
  const bytes = [...scripts].reduce((total, file) =>
    total + gzipSync(readFileSync('dist' + file), {level: 6}).length, 0);
  expect(bytes).toBeLessThan(250 * 1024);
});
