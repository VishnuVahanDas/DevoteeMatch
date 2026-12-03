'use server';

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { USER_ROLES } from './verification';
import { buildApprovedUserUpdate } from './profile-revision';
import { logAdminProfileChangesReview } from './admin-audit';
import { sendProfileChangesReviewedEmail } from '@/emails/send.js';

const MAX_ENTITY_ID_LENGTH = 128;
const MAX_REASON_LENGTH = 500;
const MAX_PHOTO_IDS = 20;
const CHANGES_PATH = '/dashboard/admin/changes';

// Simple in-memory rate limiter (per user, for writes), mirroring lib/actions.js.
const rateLimitStore = new Map();
function checkRateLimit(userId, key, max = 8, windowMs = 60000) {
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

function sanitizeString(val, maxLen = 500) {
  if (typeof val !== 'string') return '';
  return val.replace(/<[^>]*>/g, '').trim().slice(0, maxLen);
}

function readId(formData, key) {
  return sanitizeString(formData.get(key), MAX_ENTITY_ID_LENGTH);
}

function readPhotoIds(formData) {
  return formData
    .getAll('photoId')
    .map((value) => sanitizeString(value, MAX_ENTITY_ID_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_PHOTO_IDS);
}

async function requireTempleAdminUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true },
  });

  if (!currentUser || currentUser.role !== USER_ROLES.TEMPLE_ADMIN) return null;
  return currentUser;
}

class ReviewError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/**
 * Load exactly what the admin saw. The form carries the revision id + its
 * updatedAt and the pending photo ids that were on screen; if the devotee has
 * edited again since, refuse so the admin never approves unseen content.
 */
async function loadReviewTarget(tx, formData) {
  const userId = readId(formData, 'userId');
  const revisionId = readId(formData, 'revisionId');
  const revisionVersion = sanitizeString(formData.get('revisionVersion'), 40);
  const photoIds = readPhotoIds(formData);

  if (!userId || (!revisionId && photoIds.length === 0)) throw new ReviewError('invalid_request');

  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, preferences: true },
  });
  if (!user || user.role === USER_ROLES.TEMPLE_ADMIN) throw new ReviewError('invalid_request');

  const pendingRevision = await tx.profileRevision.findFirst({
    where: { userId, status: 'PENDING' },
    select: { id: true, changes: true, updatedAt: true },
  });

  if (revisionId) {
    if (!pendingRevision || pendingRevision.id !== revisionId) throw new ReviewError('stale');
    if (pendingRevision.updatedAt.toISOString() !== revisionVersion) throw new ReviewError('stale');
  } else if (pendingRevision) {
    // New field changes arrived after the admin loaded a photos-only card.
    throw new ReviewError('stale');
  }

  const pendingPhotos = await tx.profilePhoto.findMany({
    where: { userId, approved: false },
    select: { id: true },
  });
  const pendingPhotoIds = new Set(pendingPhotos.map((p) => p.id));
  if (pendingPhotoIds.size !== photoIds.length || photoIds.some((id) => !pendingPhotoIds.has(id))) {
    throw new ReviewError('stale');
  }

  return { user, revision: revisionId ? pendingRevision : null, photoIds };
}

function revalidateProfileViews() {
  revalidatePath(CHANGES_PATH);
  revalidatePath('/dashboard/admin');
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/profile');
  revalidatePath('/dashboard/discover');
  revalidatePath('/dashboard/discover/[profileId]');
}

async function notifyUser(user, approved, reason) {
  try {
    const baseURL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    await sendProfileChangesReviewedEmail({
      to: user.email,
      name: user.name,
      approved,
      reason,
      url: new URL('/dashboard/profile', baseURL).toString(),
    });
  } catch (emailErr) {
    console.error('profile changes review email error', emailErr);
  }
}

export async function approveProfileChanges(formData) {
  let redirectTarget = `${CHANGES_PATH}?error=review_failed`;

  try {
    const adminUser = await requireTempleAdminUser();
    if (!adminUser) {
      redirectTarget = `${CHANGES_PATH}?error=not_authorized`;
    } else if (!checkRateLimit(adminUser.id, 'reviewProfileChanges', 30)) {
      redirectTarget = `${CHANGES_PATH}?error=rate_limited`;
    } else {
      const { user, revision, photoIds } = await prisma.$transaction(async (tx) => {
        const target = await loadReviewTarget(tx, formData);
        const now = new Date();

        if (target.revision) {
          await tx.user.update({
            where: { id: target.user.id },
            data: buildApprovedUserUpdate(target.user, target.revision.changes),
          });
          await tx.profileRevision.update({
            where: { id: target.revision.id },
            data: { status: 'APPROVED', reviewedById: adminUser.id, reviewedAt: now },
          });
        }

        if (target.photoIds.length > 0) {
          await tx.profilePhoto.updateMany({
            where: { id: { in: target.photoIds }, userId: target.user.id },
            data: { approved: true },
          });
          await ensureApprovedPrimaryPhoto(tx, target.user.id);
        }

        return target;
      });

      logAdminProfileChangesReview(adminUser, user.id, user.email, 'approve_profile_changes',
        `revision=${revision?.id || 'none'} photos=${photoIds.length}`);
      await notifyUser(user, true, '');
      revalidateProfileViews();
      redirectTarget = `${CHANGES_PATH}?approved=1`;
    }
  } catch (err) {
    if (err instanceof ReviewError) {
      redirectTarget = `${CHANGES_PATH}?error=${err.code}`;
    } else {
      console.error('approveProfileChanges error', err);
    }
  }

  redirect(redirectTarget);
}

export async function rejectProfileChanges(formData) {
  let redirectTarget = `${CHANGES_PATH}?error=review_failed`;

  try {
    const adminUser = await requireTempleAdminUser();
    if (!adminUser) {
      redirectTarget = `${CHANGES_PATH}?error=not_authorized`;
    } else if (!checkRateLimit(adminUser.id, 'reviewProfileChanges', 30)) {
      redirectTarget = `${CHANGES_PATH}?error=rate_limited`;
    } else {
      const reason = sanitizeString(formData.get('reason'), MAX_REASON_LENGTH);

      const { user, revision, photoIds } = await prisma.$transaction(async (tx) => {
        const target = await loadReviewTarget(tx, formData);

        if (target.revision) {
          await tx.profileRevision.update({
            where: { id: target.revision.id },
            data: {
              status: 'REJECTED',
              rejectionReason: reason || null,
              reviewedById: adminUser.id,
              reviewedAt: new Date(),
            },
          });
        }

        if (target.photoIds.length > 0) {
          await tx.profilePhoto.deleteMany({
            where: { id: { in: target.photoIds }, userId: target.user.id, approved: false },
          });
        }

        return target;
      });

      logAdminProfileChangesReview(adminUser, user.id, user.email, 'reject_profile_changes',
        `revision=${revision?.id || 'none'} photos=${photoIds.length}${reason ? ` reason=${reason}` : ''}`);
      await notifyUser(user, false, reason);
      revalidateProfileViews();
      redirectTarget = `${CHANGES_PATH}?rejected=1`;
    }
  } catch (err) {
    if (err instanceof ReviewError) {
      redirectTarget = `${CHANGES_PATH}?error=${err.code}`;
    } else {
      console.error('rejectProfileChanges error', err);
    }
  }

  redirect(redirectTarget);
}

/**
 * The devotee discards their own pending field changes; the approved profile
 * stays as it is. Pending photos are managed (deleted) from the gallery itself.
 */
export async function withdrawProfileChanges() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');

  let redirectTarget = '/dashboard/profile?error=save_failed';
  try {
    if (!checkRateLimit(session.user.id, 'withdrawProfileChanges', 5)) {
      redirectTarget = '/dashboard/profile?error=rate_limited';
    } else {
      await prisma.profileRevision.deleteMany({
        where: { userId: session.user.id, status: 'PENDING' },
      });
      revalidatePath('/dashboard/profile');
      revalidatePath(CHANGES_PATH);
      redirectTarget = '/dashboard/profile?withdrawn=1';
    }
  } catch (err) {
    console.error('withdrawProfileChanges error', err);
  }

  redirect(redirectTarget);
}

/**
 * Make sure the public primary photo (User.profilePhoto) is an approved one.
 * Used when photos are approved for a user who had no approved primary yet.
 */
async function ensureApprovedPrimaryPhoto(tx, userId) {
  const primary = await tx.profilePhoto.findFirst({
    where: { userId, isPrimary: true, approved: true },
    select: { id: true },
  });
  if (primary) return;

  const first = await tx.profilePhoto.findFirst({
    where: { userId, approved: true },
    orderBy: { order: 'asc' },
    select: { id: true, url: true },
  });
  if (!first) return;

  await tx.profilePhoto.updateMany({ where: { userId, isPrimary: true }, data: { isPrimary: false } });
  await tx.profilePhoto.update({ where: { id: first.id }, data: { isPrimary: true } });
  await tx.user.update({ where: { id: userId }, data: { profilePhoto: first.url } });
}
