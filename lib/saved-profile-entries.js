import { prisma } from "./prisma";
import { calculateCompatibility, getAge } from "./matching";
import { getSavedProfiles } from "./saved-profile-actions";
import { getSuggestedProfileIdSet } from "./suggestion-actions";
import { getAlwaysVisibleProfileIdSet, canViewProfileWith } from "./profile-visibility";

/**
 * Build the display entries for the current user's saved profiles
 * (compatibility, interest state, temple-suggestion flag). Shared by the
 * Saved Profiles page and the Discover "Saved" tab.
 */
export async function buildSavedProfileEntries(currentUser, { isTempleAdmin = false } = {}) {
  const savedResult = await getSavedProfiles();
  const allSavedRows = savedResult.success ? savedResult.data : [];

  // Drop saved profiles that went private (unless connected or temple-suggested),
  // and, for a private viewer, everything except connected or temple-suggested profiles.
  const alwaysVisibleIds = isTempleAdmin ? new Set() : await getAlwaysVisibleProfileIdSet(currentUser.id);
  const savedRows = isTempleAdmin
    ? allSavedRows
    : allSavedRows.filter((row) => canViewProfileWith(currentUser, row.savedProfile, alwaysVisibleIds));

  const savedProfileIds = savedRows.map((row) => row.savedProfile.id);

  const existingConnections = savedProfileIds.length > 0
    ? await prisma.connection.findMany({
        where: {
          OR: [
            { senderId: currentUser.id, receiverId: { in: savedProfileIds } },
            { receiverId: currentUser.id, senderId: { in: savedProfileIds } },
          ],
        },
        select: { senderId: true, receiverId: true, status: true },
      })
    : [];

  const connectionByProfileId = new Map();
  existingConnections.forEach((c) => {
    const otherId = c.senderId === currentUser.id ? c.receiverId : c.senderId;
    const state = c.status === "ACCEPTED"
      ? "connected"
      : c.senderId === currentUser.id
        ? "sent"
        : "received";
    connectionByProfileId.set(otherId, state);
  });

  const suggestedProfileIds = isTempleAdmin ? new Set() : await getSuggestedProfileIdSet(currentUser.id);

  return savedRows.map(({ savedProfile: { role, profileVisibility, ...profile }, ...row }) => ({
    savedRecordId: row.id,
    savedAt: row.createdAt,
    profile,
    age: getAge(profile.dob),
    compatibility: calculateCompatibility(currentUser, profile),
    interestState: connectionByProfileId.get(profile.id) || "available",
    isSuggested: suggestedProfileIds.has(profile.id),
  }));
}
