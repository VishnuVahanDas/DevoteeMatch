import { prisma } from '../lib/prisma.js';
import { hashPassword } from '@better-auth/utils/password';
import { ConnectionStatus } from '@prisma/client';
import { USER_ROLES, VERIFICATION_STATUSES } from '../lib/verification.js';

try {
  process.loadEnvFile('.env');
} catch (error) {
  if (error.code !== 'ENOENT') {
    throw error;
  }
}

const TEST_PASSWORD = process.env.SEED_TEST_PASSWORD || 'test1234';

// Helper to build varied lastSeen timestamps for seed data (hoursAgo lets us
// place a couple of accounts earlier today, distinct from "just now").
function hoursAgo(hours) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

async function main() {
  console.log('🌱 Starting seed...');

  // Clean previous test data. Connection and Message both have onDelete: Cascade
  // back to User (see prisma/schema.prisma), so deleting only the @test.dev users
  // is sufficient — their connections and messages cascade automatically. Deleting
  // Connection/Message unscoped here previously wiped every user's data, test or not.
  await prisma.user.deleteMany({
    where: {
      email: {
        endsWith: '@test.dev',
      },
    },
  });

  const testUsers = [
    {
      email: 'radheshyam@test.dev',
      name: 'Radhe Shyam Das',
      gender: 'male',
      dob: new Date('1996-03-12'), // ~30 years old
      location: 'Vrindavan',
      temple: 'ISKCON Vrindavan',
      isInitiated: true,
      chantingRounds: 16,
      bio: 'Serving in the holy dham for the last 8 years. Looking for a devotee partner to build a Krishna-centered grihastha life.',
      profilePhoto: null,
      preferences: { ageRange: { min: 24, max: 34 }, preferredLocations: ['Vrindavan', 'Mayapur'], initiatedPreference: 'initiated' },
      lastSeen: hoursAgo(0), // online just now
    },
    {
      email: 'sitaradha@test.dev',
      // password sourced from TEST_PASSWORD for security (not committed)
      name: 'Sita Radha Mataji',
      gender: 'female',
      dob: new Date('1998-07-25'), // ~28
      location: 'Mayapur',
      temple: 'ISKCON Mayapur',
      isInitiated: true,
      chantingRounds: 16,
      bio: 'Devoted to seva and sadhana. Seeking a sincere devotee husband to serve together in Krishna consciousness.',
      profilePhoto: null,
      verificationStatus: VERIFICATION_STATUSES.VERIFIED,
      preferences: { ageRange: { min: 26, max: 36 }, preferredLocations: ['Mayapur', 'Vrindavan'], initiatedPreference: 'initiated' },
      lastSeen: hoursAgo(5), // online earlier today
    },
    {
      email: 'gauranga@test.dev',
      // password sourced from TEST_PASSWORD for security (not committed)
      name: 'Gauranga Das',
      gender: 'male',
      dob: new Date('1994-11-03'), // ~32
      location: 'Mumbai',
      temple: 'ISKCON Mumbai',
      isInitiated: false,
      chantingRounds: 32,
      bio: 'Working professional but dedicated to 32 rounds and temple service. Hoping to find a compatible mataji.',
      profilePhoto: null,
      preferences: { ageRange: { min: 22, max: 32 }, preferredLocations: ['Mumbai', 'Delhi'], initiatedPreference: 'any' },
      lastSeen: hoursAgo(28), // yesterday
    },
    {
      email: 'lalita@test.dev',
      // password sourced from TEST_PASSWORD for security (not committed)
      name: 'Lalita Sundari Mataji',
      gender: 'female',
      dob: new Date('1999-02-18'), // ~27
      location: 'Delhi',
      temple: 'ISKCON Delhi',
      isInitiated: true,
      chantingRounds: 16,
      bio: 'Young devotee passionate about kirtan and book distribution. Looking for a husband who is serious about spiritual life.',
      profilePhoto: null,
      preferences: { ageRange: { min: 25, max: 35 }, preferredLocations: ['Delhi', 'Vrindavan'], initiatedPreference: 'initiated' },
      lastSeen: hoursAgo(50), // ~2 days ago
    },
    {
      email: 'nitai@test.dev',
      // password sourced from TEST_PASSWORD for security (not committed)
      name: 'Nitai Gauranga Das',
      gender: 'male',
      dob: new Date('1995-09-09'), // ~31
      location: 'Bangalore',
      temple: 'ISKCON Bangalore',
      isInitiated: true,
      chantingRounds: 16,
      bio: 'IT professional serving in Bangalore temple. Wishing for a simple, Krishna conscious wife.',
      profilePhoto: null,
      preferences: { ageRange: { min: 23, max: 33 }, preferredLocations: ['Bangalore', 'Chennai'], initiatedPreference: 'any' },
      lastSeen: hoursAgo(4 * 24), // 4 days ago
    },
    {
      email: 'tulasi@test.dev',
      // password sourced from TEST_PASSWORD for security (not committed)
      name: 'Tulasi Priya Mataji',
      gender: 'female',
      dob: new Date('1997-12-01'), // ~29
      location: 'Vrindavan',
      temple: 'ISKCON Vrindavan',
      isInitiated: true,
      chantingRounds: 32,
      bio: 'Living in the holy dham, focused on japa and seva. Seeking a devoted prabhu for grihastha life.',
      profilePhoto: null,
      preferences: { ageRange: { min: 27, max: 38 }, preferredLocations: ['Vrindavan'], initiatedPreference: 'initiated' },
      lastSeen: hoursAgo(9 * 24), // 9 days ago
    },
    {
      email: 'temple-admin@test.dev',
      // password sourced from TEST_PASSWORD for security (not committed)
      name: 'Temple Review Das',
      gender: 'male',
      dob: new Date('1990-01-01'),
      location: 'Mayapur',
      temple: 'ISKCON Mayapur',
      isInitiated: true,
      chantingRounds: 16,
      bio: 'Temple administration account for reviewing and approving devotee profiles.',
      profilePhoto: null,
      preferences: { ageRange: { min: 18, max: 45 }, preferredLocations: ['Mayapur'], initiatedPreference: 'any' },
      role: USER_ROLES.TEMPLE_ADMIN,
      verificationStatus: VERIFICATION_STATUSES.TEMPLE_VERIFIED,
      emailVerified: true,
    },
    {
      email: 'unverified@test.dev',
      // password sourced from TEST_PASSWORD for security (not committed)
      name: 'Pending Verify Das',
      gender: 'male',
      dob: new Date('1997-05-14'),
      location: 'Vrindavan',
      temple: 'ISKCON Vrindavan',
      isInitiated: false,
      chantingRounds: 16,
      bio: 'Existing account with pending email verification for resend-flow testing.',
      profilePhoto: null,
      preferences: { ageRange: { min: 23, max: 33 }, preferredLocations: ['Vrindavan'], initiatedPreference: 'any' },
      emailVerified: false,
      verificationStatus: VERIFICATION_STATUSES.PENDING,
    },
  ];

  const createdUsers = {};

  for (const userData of testUsers) {
    const hashedPassword = await hashPassword(TEST_PASSWORD);

    const user = await prisma.user.create({
      data: {
        email: userData.email,
        name: userData.name,
        emailVerified: userData.emailVerified ?? true, // seed users are pre-verified for easy testing
        verificationStatus: userData.verificationStatus || VERIFICATION_STATUSES.TEMPLE_VERIFIED, // pre-approved for E2E tests
        role: userData.role || USER_ROLES.USER,
        gender: userData.gender,
        dob: userData.dob,
        location: userData.location,
        temple: userData.temple,
        isInitiated: userData.isInitiated,
        chantingRounds: userData.chantingRounds,
        bio: userData.bio,
        profilePhoto: userData.profilePhoto,
        preferences: userData.preferences,
        lastSeen: userData.lastSeen ?? new Date(),
      },
    });

    // Create the credential account with hashed password (Better Auth expects this)
    await prisma.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password: hashedPassword,
      },
    });

    createdUsers[userData.email] = user;
    console.log(`✅ Created user: ${userData.email}`);
  }

  // Create some connections for testing flows
  const radhe = createdUsers['radheshyam@test.dev'];
  const sita = createdUsers['sitaradha@test.dev'];
  const gauranga = createdUsers['gauranga@test.dev'];
  const lalita = createdUsers['lalita@test.dev'];
  const nitai = createdUsers['nitai@test.dev'];
  const tulasi = createdUsers['tulasi@test.dev'];

  // Pending interests
  if (radhe && sita) {
    await prisma.connection.create({
      data: {
        senderId: radhe.id,
        receiverId: sita.id,
        status: ConnectionStatus.PENDING,
      },
    });
    console.log('✅ Created PENDING connection: Radhe → Sita');
  }

  if (gauranga && lalita) {
    await prisma.connection.create({
      data: {
        senderId: gauranga.id,
        receiverId: lalita.id,
        status: ConnectionStatus.PENDING,
      },
    });
    console.log('✅ Created PENDING connection: Gauranga → Lalita');
  }

  // Accepted connections (for messaging tests)
  if (nitai && tulasi) {
    const accepted = await prisma.connection.create({
      data: {
        senderId: nitai.id,
        receiverId: tulasi.id,
        status: ConnectionStatus.ACCEPTED,
      },
    });

    // Add some messages
    await prisma.message.createMany({
      data: [
        {
          connectionId: accepted.id,
          senderId: nitai.id,
          content: 'Hare Krishna Mataji! How is your seva going?',
        },
        {
          connectionId: accepted.id,
          senderId: tulasi.id,
          content: 'Hare Krishna Prabhu. All glories to Srila Prabhupada. My seva is going well, thank you.',
        },
        {
          connectionId: accepted.id,
          senderId: nitai.id,
          content: 'Would you like to discuss further about grihastha life sometime?',
        },
      ],
    });
    console.log('✅ Created ACCEPTED connection with messages: Nitai ↔ Tulasi');
  }

  // One more accepted for variety
  if (radhe && lalita) {
    await prisma.connection.create({
      data: {
        senderId: radhe.id,
        receiverId: lalita.id,
        status: ConnectionStatus.ACCEPTED,
      },
    });
    console.log('✅ Created ACCEPTED connection: Radhe ↔ Lalita (no messages yet)');
  }

  console.log('\n🎉 Seed completed successfully!');
  console.log('\nTest accounts (password from SEED_TEST_PASSWORD or default "test1234" for local testing):');
  testUsers.forEach(u => console.log(`  - ${u.email} (${u.name})`));
  console.log('\nTemple admin account:');
  console.log('  - temple-admin@test.dev (Temple Review Das)');
  console.log('\nPre-created data:');
  console.log('  - 2 PENDING interests');
  console.log('  - 2 ACCEPTED connections (one with sample messages)');
  console.log('  - 1 temple admin account');
  console.log('\nYou can now log in and test every flow end-to-end.');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

