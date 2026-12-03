'use server';

// "Not interested" — lets a user hide a profile from their own Discover list
// and later restore it. Hiding is private: the other user is never notified
// and their own Discover is unaffected (unlike Block, which is two-way).

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { canAccessMatchmaking } from './verification';
import { getBlockedUserIdSet } from './report-actions';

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
    select: { id: true, role: true, emailVerified: true, verificationStatus: true },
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

function revalidateDiscover() {
  revalidatePath('/dashboard/discover');
  revalidatePath('/dashboard/discover/[profileId]');
  revalidatePath('/dashboard/saved');
}

export async function hideProfile(profileId) {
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
    return { success: false, error: 'You cannot hide your own profile' };
  }

  if (!checkRateLimit(userId, 'hideProfile')) {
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

    // "Not interested" and "Saved" are opposites, so hiding drops any bookmark.
    await prisma.$transaction([
      prisma.hiddenProfile.upsert({
        where: { userId_hiddenProfileId: { userId, hiddenProfileId: profileId } },
        create: { userId, hiddenProfileId: profileId },
        update: {},
      }),
      prisma.savedProfile.deleteMany({
        where: { userId, savedProfileId: profileId },
      }),
    ]);

    revalidateDiscover();

    return { success: true };
  } catch (err) {
    console.error('hideProfile error', err);
    return { success: false, error: 'Unable to hide this profile right now.' };
  }
}

export async function unhideProfile(profileId) {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = currentUser.id;

  if (!isValidEntityId(profileId)) {
    return { success: false, error: 'Invalid profile' };
  }

  if (!checkRateLimit(userId, 'unhideProfile')) {
    return { success: false, error: 'Too many requests. Please wait a moment.' };
  }

  try {
    const deleted = await prisma.hiddenProfile.deleteMany({
      where: { userId, hiddenProfileId: profileId },
    });

    if (deleted.count === 0) {
      return { success: false, error: 'That profile is not currently hidden.' };
    }

    revalidateDiscover();

    return { success: true };
  } catch (err) {
    console.error('unhideProfile error', err);
    return { success: false, error: 'Unable to unhide this profile right now.' };
  }
}

export async function getHiddenProfiles() {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    // Blocked relationships stay invisible everywhere, including this list.
    const blockedUserIds = await getBlockedUserIdSet(currentUser.id);

    const hidden = await prisma.hiddenProfile.findMany({
      where: {
        userId: currentUser.id,
        hiddenProfileId: { notIn: [...blockedUserIds] },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        hiddenProfile: {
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
            // Used to apply profile visibility (lib/profile-visibility.js).
            role: true,
            verificationStatus: true,
            profileVisibility: true,
          },
        },
      },
    });

    return { success: true, data: hidden };
  } catch (err) {
    console.error('getHiddenProfiles error', err);
    return { success: false, error: 'Unable to load your hidden profiles right now.' };
  }
}

export async function isProfileHidden(profileId) {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  if (!isValidEntityId(profileId)) {
    return { success: false, error: 'Invalid profile' };
  }

  try {
    const existing = await prisma.hiddenProfile.findUnique({
      where: { userId_hiddenProfileId: { userId: currentUser.id, hiddenProfileId: profileId } },
      select: { id: true },
    });

    return { success: true, hidden: Boolean(existing) };
  } catch (err) {
    console.error('isProfileHidden error', err);
    return { success: false, error: 'Unable to check hidden status right now.' };
  }
}

/**
 * Fetch the full set of hidden profile IDs for a user in a single query,
 * so Discover can exclude them without a per-candidate lookup.
 */
export async function getHiddenProfileIdSet(userId) {
  if (!userId) return new Set();
  const hidden = await prisma.hiddenProfile.findMany({
    where: { userId },
    select: { hiddenProfileId: true },
  });
  return new Set(hidden.map((h) => h.hiddenProfileId));
}
