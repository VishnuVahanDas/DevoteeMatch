# DevoteeMatch Playwright E2E Tests

## Setup (one-time)

```bash
npm install
npm run test:e2e:install   # if you want to add this script
# or manually: npx playwright install chromium
```

## Running the full test suite

1. Start infrastructure:
   ```bash
   # From project root (adjust path)
   docker compose -f /root/deploy/docker-compose.yml up -d
   ```

2. Prepare DB (Postgres must be reachable via DATABASE_URL):
   ```bash
   npm run prisma:generate
   npm run db:push      # or migrate
   npm run db:seed      # Creates the two demo accounts (local password "test1234")
   ```

3. Run tests (Playwright config will auto-start `npm run dev`):
   ```bash
   npm run test:e2e
   ```

   For headed / debug:
   ```bash
   npm run test:e2e -- --headed
   npx playwright test --ui
   ```

## What is covered

- **auth.spec.js**: Login, logout, protected route guards, signup positive path, forgot-password, basic fuzz on login form. Signup now covers the email verification handoff (`/check-email`).
- **dashboard.spec.js**: Overview, profile editing, discover (filters + express interest), requests (accept/decline).
- **messaging.spec.js**: Sidebar, thread loading, sending messages (realtime via Socket.io), authz on fake connectionId.
- **security-fuzz.spec.js**: Malicious inputs (XSS, long strings, injection), search param fuzzing, rate limit smoke, unauthorized access to messages/rooms, profile abuse. Added coverage for new sign-in approval hot-path (pending temple blocks login + dashboard).

## Test Accounts

> ⚠️ **Never run this suite against the production database.** The signup tests create a new `@example.com` account on every run. Point `DATABASE_URL` at a local, throwaway Postgres first.

The seed now creates only the two demo accounts (see "Demo / test accounts" in the root `README.md`):

- `demo-male@test.dev` (`TEST_USERS.male`)
- `demo-female@test.dev` (`TEST_USERS.female`)

The specs that use `male2`, `female2`, `unverified@test.dev` or the seeded connections/messages expect extra users. Those users are no longer seeded. Create them only in a local throwaway database, never in production.

## Sensitive Surfaces Tested

- Auth boundaries & redirects
- Connection authorization (only ACCEPTED can message)
- Input sanitization on all forms
- Realtime WS room joining security
- Data exposure on discover (limited fields for non-connections)
- XSS / injection resistance in profile + messages
- Rate limiting on hot mutation paths (smoke)

## Tips / Limitations

- Email verification flow is partially tested (signup success + `/check-email` handoff). Full end-to-end token verification would require Mailpit API scraping or a live inbox.
- Some tests are conditional on current seed data (accepted connections). Re-seed if needed.
- Fuzzing here is lightweight (not full property-based). Use in combination with manual testing + security tools.

## CI

Add to your pipeline:
```yaml
- run: npm run test:e2e
  env:
    DATABASE_URL: ...
```

See `playwright.config.js` for webServer and retry configuration.