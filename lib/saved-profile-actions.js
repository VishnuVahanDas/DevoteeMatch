'use server';

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { canAccessMatchmaking } from './verification';
import { isBlockedBetween, getBlockedUserIdSet } from './report-actions';

// Better Auth generates 32-character user IDs by default.
const MAX_ENTITY_ID_LENGTH = 128;

// Simple in-memory rate limiter (per user, for writes), mirroring lib/actions.js.
const rateLimitStore = new Map();
function checkRateLimit(userId, key, max = 30, windowMs = 60000) {
  const now = Date.now();
  const storeKey = `${userId}:${key}`;
  const entry = rateLimitStore.get(storeKey) || { count: 0, reset: now + windowMs };
  if (now > entry.reset) {
    entry.count = 0;
    entry.reset = now + windowMs;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  rateLimitStore.set(storeKey, entry);
  return true;
}

function isValidEntityId(id) {
  return typeof id === 'string' && id.length >= 10 && id.length <= MAX_ENTITY_ID_LENGTH;
}

async function getCurrentUserForSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) return null;

  return prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true, emailVerified: true, verificationStatus: true },
  });
}

function getMatchmakingAccessError(currentUser) {
  if (!currentUser) return 'Not authenticated';
  if (!currentUser.emailVerified) {
    return 'Please confirm your email address before using match features.';
  }
  if (!canAccessMatchmaking(currentUser)) {
    return 'Your profile is waiting for temple verification. You can complete your profile now, but discovery and messaging stay locked until approval.';
  }
  return null;
}

export async function saveProfile(profileId) {
  const currentUser = await getCurrentUserForSession();
  const accessError = getMatchmakingAccessError(currentUser);
  if (accessError) {
    return { success: false, error: accessError };
  }

  const userId = currentUser.id;

  if (!isValidEntityId(profileId)) {
    return { success: false, error: 'Invalid profile' };
  }
  if (profileId === userId) {
    return { success: false, error: 'You cannot save your own profile' };
  }

  if (!checkRateLimit(userId, 'saveProfile')) {
    return { success: false, error: 'Too many requests. Please wait a moment.' };
  }

  try {
    const target = await prisma.user.findUnique({
      where: { id: profileId },
      select: { id: true },
    });

    if (!target) {
      return { success: false, error: 'That profile is not available.' };
    }

    if (await isBlockedBetween(userId, profileId)) {
      return { success: false, error: 'That profile is not available for matching right now.' };
    }

    // Saving and "Not interested" are opposites, so saving clears any hide.
    await prisma.$transaction([
      prisma.savedProfile.create({
        data: { userId, savedProfileId: profileId },
      }),
      prisma.hiddenProfile.deleteMany({
        where: { userId, hiddenProfileId: profileId },
      }),
    ]);

    revalidatePath('/dashboard/saved');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');

    return { success: true };
  } catch (err) {
    if (err?.code === 'P2002') {
      return { success: false, error: 'You have already saved this profile.' };
    }
    console.error('saveProfile error', err);
    return { success: false, error: 'Unable to save this profile right now.' };
  }
}

export async function unsaveProfile(profileId) {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = currentUser.id;

  if (!isValidEntityId(profileId)) {
    return { success: false, error: 'Invalid profile' };
  }

  if (!checkRateLimit(userId, 'unsaveProfile')) {
    return { success: false, error: 'Too many requests. Please wait a moment.' };
  }

  try {
    const deleted = await prisma.savedProfile.deleteMany({
      where: { userId, savedProfileId: profileId },
    });

    if (deleted.count === 0) {
      return { success: false, error: 'That profile is not currently saved.' };
    }

    revalidatePath('/dashboard/saved');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');

    return { success: true };
  } catch (err) {
    console.error('unsaveProfile error', err);
    return { success: false, error: 'Unable to unsave this profile right now.' };
  }
}

export async function getSavedProfiles() {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    // Blocked relationships are hidden in both directions, matching Discover:
    // a saved profile disappears from the list if either party blocks the other.
    const blockedUserIds = await getBlockedUserIdSet(currentUser.id);

    const saved = await prisma.savedProfile.findMany({
      where: {
        userId: currentUser.id,
        savedProfileId: { notIn: [...blockedUserIds] },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        savedProfile: {
          select: {
            id: true,
            name: true,
            dob: true,
            city: true,
            location: true,
            temple: true,
            isInitiated: true,
            chantingRounds: true,
            profilePhoto: true,
            lastSeen: true,
            verificationStatus: true,
            // Used to apply profile visibility (lib/profile-visibility.js).
            role: true,
            profileVisibility: true,
          },
        },
      },
    });

    return { success: true, data: saved };
  } catch (err) {
    console.error('getSavedProfiles error', err);
    return { success: false, error: 'Unable to load your saved profiles right now.' };
  }
}

export async function isProfileSaved(profileId) {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  if (!isValidEntityId(profileId)) {
    return { success: false, error: 'Invalid profile' };
  }

  try {
    const existing = await prisma.savedProfile.findUnique({
      where: { userId_savedProfileId: { userId: currentUser.id, savedProfileId: profileId } },
      select: { id: true },
    });

    return { success: true, saved: Boolean(existing) };
  } catch (err) {
    console.error('isProfileSaved error', err);
    return { success: false, error: 'Unable to check saved status right now.' };
  }
}

/**
 * Fetch the full set of saved profile IDs for a user in a single query.
 * Used to annotate candidate lists (e.g. Discover) without an isProfileSaved
 * round-trip per card.
 */
export async function getSavedProfileIdSet(userId) {
  if (!userId) return new Set();
  const saved = await prisma.savedProfile.findMany({
    where: { userId },
    select: { savedProfileId: true },
  });
  return new Set(saved.map((s) => s.savedProfileId));
}
