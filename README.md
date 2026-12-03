# DevoteeMatch — ISKCON Gorakhpur

A sacred matrimonial platform to help sincere Krishna devotees find spiritually compatible life partners in grihastha-ashrama.

## Sacred Design
- Warm cream background, deep maroon, saffron accents, soft gold
- Playfair Display headings + Inter body
- Custom lotus branding

## Getting Started (Development)

1. Create your local environment file
   ```bash
   cp .env.example .env
   ```

   If you are already using a custom `.env`, make sure it includes:
   ```env
   DATABASE_URL=postgresql://devoteematch:devoteematch@127.0.0.1:5433/devoteematch?schema=public
   BETTER_AUTH_URL=http://localhost:3000
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   ```

2. Start the database (and Mailpit for emails)
   ```bash
   docker compose up -d
   ```

3. Set up the database schema
   ```bash
   npx prisma db push
   # or
   npm run prisma:migrate
   ```

4. Create the two demo accounts (optional, for manual testing)
   ```bash
   npm run db:seed
   ```
   This creates (or refreshes) only the two demo accounts described in
   [Demo / test accounts](#demo--test-accounts) below. It does not delete
   users or create any other data.

5. Run the dev server
   ```bash
   npm run dev
   ```

Open http://localhost:3000

**Note:** The app uses Better Auth (per project rules). Signup/Login flows are functional with email + password, and new accounts must verify their email before login.

## Demo / test accounts

**Only two test accounts are allowed: one male and one female.** Use them for
all manual testing, locally and on the live site. Do not create any other
test, dummy or fake profiles: not by hand, not in the seed, and not with
scripts or e2e tests.

| Gender | Email | Display name |
|---|---|---|
| Male | `demo-male@test.dev` | Prabhuji (Test Account) |
| Female | `demo-female@test.dev` | Mataji (Test Account) |

These accounts are `temple_verified`, so real devotees can see them in
Discover. To avoid any confusion, they must always look like demo accounts:

- The name ends in **(Test Account)**: "Prabhuji (Test Account)" and "Mataji (Test Account)".
- The temple field says **DEMO / TEST ACCOUNT**.
- The bio says it is a demo/test account and not a real devotee.

Do not change these labels when testing profile edits. If you do, run
`npm run db:seed` again to put them back.

**Passwords**
- Locally (app URL is `localhost`), the default password is `test1234`.
- On the live site, the seed refuses to run without a strong password:
  ```bash
  SEED_TEST_PASSWORD='a-strong-password' npm run db:seed
  ```
  Keep that password private: anyone who has it can message real devotees
  as the demo account.

**Rules for the future**
- `prisma/seed.js` must only ever create these two accounts. Do not add more
  users, connections or messages to it.
- Never run the seed with extra accounts, or the Playwright e2e suite
  (`npm run test:e2e`), against the production database. The signup tests
  create new `@example.com` accounts each run. Point `DATABASE_URL` at a
  local, throwaway Postgres (the Docker one on port `5433`) first.
- If a test needs more than two users, use a local throwaway database. Do not
  add accounts to production.
- The temple admin account is a staff account, not a test profile. The seed
  does not touch it.

## Temple authorities (admin accounts)

Temple authorities review and approve devotee profiles. Their accounts are
staff accounts, **never matrimonial profiles**: they never appear in
Discover, matching, the review queue or anywhere devotees can see them.

**Adding one:** sign in as a temple authority and open
**Temple Authorities** (`/dashboard/admin/authorities`). Enter their name
and email. They get an email with a link to set their own password, valid
for 1 hour. If it expires, use **Resend invite**, or they can use
"Forgot password" on the login page. Any temple authority can add another.

- An email that already belongs to a devotee profile cannot become a temple
  authority. Use a separate email address.
- After setting their password, they manage their account like anyone else:
  forgot password, change email, mobile and password in Account Management,
  and their display name on My Profile.
- **Removing one:** use **Remove** on the same page. You cannot remove
  yourself there, and the last temple authority can never be removed or
  deleted, so the site always has at least one. Removing an authority also
  deletes the profile suggestions they sent to devotees.
- All of these actions are written to the admin audit log.

The old shared `temple-admin@test.dev` account has been retired and deleted.
Do not recreate it, or any other shared or test admin account. Every temple
authority must be a real person with their own email, added from the
Temple Authorities page.

## Key Pages
- `/` — Sacred landing page
- `/signup` — Comprehensive profile creation (with base64 photo demo)
- `/login`
- `/dashboard` — Protected area (Overview + matching preview)

## Matching
Transparent algorithm in `lib/matching.js`. Scores 0-100 based on temple, initiation, japa, age, location, bio.

## Important
- See `AGENTS.md` for full product and technical requirements (JS only, Better Auth, Prisma, etc.).
- Email setup, SMTP/Mailpit notes, and the live SMTP test command (`npm run email:test`) live in `emails/README.md`.

## Deploy

### Production
Set these environment variables in your hosting provider or production server:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DB_NAME?sslmode=require
BETTER_AUTH_SECRET=your-strong-production-secret
BETTER_AUTH_URL=https://your-production-domain.com
NEXT_PUBLIC_APP_URL=https://your-production-domain.com
```

Then bootstrap the database once with your production Postgres instance:

```bash
npx prisma db push
```

If you later add Prisma migrations, switch production deployments to:

```bash
npx prisma migrate deploy
```

### Local development
See the local Docker Postgres instructions above.

Jai Srila Prabhupada 🙏
