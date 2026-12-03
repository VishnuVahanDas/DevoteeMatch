// tests/helpers.js
// Shared helpers for DevoteeMatch Playwright E2E tests.
// Uses seeded test accounts (approved public accounts + one temple-pending review account)
// from prisma/seed.js.
// Note: New approval flow means unapproved users (verified but verificationStatus !== 'temple_verified')
// stay locked out of discovery, interests, requests, and messaging until temple approval.

export const TEST_USERS = {
  male: {
    email: 'demo-male@test.dev',
    password: process.env.TEST_PASSWORD || 'test1234',
    name: 'Prabhuji (Test Account)',
  },
  female: {
    email: 'demo-female@test.dev',
    password: process.env.TEST_PASSWORD || 'test1234',
    name: 'Mataji (Test Account)',
  },
  // Additional for fuzz / multi-user — NOT seeded any more; only exist in a
  // local throwaway DB. Never create these in production.
  male2: {
    email: 'gauranga@test.dev',
    password: 'test1234',
    name: 'Gauranga Das',
  },
  female2: {
    email: 'lalita@test.dev',
    password: 'test1234',
    name: 'Lalita Sundari Mataji',
  },
};

// There is no seeded temple admin (temple-admin@test.dev was retired and must
// not be recreated). Admin specs need a real temple authority in a LOCAL
// throwaway database, passed in via TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD.
export const ADMIN_TEST_USER = {
  email: process.env.TEST_ADMIN_EMAIL || '',
  password: process.env.TEST_ADMIN_PASSWORD || '',
  name: '',
};

export const PENDING_TEST_USERS = {
  unverified: {
    email: 'unverified@test.dev',
    password: 'test1234',
    name: 'Pending Verify Das',
  },
};

/**
 * Logs in a user.
 * Uses API request + sets cookie to avoid flakiness with client auth library and origin checks in tests.
 */
export async function login(page, { email, password }) {
  // Perform login via request to get the session cookie reliably
  const loginResponse = await page.request.post('/api/auth/sign-in/email', {
    data: { email, password },
    headers: {
      'Content-Type': 'application/json',
      'Origin': new URL(process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000').origin,
    },
  });

  if (!loginResponse.ok()) {
    const body = await loginResponse.text();
    throw new Error(`Login API failed: ${loginResponse.status()} ${body}`);
  }

  // Now navigate to dashboard; the cookie from the response should be in the context for page requests
  // (Playwright request context shares cookies with browser context in recent versions, but to be sure we goto)
  await page.goto('/dashboard');

  // Wait for successful dashboard load
  await page.waitForURL(/\/dashboard/);
  await page.getByText(/Hare Krishna, /i).waitFor({ state: 'visible' });
  // Ensure sidebar and sign out are ready for subsequent actions like logout
  await page.locator('aside').waitFor({ state: 'visible' });
}

/**
 * Logs out (via sign out button in sidebar).
 */
export async function logout(page) {
  // Wait for sidebar to be ready
  await page.locator('aside').waitFor({ state: 'visible' });
  const signOut = page.getByRole('button', { name: /sign out/i });
  if (await signOut.isVisible()) {
    await signOut.click();
    await page.waitForURL(/\/login/);
  } else {
    // Fallback
    await page.goto('/login');
    await page.waitForURL(/\/login/);
  }
}

/**
 * Quick guard: ensure we are logged in by visiting dashboard.
 */
export async function ensureLoggedIn(page, user = TEST_USERS.male) {
  await page.goto('/dashboard');
  if (await page.getByText(/please log in/i).isVisible()) {
    await login(page, user);
  }
}

/**
 * Fill signup form with valid data (for positive path) + optional overrides.
 * Does NOT submit.
 */
export async function fillSignupForm(page, overrides = {}) {
  const firstName = overrides.firstName ?? overrides.name ?? 'Test';
  const surname = overrides.surname ?? 'Devotee';
  const data = {
    ...overrides,
    firstName,
    surname,
    name: `${firstName} ${surname}`.trim(),
    email: overrides.email ?? `test-${Date.now()}@example.com`,
    password: overrides.password ?? 'SecurePass123!',
    gender: overrides.gender ?? 'male',
    dob: overrides.dob ?? '1995-06-15',
    location: overrides.location ?? 'Vrindavan',
    temple: overrides.temple ?? 'ISKCON Vrindavan',
  };

  await page.getByRole('button', { name: /create sacred profile/i }).waitFor({ state: 'visible' });
  await page.getByLabel(/first name/i).fill(data.firstName);
  await page.getByLabel(/surname/i).fill(data.surname);
  await page.getByLabel(/email address/i).fill(data.email);
  await page.getByLabel(/^password$/i).fill(data.password);
  await page.locator('select[name="gender"]').selectOption(data.gender);
  await page.getByLabel(/date of birth/i).fill(data.dob);
  await page.getByLabel(/current city/i).fill(data.location);
  if (data.temple) {
    await page.getByLabel(/primary iskcon/i).fill(data.temple);
  }
  return data;
}

/**
 * Generate fuzzed inputs for security testing.
 */
export function getFuzzInputs() {
  return [
    // XSS attempts
    '<script>alert(1)</script>',
    '"><img src=x onerror=alert(1)>',
    'javascript:alert(1)',
    // SQL / injection like
    "'; DROP TABLE users; --",
    "' OR '1'='1",
    // Long strings (DoS / buffer)
    'A'.repeat(10000),
    // Empty / nulls
    '',
    '   ',
    // Invalid formats
    'not-an-email',
    '9999-99-99', // bad date
    // Unicode / special
    '🙏 हरे कृष्ण 🚩',
    // Potential overflow numbers
    '999999999999999999999',
  ];
}

/**
 * Wait for a toast message (Sonner).
 */
export async function expectToast(page, text) {
  // Sonner toasts are usually role="status" or have the text
  await page.getByText(text, { exact: false }).first().waitFor({ state: 'visible', timeout: 8000 });
}