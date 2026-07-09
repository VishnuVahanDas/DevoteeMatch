'use server';

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { USER_ROLES } from './verification';
import { logAdminReportResolution } from './admin-audit';

const MAX_ENTITY_ID_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 1000;

const REPORT_REASONS = ['FAKE_PROFILE', 'INAPPROPRIATE_CONTENT', 'HARASSMENT', 'SPAM', 'OTHER'];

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
  const noHtml = val.replace(/<[^>]*>/g, '');
  const decoded = noHtml
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/');
  return decoded.trim().slice(0, maxLen);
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
 * Whether a block exists between two users in either direction.
 * Used to guard candidate lists, connection creation, and messaging.
 */
export async function isBlockedBetween(userAId, userBId) {
  if (!userAId || !userBId) return false;
  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: userAId, blockedUserId: userBId },
        { blockerId: userBId, blockedUserId: userAId },
      ],
    },
    select: { id: true },
  });
  return Boolean(block);
}

/**
 * Fetch the full set of user IDs blocked in either direction for a given user.
 * Used to filter candidate lists (e.g. Discover) in a single query.
 */
export async function getBlockedUserIdSet(userId) {
  if (!userId) return new Set();
  const blocks = await prisma.block.findMany({
    where: {
      OR: [{ blockerId: userId }, { blockedUserId: userId }],
    },
    select: { blockerId: true, blockedUserId: true },
  });

  const ids = new Set();
  blocks.forEach((b) => {
    ids.add(b.blockerId === userId ? b.blockedUserId : b.blockerId);
  });
  return ids;
}

export async function reportUser(reportedUserId, reason, description) {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  const reporterId = currentUser.id;

  if (!isValidEntityId(reportedUserId)) {
    return { success: false, error: 'Invalid profile' };
  }
  if (reportedUserId === reporterId) {
    return { success: false, error: 'You cannot report yourself' };
  }

  const safeReason = REPORT_REASONS.includes(reason) ? reason : null;
  if (!safeReason) {
    return { success: false, error: 'Please choose a valid reason' };
  }

  const safeDescription = sanitizeString(description, MAX_DESCRIPTION_LENGTH) || null;

  if (!checkRateLimit(reporterId, 'reportUser', 5, 24 * 60 * 60 * 1000)) {
    return { success: false, error: 'You have reached the daily limit for reports. Please try again tomorrow.' };
  }

  try {
    const reportedUser = await prisma.user.findUnique({
      where: { id: reportedUserId },
      select: { id: true },
    });

    if (!reportedUser) {
      return { success: false, error: 'That profile is not available.' };
    }

    await prisma.report.create({
      data: {
        reporterId,
        reportedUserId,
        reason: safeReason,
        description: safeDescription,
      },
    });

    revalidatePath('/dashboard/admin/reports');

    return { success: true };
  } catch (err) {
    console.error('reportUser error', err);
    return { success: false, error: 'Unable to submit the report right now.' };
  }
}

export async function blockUser(blockedUserId) {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  const blockerId = currentUser.id;

  if (!isValidEntityId(blockedUserId)) {
    return { success: false, error: 'Invalid profile' };
  }
  if (blockedUserId === blockerId) {
    return { success: false, error: 'You cannot block yourself' };
  }

  if (!checkRateLimit(blockerId, 'blockUser', 20)) {
    return { success: false, error: 'Too many requests. Please wait a moment.' };
  }

  try {
    const target = await prisma.user.findUnique({
      where: { id: blockedUserId },
      select: { id: true },
    });

    if (!target) {
      return { success: false, error: 'That profile is not available.' };
    }

    const existing = await prisma.block.findUnique({
      where: { blockerId_blockedUserId: { blockerId, blockedUserId } },
      select: { id: true },
    });

    if (existing) {
      return { success: false, error: 'You have already blocked this user.' };
    }

    await prisma.block.create({
      data: { blockerId, blockedUserId },
    });

    revalidatePath('/dashboard');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');
    revalidatePath('/dashboard/messages');
    revalidatePath('/dashboard/account-management');

    return { success: true };
  } catch (err) {
    if (err?.code === 'P2002') {
      return { success: false, error: 'You have already blocked this user.' };
    }
    console.error('blockUser error', err);
    return { success: false, error: 'Unable to block this user right now.' };
  }
}

export async function unblockUser(blockedUserId) {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  const blockerId = currentUser.id;

  if (!isValidEntityId(blockedUserId)) {
    return { success: false, error: 'Invalid profile' };
  }

  if (!checkRateLimit(blockerId, 'unblockUser', 20)) {
    return { success: false, error: 'Too many requests. Please wait a moment.' };
  }

  try {
    const deleted = await prisma.block.deleteMany({
      where: { blockerId, blockedUserId },
    });

    if (deleted.count === 0) {
      return { success: false, error: 'That user is not currently blocked.' };
    }

    revalidatePath('/dashboard');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');
    revalidatePath('/dashboard/messages');
    revalidatePath('/dashboard/account-management');

    return { success: true };
  } catch (err) {
    console.error('unblockUser error', err);
    return { success: false, error: 'Unable to unblock this user right now.' };
  }
}

export async function getBlockedUsers() {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const blocks = await prisma.block.findMany({
      where: { blockerId: currentUser.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        blockedUser: {
          select: { id: true, name: true, profilePhoto: true, city: true, location: true },
        },
      },
    });

    return { success: true, data: blocks };
  } catch (err) {
    console.error('getBlockedUsers error', err);
    return { success: false, error: 'Unable to load your blocked users right now.' };
  }
}

const RESOLVABLE_STATUSES = ['ACTION_TAKEN', 'DISMISSED'];

/**
 * Admin-only: mark a pending report as ACTION_TAKEN or DISMISSED.
 * Follows the redirect-with-query-param convention used by the other admin
 * actions in lib/actions.js (approveTempleProfile, unverifyTempleProfile).
 */
export async function resolveReport(formData) {
  let redirectTarget = '/dashboard/admin/reports?resolveError=resolve_failed';

  try {
    const adminUser = await requireTempleAdminUser();
    if (!adminUser) {
      redirectTarget = '/dashboard/admin/reports?resolveError=not_authorized';
    } else {
      const reportId = sanitizeString(formData.get('reportId'), MAX_ENTITY_ID_LENGTH);
      const decision = sanitizeString(formData.get('decision'), 40);

      if (!reportId || !RESOLVABLE_STATUSES.includes(decision)) {
        redirectTarget = '/dashboard/admin/reports?resolveError=invalid_report';
      } else if (!checkRateLimit(adminUser.id, 'resolveReport', 30)) {
        redirectTarget = '/dashboard/admin/reports?resolveError=rate_limited';
      } else {
        const report = await prisma.report.findUnique({
          where: { id: reportId },
          select: { id: true, status: true, reportedUserId: true },
        });

        if (!report) {
          redirectTarget = '/dashboard/admin/reports?resolveError=invalid_report';
        } else if (report.status !== 'PENDING') {
          redirectTarget = '/dashboard/admin/reports?resolveError=already_resolved';
        } else {
          await prisma.report.update({
            where: { id: reportId },
            data: {
              status: decision,
              reviewedAt: new Date(),
              reviewedById: adminUser.id,
            },
          });

          logAdminReportResolution(adminUser, report.id, decision, report.reportedUserId);

          revalidatePath('/dashboard/admin/reports');
          redirectTarget = '/dashboard/admin/reports?resolved=1';
        }
      }
    }
  } catch (err) {
    console.error('resolveReport error', err);
    redirectTarget = err?.code === 'P2025'
      ? '/dashboard/admin/reports?resolveError=invalid_report'
      : '/dashboard/admin/reports?resolveError=resolve_failed';
  }

  redirect(redirectTarget);
}
