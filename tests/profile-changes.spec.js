// tests/profile-changes.spec.js
// Edits made by a temple-verified devotee must stay invisible to others until a
// temple admin re-approves them; rejected edits never go public.
import { test, expect } from '@playwright/test';
import { TEST_USERS, ADMIN_TEST_USER, login } from './helpers';

test.describe.configure({ mode: 'serial', timeout: 180 * 1000 });

const subject = TEST_USERS.female2; // temple_verified in the seed
const viewer = TEST_USERS.male;
// Separate temple-verified user for the second test: updateProfile is rate
// limited to 5 saves/minute per user, and the first test already makes 4.
const staleSubject = TEST_USERS.male2;

async function newUserPage(browser, user) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, user);
  return { context, page };
}

async function saveBio(page, bio) {
  await page.goto('/dashboard/profile');
  // Wait for hydration so React doesn't race the typed value.
  await page.waitForLoadState('networkidle');
  const textarea = page.locator('textarea[name=bio]');
  await textarea.fill(bio);
  await expect(textarea).toHaveValue(bio);
  await page.getByRole('button', { name: /save changes/i }).click();
  await page.waitForURL(/\/dashboard\/profile\?saved=/);
}

function changeCard(adminPage, user = subject) {
  return adminPage.locator('.sacred-card').filter({ hasText: user.email });
}

test('verified profile edits wait for temple approval', async ({ browser }) => {
  const devotee = await newUserPage(browser, subject);
  const admin = await newUserPage(browser, ADMIN_TEST_USER);
  const other = await newUserPage(browser, viewer);

  try {
    await devotee.page.goto('/dashboard/profile');
    const originalBio = await devotee.page.locator('textarea[name=bio]').inputValue();
    const proposedBio = `Pending bio ${Date.now()}`;

    // 1. Devotee edits: saved as pending, and their own form keeps the new value.
    await saveBio(devotee.page, proposedBio);
    await expect(devotee.page).toHaveURL(/saved=pending/);
    await expect(devotee.page.getByText(/changes awaiting temple review/i)).toBeVisible();
    await expect(devotee.page.locator('textarea[name=bio]')).toHaveValue(proposedBio);

    // 2. Admin sees the before/after diff.
    await admin.page.goto('/dashboard/admin/changes');
    const card = changeCard(admin.page);
    await expect(card).toBeVisible();
    await expect(card.getByRole('cell', { name: proposedBio })).toBeVisible();
    const profileHref = await card.getByRole('link', { name: /view approved profile/i }).getAttribute('href');

    // 3. Other devotees still see the approved bio.
    await other.page.goto(profileHref);
    await expect(other.page.getByText(proposedBio)).toHaveCount(0);

    // 4. Approve -> now public.
    await card.getByRole('button', { name: /approve all/i }).click();
    await admin.page.waitForURL(/approved=1/);
    await other.page.reload();
    await expect(other.page.getByText(proposedBio)).toBeVisible();

    // 5. Next edit is rejected with a reason -> stays private, devotee is told why.
    const rejectedBio = `Rejected bio ${Date.now()}`;
    await saveBio(devotee.page, rejectedBio);
    await admin.page.goto('/dashboard/admin/changes');
    const rejectCard = changeCard(admin.page);
    await rejectCard.getByText(/reject…/i).click();
    await rejectCard.locator('textarea[name=reason]').fill('Please keep the bio about your devotional life');
    await rejectCard.getByRole('button', { name: /reject changes/i }).click();
    await admin.page.waitForURL(/rejected=1/);

    await other.page.reload();
    await expect(other.page.getByText(rejectedBio)).toHaveCount(0);
    await expect(other.page.getByText(proposedBio)).toBeVisible();

    await devotee.page.goto('/dashboard/profile');
    await expect(devotee.page.getByText(/were not approved/i)).toBeVisible();
    await expect(devotee.page.getByText(/keep the bio about your devotional life/i)).toBeVisible();
    await expect(devotee.page.locator('textarea[name=bio]')).toHaveValue(proposedBio);

    // 6. Withdraw: a pending edit can be discarded by the devotee.
    await saveBio(devotee.page, `Withdrawn bio ${Date.now()}`);
    await devotee.page.getByRole('button', { name: /withdraw edits/i }).click();
    await devotee.page.waitForURL(/withdrawn=1/);
    await expect(devotee.page.locator('textarea[name=bio]')).toHaveValue(proposedBio);

    // Restore the seeded bio so the suite stays idempotent.
    await saveBio(devotee.page, originalBio);
    await admin.page.goto('/dashboard/admin/changes');
    await changeCard(admin.page).getByRole('button', { name: /approve all/i }).click();
    await admin.page.waitForURL(/approved=1/);
  } finally {
    await Promise.all([devotee.context.close(), admin.context.close(), other.context.close()]);
  }
});

test('stale review is refused when the devotee edits again mid-review', async ({ browser }) => {
  const devotee = await newUserPage(browser, staleSubject);
  const admin = await newUserPage(browser, ADMIN_TEST_USER);

  try {
    await devotee.page.goto('/dashboard/profile');
    const originalBio = await devotee.page.locator('textarea[name=bio]').inputValue();

    await saveBio(devotee.page, `First draft ${Date.now()}`);
    await admin.page.goto('/dashboard/admin/changes');
    const card = changeCard(admin.page, staleSubject);
    await expect(card).toBeVisible();

    // Devotee changes it again while the admin has the old version on screen.
    const secondDraft = `Second draft ${Date.now()}`;
    await saveBio(devotee.page, secondDraft);

    await card.getByRole('button', { name: /approve all/i }).click();
    await admin.page.waitForURL(/error=stale/);
    await expect(changeCard(admin.page, staleSubject).getByRole('cell', { name: secondDraft })).toBeVisible();

    // Clean up.
    await saveBio(devotee.page, originalBio);
    await devotee.page.goto('/dashboard/profile');
    const withdraw = devotee.page.getByRole('button', { name: /withdraw edits/i });
    if (await withdraw.isVisible()) await withdraw.click();
  } finally {
    await Promise.all([devotee.context.close(), admin.context.close()]);
  }
});
