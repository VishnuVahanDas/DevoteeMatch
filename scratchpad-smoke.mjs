import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:3055';
const shotDir = '/tmp/claude-0/-home-vishnuvahan-devoteematch/3ab88382-b559-40db-8fec-add91359cf82/scratchpad/shots';
await (await import('node:fs/promises')).mkdir(shotDir, { recursive: true });

const browser = await chromium.launch();
const errors = [];

async function login(page, email, password = 'test1234') {
  await page.goto(`${BASE}/login`);
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
}

// --- Step 1: admin suggests Gauranga to Tulasi ---
const adminCtx = await browser.newContext();
const admin = await adminCtx.newPage();
admin.on('console', (msg) => { if (msg.type() === 'error') errors.push(`[admin console] ${msg.text()}`); });
admin.on('pageerror', (err) => errors.push(`[admin pageerror] ${err.message}`));

await login(admin, 'temple-admin@test.dev');
await admin.goto(`${BASE}/dashboard/admin`);
await admin.waitForSelector('text=Gauranga Das', { timeout: 15000 });

// Find Gauranga's ProfileCard and click its Suggest to User button
const gaurangaCard = admin.locator('div.sacred-card', { hasText: 'Gauranga Das' }).first();
await gaurangaCard.locator('button:has-text("Suggest to User")').click();
await admin.waitForSelector('text=Suggest Gauranga Das to a devotee', { timeout: 5000 });
await admin.fill('input[placeholder="9876543210 or devotee@example.com"]', 'tulasi@test.dev');
await admin.click('button:has-text("Search")');
await admin.waitForSelector('text=Tulasi Priya Mataji', { timeout: 10000 });
await admin.screenshot({ path: `${shotDir}/01-admin-search-results.png`, fullPage: true });

const resultRow = admin.locator('div.rounded-xl', { hasText: 'Tulasi Priya Mataji' }).first();
await resultRow.locator('button:has-text("Suggest")').click();
await admin.waitForSelector('text=Suggested', { timeout: 10000 }).catch(() => {});
await admin.screenshot({ path: `${shotDir}/02-admin-after-suggest.png`, fullPage: true });

const toastText = await admin.locator('[data-sonner-toast], .sonner-toast, [role="status"]').allTextContents().catch(() => []);
console.log('Admin toast texts:', toastText);

await adminCtx.close();

// --- Step 2: log in as tulasi, check bell + notifications ---
const userCtx = await browser.newContext();
const user = await userCtx.newPage();
user.on('console', (msg) => { if (msg.type() === 'error') errors.push(`[tulasi console] ${msg.text()}`); });
user.on('pageerror', (err) => errors.push(`[tulasi pageerror] ${err.message}`));

await login(user, 'tulasi@test.dev');
await user.screenshot({ path: `${shotDir}/03-tulasi-dashboard.png`, fullPage: true });

const bellBadge = await user.locator('a[aria-label*="Notifications"] span').first().textContent().catch(() => null);
console.log('Bell unread badge text:', bellBadge);

await user.click('a[aria-label*="Notifications"]');
await user.waitForURL(/\/dashboard\/notifications/, { timeout: 10000 });
await user.waitForSelector('text=A profile has been recommended for you', { timeout: 10000 });
await user.screenshot({ path: `${shotDir}/04-tulasi-notifications.png`, fullPage: true });

await user.click('text=A profile has been recommended for you');
await user.waitForURL(/\/dashboard\/discover\//, { timeout: 15000 });
await user.waitForSelector('text=Recommended by Temple', { timeout: 10000 });
await user.screenshot({ path: `${shotDir}/05-tulasi-profile-badge.png`, fullPage: true });

// --- Step 3: discover list badge ---
await user.goto(`${BASE}/dashboard/discover`);
await user.waitForSelector('text=Gauranga Das', { timeout: 15000 });
const discoverBadge = await user.locator('text=Recommended by Temple').count();
console.log('Discover list "Recommended by Temple" badge count:', discoverBadge);
await user.screenshot({ path: `${shotDir}/06-tulasi-discover-list.png`, fullPage: true });

// --- Step 4: notifications now read ---
await user.goto(`${BASE}/dashboard/notifications`);
await user.waitForSelector('text=A profile has been recommended for you', { timeout: 10000 });
await user.screenshot({ path: `${shotDir}/07-tulasi-notifications-after.png`, fullPage: true });
const bellBadgeAfter = await user.locator('a[aria-label*="Notifications"] span').first().textContent().catch(() => null);
console.log('Bell unread badge text after reading:', bellBadgeAfter);

await userCtx.close();
await browser.close();

console.log('\n--- Console/page errors captured ---');
console.log(errors.length ? errors.join('\n') : 'none');
