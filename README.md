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

4. Seed test data (highly recommended for manual testing)
   ```bash
   npm run db:seed
   ```
   This creates 6 test users (password: `test1234` for all) with varied profiles, some pending interests, and some accepted connections with messages.

5. Run the dev server
   ```bash
   npm run dev
   ```

Test accounts (all pre-verified):
- radheshyam@test.dev (Radhe Shyam Das)
- sitaradha@test.dev (Sita Radha Mataji)
- gauranga@test.dev (Gauranga Das)
- lalita@test.dev (Lalita Sundari Mataji)
- nitai@test.dev (Nitai Gauranga Das)
- tulasi@test.dev (Tulasi Priya Mataji)

Open http://localhost:3000

**Note:** The app uses Better Auth (per project rules). Signup/Login flows are functional with email + password, and new accounts must verify their email before login.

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
