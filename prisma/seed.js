// prisma/seed.js
//
// Creates (or refreshes) EXACTLY TWO demo/test accounts — one male, one female —
// and nothing else. See "Demo / test accounts" in README.md.
//
// Rules this script follows on purpose:
//   - It never deletes any user (the old seed wiped every @test.dev user,
//     including the temple admin account).
//   - It never creates connections, messages or any other fake data.
//   - Both profiles are visibly labelled DEMO / TEST in their name, temple and
//     bio, because they are temple_verified and therefore show up publicly in
//     Discover for real devotees.
//   - Outside localhost it refuses to run without SEED_TEST_PASSWORD, so the
//     public demo accounts never get the well-known local password.
//
// Do NOT add more accounts here. Use these two for all future manual testing.

import { prisma } from '../lib/prisma.js';
import { hashPassword } from '@better-auth/utils/password';
import { USER_ROLES, VERIFICATION_STATUSES } from '../lib/verification.js';

try {
  process.loadEnvFile('.env');
} catch (error) {
  if (error.code !== 'ENOENT') {
    throw error;
  }
}

const DEMO_NOTICE =
  'DEMO / TEST ACCOUNT — this is NOT a real devotee. It is used only by the ' +
  'DevoteeMatch team to test the website. Please do not send interest or ' +
  'messages expecting a real match.';

export const DEMO_ACCOUNTS = [
  {
    email: 'demo-male@test.dev',
    name: 'Prabhuji (Test Account)',
    gender: 'male',
    dob: new Date('1996-01-01'),
  },
  {
    email: 'demo-female@test.dev',
    name: 'Mataji (Test Account)',
    gender: 'female',
    dob: new Date('1998-01-01'),
  },
];

function isLocalUrl(value) {
  if (!value) return true;
  try {
    const { hostname } = new URL(value);
    return hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

function resolvePassword() {
  const fromEnv = process.env.SEED_TEST_PASSWORD;
  if (fromEnv) return fromEnv;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL;
  if (isLocalUrl(appUrl)) return 'test1234';

  throw new Error(
    `Refusing to seed demo accounts for ${appUrl} with the default password. ` +
      'Set SEED_TEST_PASSWORD to a strong password and run again.',
  );
}

async function main() {
  const password = resolvePassword();
  const hashedPassword = await hashPassword(password);

  for (const demo of DEMO_ACCOUNTS) {
    const profile = {
      name: demo.name,
      gender: demo.gender,
      dob: demo.dob,
      location: 'Gorakhpur (Demo)',
      temple: 'DEMO / TEST ACCOUNT',
      isInitiated: false,
      chantingRounds: 16,
      bio: DEMO_NOTICE,
      emailVerified: true,
      verificationStatus: VERIFICATION_STATUSES.TEMPLE_VERIFIED,
      role: USER_ROLES.USER,
    };

    const user = await prisma.user.upsert({
      where: { email: demo.email },
      update: profile,
      create: { email: demo.email, ...profile },
    });

    const credential = await prisma.account.findFirst({
      where: { userId: user.id, providerId: 'credential' },
      select: { id: true },
    });

    if (credential) {
      await prisma.account.update({
        where: { id: credential.id },
        data: { password: hashedPassword },
      });
    } else {
      await prisma.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: 'credential',
          password: hashedPassword,
        },
      });
    }

    console.log(`✅ Demo account ready: ${demo.email} (${demo.name})`);
  }

  console.log('\nOnly these two demo accounts exist for testing. Do not create more.');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e.message || e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
