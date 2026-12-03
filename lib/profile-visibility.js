// Profile visibility: a devotee can switch their profile between public and private.
// Temple verification (canAccessMatchmaking) is required in both modes; visibility only
// narrows who can see whom on top of that.
//
// Public  — the normal behaviour: shown in Discover and open to anyone with matchmaking access.
// Private — hidden from Discover, the overview's top matches and other devotees' saved lists,
//           and the private devotee cannot browse Discover themselves. They can still see
//           and respond to profiles the temple authorities suggested to them.
//
// In both modes, existing connections (PENDING or ACCEPTED, in either direction) are left
// untouched: both sides keep seeing each other, responding to requests and messaging.
// A profile the temple suggested to a viewer stays viewable by that viewer, so temple
// introductions work even when one side is private.

import { prisma } from "./prisma";
import { isTempleAdminRole, isTempleVerifiedStatus } from "./verification";

export const PROFILE_VISIBILITY = Object.freeze({
  PUBLIC: "public",
  PRIVATE: "private",
});

export function isPrivateProfile(user) {
  return user?.profileVisibility === PROFILE_VISIBILITY.PRIVATE;
}

// Prisma `where` fragment for listings that browse profiles (Discover, top matches).
export const PUBLIC_VISIBILITY_WHERE = Object.freeze({ profileVisibility: PROFILE_VISIBILITY.PUBLIC });

/**
 * IDs of profiles the viewer may see regardless of anyone's visibility setting:
 * profiles they share a PENDING/ACCEPTED connection with, and profiles the temple
 * actively (ACTIVE/VIEWED) suggested to them.
 */
export async function getAlwaysVisibleProfileIdSet(viewerId) {
  if (!viewerId) return new Set();

  const [connections, suggestions] = await Promise.all([
    prisma.connection.findMany({
      where: {
        status: { in: ["PENDING", "ACCEPTED"] },
        OR: [{ senderId: viewerId }, { receiverId: viewerId }],
      },
      select: { senderId: true, receiverId: true },
    }),
    prisma.profileSuggestion.findMany({
      where: { suggestedToUserId: viewerId, status: { in: ["ACTIVE", "VIEWED"] } },
      select: { suggestedProfileId: true },
    }),
  ]);

  const ids = new Set();
  connections.forEach((c) => ids.add(c.senderId === viewerId ? c.receiverId : c.senderId));
  suggestions.forEach((s) => ids.add(s.suggestedProfileId));
  return ids;
}

/**
 * Whether `viewer` may see `profile` given both visibility settings.
 * `profile` needs id, role, verificationStatus and profileVisibility.
 * Pass a precomputed `alwaysVisibleIds` set when checking many profiles.
 * Blocks are checked separately by callers (getBlockedUserIdSet / isBlockedBetween).
 */
export function canViewProfileWith(viewer, profile, alwaysVisibleIds) {
  if (!viewer || !profile) return false;
  if (isTempleAdminRole(viewer.role)) return true;
  if (isTempleAdminRole(profile.role)) return false;
  // Temple verification is required whatever the visibility; the exceptions below
  // only lift the privacy restriction, never the verification requirement.
  if (!isTempleVerifiedStatus(profile.verificationStatus)) return false;
  if (alwaysVisibleIds.has(profile.id)) return true;
  if (isPrivateProfile(viewer)) return false;
  return !isPrivateProfile(profile);
}

export async function canViewProfile(viewer, profile) {
  if (!viewer || !profile) return false;
  if (isTempleAdminRole(viewer.role)) return true;
  const alwaysVisibleIds = await getAlwaysVisibleProfileIdSet(viewer.id);
  return canViewProfileWith(viewer, profile, alwaysVisibleIds);
}
