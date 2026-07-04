import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright config for DevoteeMatch E2E tests.
 * Critical paths + security/fuzzing on hot paths (auth, profile, discover, requests, messaging).
 *
 * Prerequisites for running:
 * - Docker: docker compose -f /root/deploy/docker-compose.yml up -d (or equivalent for postgres + mailpit)
 * - npm run prisma:generate (or build does it)
 * - npm run db:seed  (uses test users @test.dev with pw 'test1234' - all pre-verified)
 * - npm run dev  (or let webServer handle)
 *
 * Run: npm run test:e2e
 * UI: npm run test:e2e:ui
 */
export default defineConfig({
  testDir: './tests',
  timeout: 60 * 1000, // generous for WS + server starts
  expect: {
    timeout: 10 * 1000,
  },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 2,  // limit workers to reduce flakiness on dev server + DB
  reporter: [
    ['html'],
    ['list'],
  ],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  // Auto-start dev server for convenience (reuses if already running outside CI)
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 180 * 1000,
    stdout: 'pipe',
    stderr: 'pipe',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    // Add more (firefox, webkit) if desired for CI
  ],
});