import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import Link from "next/link";
import { calculateCompatibility, getAge } from "@/lib/matching";
import { expressInterest } from "@/lib/actions";
import { unsaveProfile, getSavedProfiles } from "@/lib/saved-profile-actions";
import { getSuggestedProfileIdSet } from "@/lib/suggestion-actions";
import { USER_ROLES, canAccessMatchmaking, getMatchmakingAccessState } from "@/lib/verification";
import TempleAccessNotice from "@/components/TempleAccessNotice";
import SavedProfilesSection from "@/components/SavedProfilesSection";

export const dynamic = 'force-dynamic';

export default async function SavedProfilesPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return <div>Please log in.</div>;
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
  });

  if (!currentUser) return <div>Error loading profile.</div>;

  const isTempleAdmin = currentUser.role === USER_ROLES.TEMPLE_ADMIN;

  if (!canAccessMatchmaking(currentUser) && !isTempleAdmin) {
    const accessState = getMatchmakingAccessState(currentUser);
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-semibold tracking-tight">Saved Profiles</h1>
          <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Back to Overview</Link>
        </div>

        <TempleAccessNotice
          badge={accessState === "awaiting_temple_review" ? "Temple Review Pending" : "Profile Locked"}
          title="Saved profiles unlock after temple review."
          description="You are signed in after email confirmation, and you can continue completing your profile. Discovery and saved profiles stay hidden until temple administration approves your profile details."
          primaryHref="/dashboard/profile"
          primaryLabel="Complete My Profile"
          secondaryHref="/dashboard"
          secondaryLabel="Back to Overview"
        />
      </div>
    );
  }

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

  const savedProfiles = savedRows.map((row) => ({
    savedRecordId: row.id,
    savedAt: row.createdAt,
    profile: row.savedProfile,
    age: getAge(row.savedProfile.dob),
    compatibility: calculateCompatibility(currentUser, row.savedProfile),
    interestState: connectionByProfileId.get(row.savedProfile.id) || "available",
    isSuggested: suggestedProfileIds.has(row.savedProfile.id),
  }));

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-semibold tracking-tight">Saved Profiles</h1>
        <Link href="/dashboard/discover" className="text-sm text-[#9B2335] hover:underline">← Back to Discover</Link>
      </div>

      <SavedProfilesSection
        initialSavedProfiles={savedProfiles}
        isTempleAdmin={isTempleAdmin}
        unsaveProfileAction={unsaveProfile}
        expressInterestAction={expressInterest}
      />
    </div>
  );
}
