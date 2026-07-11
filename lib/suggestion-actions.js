'use server';

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { USER_ROLES } from './verification';
import { logAdminProfileSuggestion } from './admin-audit';
import { getBlockedUserIdSet } from './report-actions';
import { buildComparableProfile, COMPARE_PROFILE_SELECT } from './profile-comparison';
import { sendProfileSuggestionEmail } from '@/emails/send.js';

// Better Auth generates 32-character user IDs by default.
const MAX_ENTITY_ID_LENGTH = 128;

// Simple in-memory rate limiter (per user, for writes), mirroring lib/actions.js.
const rateLimitStore = new Map();
function checkRateLimit(userId, key, max = 20, windowMs = 60000) {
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
    select: { id: true, name: true, email: true, role: true },
  });
}

async function requireTempleAdminUser() {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser || currentUser.role !== USER_ROLES.TEMPLE_ADMIN) {
    return null;
  }
  return currentUser;
}

/**
 * Admin-only: recommend a profile to a user with a "Recommended by Temple" badge.
 * Never bypasses the normal interest/connection flow — the user still has to
 * express interest themselves. If a PENDING or ACCEPTED Connection already
 * exists between the two, that flow already covers this pair, so no
 * suggestion is created.
 */
export async function suggestProfileToUser(suggestedToUserId, suggestedProfileId) {
  const adminUser = await requireTempleAdminUser();
  if (!adminUser) {
    return { success: false, error: 'You do not have permission to suggest profiles.' };
  }

  if (!isValidEntityId(suggestedToUserId) || !isValidEntityId(suggestedProfileId)) {
    return { success: false, error: 'Invalid profile' };
  }
  if (suggestedToUserId === suggestedProfileId) {
    return { success: false, error: 'Cannot suggest a profile to itself.' };
  }

  if (!checkRateLimit(adminUser.id, 'suggestProfileToUser', 30)) {
    return { success: false, error: 'Too many requests. Please wait a moment and try again.' };
  }

  try {
    const [suggestedToUser, suggestedProfile] = await Promise.all([
      prisma.user.findUnique({
        where: { id: suggestedToUserId },
        select: { id: true, name: true, email: true, role: true },
      }),
      prisma.user.findUnique({
        where: { id: suggestedProfileId },
        select: { id: true, name: true, role: true },
      }),
    ]);

    if (!suggestedToUser || suggestedToUser.role === USER_ROLES.TEMPLE_ADMIN) {
      return { success: false, error: 'The recipient profile is not available.' };
    }
    if (!suggestedProfile || suggestedProfile.role === USER_ROLES.TEMPLE_ADMIN) {
      return { success: false, error: 'The suggested profile is not available.' };
    }

    const existingConnection = await prisma.connection.findFirst({
      where: {
        status: { in: ['PENDING', 'ACCEPTED'] },
        OR: [
          { senderId: suggestedToUserId, receiverId: suggestedProfileId },
          { senderId: suggestedProfileId, receiverId: suggestedToUserId },
        ],
      },
      select: { id: true },
    });

    if (existingConnection) {
      return {
        success: false,
        error: 'These two devotees already have an interest or connection between them, so the normal flow already covers this pair.',
      };
    }

    const suggestion = await prisma.profileSuggestion.upsert({
      where: {
        suggestedToUserId_suggestedProfileId: { suggestedToUserId, suggestedProfileId },
      },
      create: {
        suggestedToUserId,
        suggestedProfileId,
        suggestedByAdminId: adminUser.id,
        status: 'ACTIVE',
      },
      update: {
        status: 'ACTIVE',
        suggestedByAdminId: adminUser.id,
        viewedAt: null,
      },
    });

    await prisma.notification.create({
      data: {
        userId: suggestedToUserId,
        type: 'PROFILE_SUGGESTION',
        title: 'A profile has been recommended for you',
        body: `The temple administration recommended ${suggestedProfile.name}'s profile for you.`,
        relatedId: suggestion.id,
      },
    });

    try {
      const baseURL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
      const profileUrl = new URL(`/dashboard/discover/${suggestedProfileId}`, baseURL).toString();
      await sendProfileSuggestionEmail({
        to: suggestedToUser.email,
        name: suggestedToUser.name,
        suggestedName: suggestedProfile.name,
        url: profileUrl,
      });
    } catch (emailErr) {
      console.error('suggestProfileToUser email error', emailErr);
    }

    logAdminProfileSuggestion(adminUser, suggestedToUserId, suggestedProfileId);

    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');
    revalidatePath('/dashboard/notifications');

    return { success: true };
  } catch (err) {
    console.error('suggestProfileToUser error', err);
    return { success: false, error: 'Unable to suggest this profile right now.' };
  }
}

/**
 * User-facing: ACTIVE/VIEWED suggestions for the current user, shaped with
 * buildComparableProfile (same shape compareProfiles uses). Any ACTIVE rows
 * returned here are marked VIEWED as a side effect of this read, mirroring
 * the audit-on-view idiom already used by compareProfiles/logAdminProfileView.
 * DISMISSED suggestions (including ones auto-dismissed by a mutual match)
 * are never returned.
 */
export async function getMySuggestions() {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const blockedUserIds = await getBlockedUserIdSet(currentUser.id);

    const suggestions = await prisma.profileSuggestion.findMany({
      where: {
        suggestedToUserId: currentUser.id,
        status: { in: ['ACTIVE', 'VIEWED'] },
        suggestedProfileId: { notIn: [...blockedUserIds] },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        createdAt: true,
        viewedAt: true,
        suggestedProfile: { select: COMPARE_PROFILE_SELECT },
      },
    });

    const activeIds = suggestions.filter((s) => s.status === 'ACTIVE').map((s) => s.id);
    if (activeIds.length > 0) {
      await prisma.profileSuggestion.updateMany({
        where: { id: { in: activeIds } },
        data: { status: 'VIEWED', viewedAt: new Date() },
      });
    }

    const data = suggestions.map((s) => ({
      id: s.id,
      status: activeIds.includes(s.id) ? 'VIEWED' : s.status,
      createdAt: s.createdAt,
      viewedAt: activeIds.includes(s.id) ? new Date() : s.viewedAt,
      profile: buildComparableProfile(s.suggestedProfile),
    }));

    return { success: true, data };
  } catch (err) {
    console.error('getMySuggestions error', err);
    return { success: false, error: 'Unable to load your suggestions right now.' };
  }
}

/**
 * Fetch the set of profile IDs actively (ACTIVE/VIEWED) suggested to a user,
 * for annotating candidate cards without a per-card round trip — mirrors
 * getSavedProfileIdSet / getBlockedUserIdSet.
 */
export async function getSuggestedProfileIdSet(userId) {
  if (!userId) return new Set();
  const suggestions = await prisma.profileSuggestion.findMany({
    where: { suggestedToUserId: userId, status: { in: ['ACTIVE', 'VIEWED'] } },
    select: { suggestedProfileId: true },
  });
  return new Set(suggestions.map((s) => s.suggestedProfileId));
}

export async function dismissSuggestion(suggestionId) {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  if (!isValidEntityId(suggestionId)) {
    return { success: false, error: 'Invalid request' };
  }

  if (!checkRateLimit(currentUser.id, 'dismissSuggestion', 30)) {
    return { success: false, error: 'Too many requests. Please wait a moment.' };
  }

  try {
    const updated = await prisma.profileSuggestion.updateMany({
      where: { id: suggestionId, suggestedToUserId: currentUser.id },
      data: { status: 'DISMISSED' },
    });

    if (updated.count === 0) {
      return { success: false, error: 'That suggestion is not available.' };
    }

    revalidatePath('/dashboard/notifications');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');

    return { success: true };
  } catch (err) {
    console.error('dismissSuggestion error', err);
    return { success: false, error: 'Unable to dismiss this suggestion right now.' };
  }
}

/**
 * Dismiss any ProfileSuggestion between two users whose Connection just
 * became ACCEPTED — the badge is redundant once a match has actually formed.
 * Best-effort: called from acceptConnection in lib/actions.js and must never
 * fail the connection acceptance itself.
 */
export async function dismissSuggestionsBetween(userAId, userBId) {
  try {
    await prisma.profileSuggestion.updateMany({
      where: {
        status: { in: ['ACTIVE', 'VIEWED'] },
        OR: [
          { suggestedToUserId: userAId, suggestedProfileId: userBId },
          { suggestedToUserId: userBId, suggestedProfileId: userAId },
        ],
      },
      data: { status: 'DISMISSED' },
    });
  } catch (err) {
    console.error('dismissSuggestionsBetween error', err);
  }
}
