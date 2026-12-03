<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# AGENTS.md

## Project Overview

**DevoteeMatch** is a matrimonial platform designed specifically for devotees of Lord Krishna, particularly members and followers of the ISKCON community.

The mission of DevoteeMatch is to help sincere Krishna devotees find compatible life partners who share the same spiritual values, devotional practices, lifestyle choices, and commitment to Krishna consciousness.

Unlike conventional matrimonial websites, DevoteeMatch focuses on spiritual compatibility first, ensuring that users can build marriages centered around devotional service, sadhana, and lifelong spiritual growth.

---

# Core Objectives

1. Allow devotees to create detailed matrimonial profiles.
2. Collect personal, family, lifestyle, and spiritual information.
3. Verify that users are genuine devotees and members of the devotional community.
4. Enable intelligent matching based on spiritual and personal compatibility.
5. Provide secure communication channels between compatible users.
6. Offer premium subscription features for enhanced matchmaking capabilities.
7. Maintain privacy, safety, authenticity, and respect for ISKCON values.

---

# Target Audience

* ISKCON devotees
* Krishna devotees worldwide
* Congregation members
* Temple-associated devotees
* Practicing Vaishnavas
* Families seeking spiritually compatible matrimonial matches

---

# Platform Features

## Authentication

Users should be able to:

* Register
* Login
* Reset Password
* Verify Email Address
* Manage Sessions Securely

Authentication must support:

* Email/Password login
* Secure password hashing
* Email verification workflow
* Password recovery workflow
* Better Auth authentication surfaces

---

## User Profile System

Users can create a comprehensive matrimonial profile containing:

### Personal Information

* Full Name
* Gender
* Date of Birth
* Age
* Height
* Marital Status
* Nationality
* Country
* City
* Education
* Profession

### Spiritual Information

* ISKCON Affiliation
* Temple Association
* Initiated / Not Initiated
* Spiritual Name
* Initiating Guru
* Years in Devotional Practice
* Daily Sadhana Details
* Chanting Rounds
* Service Engagement
* Devotional Interests

### Lifestyle Preferences

* Vegetarian Status
* Vegan Preference
* Occupation
* Travel Preferences
* Future Goals
* Family Expectations

### Family Background

* Father Details
* Mother Details
* Family Occupation
* Family Spiritual Background
* Siblings
* Family Expectations

### Media

* Profile Photos
* Additional Photos (photo gallery via `ProfilePhoto`, stored as base64 in Postgres — not yet on S3/R2/CDN)
* Verification Documents (private) — **not yet implemented**; there is no document-upload model or flow, only photos

---

## Profile Verification System

The platform should support a verification process to ensure authenticity.

Potential verification methods:

* Temple recommendation
* Devotee references
* Verification by administrators
* Email verification
* Identity verification

Verification status should be visible on profiles.

**Re-review of edits (implemented):** once a profile is `temple_verified`, the live `User` columns always hold the temple-approved values. Edits to profile fields (anything `updateProfile` writes except partner preferences/filters) are stored as a pending `ProfileRevision` (`lib/profile-revision.js`, `lib/profile-revision-actions.js`) and new photos are saved with `ProfilePhoto.approved = false`. Others keep seeing the approved profile until a temple admin approves the changes at `/dashboard/admin/changes`; rejecting keeps the approved profile and emails the devotee the reason. Any public read of photos must filter on `approved: true`.

Example statuses:

* Pending
* Verified
* Trusted Devotee
* Temple Verified

---

## Matchmaking Engine

**Implemented today** (`lib/matching.js`, `calculateMatchScore`): a transparent 0–100 score, opposite-gender only, made of four weighted buckets:

* Spiritual alignment (0–40): japa/chanting rounds, initiation status, shared temple
* Lifestyle/diet (0–20): vegetarian/vegan alignment
* Location proximity (0–25): geography/city match
* Demographics (0–15): age compatibility + bio affinity

**Not yet factored into scoring** (present as profile fields but not used by the algorithm): guru lineage, years of practice, service involvement, education, profession, marriage expectations, family values, relocation preferences, future goals. These would need to be added to `lib/matching.js` if they're meant to influence the score.

---

## Search & Discovery

**Implemented today** (`app/dashboard/discover/page.js`): opposite-gender candidates who are Temple Verified are shown automatically; users can further filter by:

* Age (min/max)
* Location (free-text match against city, location, or temple)
* Initiation status (initiated / open / all)
* Minimum compatibility score

**Profile visibility (implemented)** (`lib/profile-visibility.js`, toggle on My Profile): `User.profileVisibility` is `public` (default) or `private`. Temple verification is required in both modes. A private profile is hidden from Discover, overview top matches and others' saved lists, and its page 404s for other devotees; a private devotee sees only temple-suggested profiles in Discover and can express interest only in those. In both modes, PENDING/ACCEPTED connections are unaffected, and a profile the temple suggested to a viewer stays visible to that viewer. Any new code that lists or opens devotee profiles must go through `canViewProfileWith` / `canViewProfile`.

**Not yet implemented** — planned filters not present in the code: dedicated Country/City fields, Guru, Education, Profession, devotional-commitment level, and verification-status filters (only Temple Verified profiles are ever shown, so there's no filter toggle for it).

---

## Interest System

**Implemented today**: users can express interest (creates a `Connection` in `PENDING` status); the receiver can accept (→ `ACCEPTED`, a mutual match) or decline (→ `DECLINED`). Accepted connections unlock messaging.

**Not yet implemented**: a separate "save/bookmark profile without expressing interest" feature — there is no saved-profiles list distinct from the connection/interest system.

---

## Messaging System

**Implemented today**: there is no free/premium split. Direct messaging (`Message` model, real-time over Socket.io) is unlocked purely by matchmaking access — i.e. `emailVerified` **and** `verificationStatus === "temple_verified"` (see `lib/verification.js`) — and requires an `ACCEPTED` connection between the two users. Rate limiting applies (20 messages / 30s).

**Not yet implemented / roadmap**: a paid tier gating messaging, interest quotas, profile-engagement analytics, priority visibility, or "advanced search filters as a paid perk."

---

## Subscription System — NOT YET IMPLEMENTED

There is no billing/subscription system in the codebase today: no payment provider dependency (Stripe/Razorpay), no `Subscription`/`Payment` Prisma model, and no plan/tier field on `User`. Everything below is aspirational product design, not a description of current behavior.

Potential subscription tiers (future):

### Basic Premium

* Direct messaging
* Unlimited profile views

### Gold Premium

* Advanced filters
* Profile boosts
* Priority recommendations

### Temple Premium

* Additional verification privileges
* Enhanced visibility

Subscription management should support (future):

* Purchase
* Renewal
* Expiration
* Cancellation
* Payment history

---

## Admin Panel

**Implemented today** (`app/dashboard/admin/`, `lib/actions.js`, `lib/admin-audit.js`), gated to `role === "temple_admin"`:

* Review pending/verified profiles and approve them to `temple_verified`
* Mark a profile back to unverified
* Permanently delete a profile
* Download a profile as PDF
* Approve/reject edits that verified devotees make to their profiles (`/dashboard/admin/changes`)
* Add, re-invite and remove temple authorities (`/dashboard/admin/authorities`, `lib/temple-authority-actions.js`). New authorities get an invite email and set their own password via the Better Auth reset flow; `lib/auth.js` sends invite wording when a temple admin has no password yet. Temple authority accounts are staff accounts, never matrimonial profiles, and every devotee-facing query must keep filtering `role: { not: "temple_admin" }`. The last authority cannot be removed or self-deleted.
* All admin actions are audit-logged

**Not yet implemented**: content moderation, a user-report review queue, subscription management, a platform analytics dashboard, and "featured profiles."

---

## Safety & Privacy

The platform must prioritize privacy and security.

Requirements:

* Secure authentication ✅ (Better Auth)
* Encrypted sensitive data — passwords are hashed by Better Auth; no additional field-level encryption exists elsewhere (e.g. profile photos are stored as plain base64)
* Role-based access control ✅ (`user` / `temple_admin`)
* Audit logging ✅ (`lib/admin-audit.js`, admin actions only)
* Rate limiting ✅ (`checkRateLimit` in `lib/actions.js`, per-action in-memory limits)
* Spam prevention — covered only by the above rate limits; no dedicated spam-detection system
* Report and block functionality — **not yet implemented**; there is no user-report or user-block model/flow anywhere in the app
* GDPR-friendly data practices where applicable — users can delete their own account (`deleteAccount`); no formal data-export flow

---

# Technical Stack

## Frontend

* Next.js (latest stable release)
* React
* Pure JavaScript ONLY
* Tailwind CSS

## Backend

* Next.js Route Handlers
* Server Actions where appropriate
* Node.js

## Database

* Postgres
* Prisma ORM

## Authentication

Authentication must use Better Auth.

Required auth flows:

* Username/password registration and login
* Email verification
* Forgot password and password reset
* Secure session and cookie management

Do NOT introduce NextAuth/Auth.js unless explicitly requested.

Preferred auth storage:

* Better Auth-compatible Prisma models
* Postgres-backed sessions, accounts, verification tokens, and reset flows
* Secure cookie management

## Payments

Potential providers:

* Razorpay
* Stripe

## Storage

Current implementation: photos are stored as base64-encoded text directly in Postgres (`lib/photo-actions.js`, explicitly marked as a demo approach) — no object storage is wired up yet.

Potential providers (future, once moved off base64-in-DB):

* AWS S3
* Cloudflare R2

## Email

Potential providers:

* Resend
* Amazon SES

---

# Development Rules

## JavaScript Only

This project uses:

* JavaScript (.js)
* JavaScript React (.jsx)

Do NOT introduce:

* TypeScript
* .ts files
* .tsx files

No TypeScript should exist anywhere in the repository.

---

## Code Quality

* Follow clean architecture principles.
* Keep business logic separate from UI logic.
* Use reusable abstractions where appropriate.
* Avoid premature optimization.
* Prioritize readability and maintainability.

---

## Database Rules

* All database access must go through Prisma.
* Do not access Postgres directly from application code.
* Maintain schema consistency through Prisma models and migrations.

---

## Security Rules

Never trust client-side data.

Always:

* Validate inputs
* Sanitize inputs
* Verify permissions server-side
* Protect sensitive endpoints

---

## Test Accounts Rule

* Only two test accounts may exist: `demo-male@test.dev` and `demo-female@test.dev`, created by `prisma/seed.js`. See "Demo / test accounts" in `README.md`.
* Do NOT create any other test, dummy or fake users, connections or messages, whether through the seed, scripts, the signup UI or tests. This is especially important on the production database: the local `.env` may point at production.
* Never recreate the retired `temple-admin@test.dev` account, or any other shared/test temple admin. Temple authorities are real people, added from `/dashboard/admin/authorities`.
* Both demo profiles are public (`temple_verified`) and must always be visibly labelled DEMO / TEST (name, temple and bio), so that real devotees are never confused.

---

# Docker Development Environment

Local development is managed using Docker Compose.

Location:

```text
docker-compose.yml   # at the repo root
```

Services:

* `postgres` — Postgres 17, exposed on `127.0.0.1:5433`
* `mailpit` — local SMTP catcher for dev email testing (SMTP on `1025`, web UI on `8025`)

Development commands:

```bash
docker compose up -d
docker compose down
docker compose logs -f
```

---

# Future Roadmap

Phase 1:

* Authentication
* Profile Creation
* Verification System
* Search & Filters

Phase 2:

* Matchmaking Algorithm
* Mutual Interest System
* Premium Subscriptions

Phase 3:

* Messaging
* Recommendation Engine
* Profile Analytics

Phase 4:

* Mobile App
* Temple Integrations
* AI-Powered Match Recommendations

---

# Product Vision

DevoteeMatch exists to help devotees build spiritually centered marriages rooted in Krishna consciousness.

Every feature, design decision, and technical implementation should reinforce:

* Authenticity
* Spiritual compatibility
* Community trust
* Privacy
* Long-term relationship success
* Service to the devotional community
