import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('response', async (r) => {
  if (r.url().includes('/api/auth')) {
    let body = '';
    try { body = (await r.text()).slice(0, 300); } catch {}
    console.log('[auth-resp]', r.status(), r.url(), body);
  }
});
await page.goto('http://127.0.0.1:3055/login', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.fill('input[type="email"]', 'temple-admin@test.dev');
await page.fill('input[type="password"]', 'test1234');
await page.click('button[type="submit"]');
await page.waitForTimeout(4000);
console.log('URL after submit:', page.url());
await browser.close();
