import { prisma } from "./prisma";
import { calculateCompatibility, getAge } from "./matching";
import { getSavedProfiles } from "./saved-profile-actions";
import { getSuggestedProfileIdSet } from "./suggestion-actions";

/**
 * Build the display entries for the current user's saved profiles
 * (compatibility, interest state, temple-suggestion flag). Shared by the
 * Saved Profiles page and the Discover "Saved" tab.
 */
export async function buildSavedProfileEntries(currentUser, { isTempleAdmin = false } = {}) {
  const savedResult = await getSavedProfiles();
  const savedRows = savedResult.success ? savedResult.data : [];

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

  return savedRows.map((row) => ({
    savedRecordId: row.id,
    savedAt: row.createdAt,
    profile: row.savedProfile,
    age: getAge(row.savedProfile.dob),
    compatibility: calculateCompatibility(currentUser, row.savedProfile),
    interestState: connectionByProfileId.get(row.savedProfile.id) || "available",
    isSuggested: suggestedProfileIds.has(row.savedProfile.id),
  }));
}
