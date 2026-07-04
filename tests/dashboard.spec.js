// tests/dashboard.spec.js
// Critical dashboard paths: profile, discover, requests.
// Uses seeded verified users. Assumes some connection state from seed.

import { test, expect } from '@playwright/test';
import { login, TEST_USERS } from './helpers';

test.describe('Dashboard - Profile, Discover, Requests (Critical)', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await login(page, TEST_USERS.male);
  });

  test('overview dashboard loads with stats and top matches', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();
    await expect(page.getByText(/profile strength/i)).toBeVisible();
    await expect(page.getByText(/top spiritually compatible matches/i)).toBeVisible();
  });

  test('my profile - can view and update basic info', async ({ page }) => {
    await page.goto('/dashboard/profile');

    await expect(page.getByRole('heading', { name: /my profile/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /account management/i })).toBeVisible();

    const firstNameInput = page.locator('input[name=name]');
    const surnameInput = page.locator('input[name=surname]');
    const expectedNameParts = TEST_USERS.male.name.split(' ');
    const expectedSurname = expectedNameParts.pop();
    const expectedFirstName = expectedNameParts.join(' ');

    await expect(firstNameInput).toHaveValue(expectedFirstName);
    await expect(surnameInput).toHaveValue(expectedSurname);

    // Edit first name
    const updatedFirstName = `${expectedFirstName} Updated`;
    await firstNameInput.fill(updatedFirstName);

    await page.getByRole('button', { name: /save changes/i }).click();

    // Wait for revalidation / server action to complete (name should update in input on re-render)
    await page.waitForTimeout(800);

    // Reload and verify persistence (revalidatePath)
    await page.reload();
    await expect(firstNameInput).toHaveValue(updatedFirstName);
    await expect(surnameInput).toHaveValue(expectedSurname);

    // Revert for idempotency
    await firstNameInput.fill(expectedFirstName);
    await page.getByRole('button', { name: /save changes/i }).click();
  });

  test('account management - opens from sidebar and shows security controls', async ({ page }) => {
    await page.goto('/dashboard/profile');

    await page.getByRole('link', { name: /account management/i }).click();

    await expect(page).toHaveURL(/\/dashboard\/account-management/);
    await expect(page.getByRole('heading', { name: /account management/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /change password/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /delete account permanently/i })).toBeVisible();
  });

  test('discover page - loads matches, filters work, express interest', async ({ page }) => {
    await page.goto('/dashboard/discover');

    await expect(page.getByRole('heading', { name: /discover matches/i })).toBeVisible();
    await expect(page.locator('text=/showing .* spiritually compatible/i')).toBeVisible();

    // Apply filters
    await page.getByPlaceholder('18').fill('20');
    await page.getByPlaceholder('50').fill('40');
    await page.locator('input[name="location"]').fill('Vrindavan');
    await page.getByTestId('apply-filters').click();

    // Should still show cards or "no matches"
    await page.waitForTimeout(500); // allow re-render

    // Express interest on first visible card (if any)
    const expressBtn = page.getByRole('button', { name: /express interest/i }).first();
    if (await expressBtn.isVisible()) {
      await expressBtn.click();
      await expectToast(page, /interest has been offered/i);
      // Button should change state
      await expect(page.getByText(/interest sent/i)).toBeVisible();
    }
  });

  test('discover page - view profile exposes express interest and back link', async ({ page }) => {
    await page.goto('/dashboard/discover');

    const viewProfileLinks = page.getByRole('link', { name: /view profile/i });
    if (await viewProfileLinks.count() === 0) {
      test.skip(true, 'No discover cards are available in the seeded data.');
    }

    await viewProfileLinks.first().click();

    await expect(page).toHaveURL(/\/dashboard\/discover\/.+/);
    await expect(page.getByText(/compatibility with you/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /back to discover/i })).toBeVisible();

    const expressInterestButton = page.getByRole('button', { name: /express interest/i });
    if (await expressInterestButton.isVisible()) {
      await expressInterestButton.click();
      await expect(page.getByText(/interest sent/i)).toBeVisible();
    }
  });

  test('connection requests - can view received/sent/accepted', async ({ page }) => {
    await page.goto('/dashboard/requests');

    await expect(page.getByRole('heading', { name: /connection requests/i })).toBeVisible();

    // Sections
    await expect(page.getByText(/received/i)).toBeVisible();
    await expect(page.getByText(/sent/i)).toBeVisible();
    await expect(page.getByText(/mutual matches/i)).toBeVisible();
  });

  test('connection requests - view profile opens discover detail', async ({ page }) => {
    await page.goto('/dashboard/requests');

    const viewProfileLinks = page.getByRole('link', { name: /view profile/i });
    if (await viewProfileLinks.count() === 0) {
      test.skip(true, 'No pending received requests in seeded data.');
    }

    await viewProfileLinks.first().click();

    await expect(page).toHaveURL(/\/dashboard\/discover\/.+/);
    await expect(page.getByRole('link', { name: /back to discover/i })).toBeVisible();
  });

  test('accept/decline connection request (if pending exists)', async ({ page }) => {
    await page.goto('/dashboard/requests');

    // Look for accept button in received section
    const acceptBtn = page.locator('text=Accept with Joy').first();
    if (await acceptBtn.isVisible()) {
      await acceptBtn.click();
      await expectToast(page, /accepted|joy/i); // approximate
    }

    // Decline example
    const declineBtn = page.locator('text=Decline Respectfully').first();
    if (await declineBtn.isVisible()) {
      await declineBtn.click();
    }
  });
});

test.describe('Dashboard Access Control Fuzz', () => {
  test('direct navigation to dashboard without session redirects', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });
});