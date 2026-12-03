// "Needs attention" counts shown as badges in the dashboard sidebar and bell.
//
// These are computed live from the current state of the data rather than
// stored as notifications. With several temple authorities, a stored
// notification would stay "unread" for everyone even after one authority had
// already handled the item; a live count drops to zero for all of them as
// soon as the work is done.

import { prisma } from './prisma';
import { USER_ROLES, VERIFICATION_STATUSES } from './verification.js';

const NOT_ADMIN = { role: { not: USER_ROLES.TEMPLE_ADMIN } };

/**
 * Pending work for temple authorities.
 *  - reviews: devotees who confirmed their email and are waiting for temple approval
 *  - changes: devotees with profile edits or new photos waiting for re-approval
 *  - reports: user reports not yet handled
 */
export async function getAdminAttentionCounts() {
  const [reviews, revisionUsers, photoUsers, reports] = await Promise.all([
    prisma.user.count({
      where: {
        ...NOT_ADMIN,
        emailVerified: true,
        verificationStatus: VERIFICATION_STATUSES.VERIFIED,
      },
    }),
    prisma.profileRevision.findMany({
      where: { status: 'PENDING', user: NOT_ADMIN },
      select: { userId: true },
      distinct: ['userId'],
    }),
    prisma.profilePhoto.findMany({
      where: { approved: false, user: NOT_ADMIN },
      select: { userId: true },
      distinct: ['userId'],
    }),
    prisma.report.count({ where: { status: 'PENDING' } }),
  ]);

  // One devotee with both a text edit and a new photo is one item to review,
  // matching how /dashboard/admin/changes groups them.
  const changes = new Set([...revisionUsers, ...photoUsers].map((r) => r.userId)).size;

  return { reviews, changes, reports, total: reviews + changes + reports };
}

/**
 * Things waiting for a devotee with matchmaking access.
 *  - requests: interests received and not yet accepted or declined
 *  - messages: unread messages from their accepted connections
 */
export async function getMemberAttentionCounts(userId) {
  const [requests, messages] = await Promise.all([
    prisma.connection.count({ where: { receiverId: userId, status: 'PENDING' } }),
    prisma.message.count({
      where: {
        senderId: { not: userId },
        seenAt: null,
        deletedAt: null,
        connection: {
          status: 'ACCEPTED',
          OR: [{ senderId: userId }, { receiverId: userId }],
        },
      },
    }),
  ]);

  return { requests, messages };
}
