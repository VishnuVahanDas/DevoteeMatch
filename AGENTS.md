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
* Additional Photos
* Verification Documents (private)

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

Example statuses:

* Pending
* Verified
* Trusted Devotee
* Temple Verified

---

## Matchmaking Engine

The platform should include a compatibility algorithm.

Factors may include:

### Spiritual Compatibility

* Temple association
* Guru lineage
* Initiation status
* Chanting commitment
* Years of practice
* Service involvement

### Personal Compatibility

* Age range
* Location
* Education
* Profession
* Marriage expectations

### Lifestyle Compatibility

* Dietary preferences
* Family values
* Relocation preferences
* Future goals

The algorithm should generate a compatibility score used for recommendations.

---

## Search & Discovery

Users should be able to search profiles using filters such as:

* Gender
* Age
* Country
* City
* Temple
* Guru
* Initiation status
* Education
* Profession
* Devotional commitment
* Verification status

---

## Interest System

Users can:

* Like profiles
* Express interest
* Save profiles
* View mutual matches

Matching occurs when both users express interest.

---

## Messaging System

### Free Users

* Can browse profiles
* Can send limited interests
* Cannot directly message other users

### Premium Users

* Direct messaging
* Unlimited interests
* View profile engagement analytics
* Priority visibility
* Advanced search filters
* Enhanced matchmaking recommendations

---

## Subscription System

Paid subscription plans will unlock premium features.

Potential subscription tiers:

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

Subscription management should support:

* Purchase
* Renewal
* Expiration
* Cancellation
* Payment history

---

## Admin Panel

Administrators should be able to:

* Manage users
* Verify devotees
* Moderate content
* Review reports
* Manage subscriptions
* View platform analytics
* Manage featured profiles

---

## Safety & Privacy

The platform must prioritize privacy and security.

Requirements:

* Secure authentication
* Encrypted sensitive data
* Role-based access control
* Audit logging
* Rate limiting
* Spam prevention
* Report and block functionality
* GDPR-friendly data practices where applicable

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

Potential providers:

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

# Docker Development Environment

Local development is managed using Docker Compose.

Location:

```text
/root/deploy/docker-compose.yml
```

Expected services:

* postgres

Development commands:

```bash
docker compose -f /root/deploy/docker-compose.yml up -d
docker compose -f /root/deploy/docker-compose.yml down
docker compose -f /root/deploy/docker-compose.yml logs -f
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
