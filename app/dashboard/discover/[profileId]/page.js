import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCompatibilityBreakdown } from "@/lib/matching";
import { expressInterest } from "@/lib/actions";
import {
  USER_ROLES,
  VERIFICATION_STATUSES,
  canAccessMatchmaking,
  getMatchmakingAccessState,
} from "@/lib/verification";
import TempleAccessNotice from "@/components/TempleAccessNotice";
import DiscoverProfileActions from "@/components/DiscoverProfileActions";
import PublicProfileView, { PUBLIC_PROFILE_SELECT } from "@/components/PublicProfileView";
import { isBlockedBetween, reportUser, blockUser } from "@/lib/report-actions";
import { isProfileSaved, saveProfile, unsaveProfile } from "@/lib/saved-profile-actions";
import { getSuggestedProfileIdSet } from "@/lib/suggestion-actions";
import { isProfileHidden, hideProfile, unhideProfile } from "@/lib/hidden-profile-actions";
import TempleRecommendationBadge from "@/components/TempleRecommendationBadge";
import { canViewProfile } from "@/lib/profile-visibility";

export const dynamic = "force-dynamic";

export default async function DiscoverProfilePage({ params }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return <div>Please log in.</div>;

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
          <h1 className="text-3xl font-semibold tracking-tight">Discover Profile</h1>
          <Link href="/dashboard/discover" className="text-sm text-[#9B2335] hover:underline">
            ← Back to Discover
          </Link>
        </div>

        <TempleAccessNotice
          badge={accessState === "awaiting_temple_review" ? "Temple Review Pending" : "Profile Locked"}
          title="Discovery unlocks after temple review."
          description="You are signed in after email confirmation, and you can continue completing your profile. Other devotees stay hidden until temple administration approves your profile details."
          primaryHref="/dashboard/profile"
          primaryLabel="Complete My Profile"
          secondaryHref="/dashboard/discover"
          secondaryLabel="Back to Discover"
        />
      </div>
    );
  }

  const resolvedParams = await params;
  const profileId = resolvedParams?.profileId;

  if (!profileId) notFound();

  if (profileId === currentUser.id) {
    redirect("/dashboard/profile/preview");
  }

  const profile = await prisma.user.findUnique({
    where: { id: profileId },
    select: PUBLIC_PROFILE_SELECT,
  });

  if (!profile) notFound();

  if (!isTempleAdmin && await isBlockedBetween(currentUser.id, profile.id)) notFound();

  const existingConnection = await prisma.connection.findFirst({
    where: {
      OR: [
        { senderId: currentUser.id, receiverId: profile.id },
        { senderId: profile.id, receiverId: currentUser.id },
      ],
    },
    select: { senderId: true, receiverId: true, status: true },
  });

  const isPublicProfile = profile.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED;
  if (profile.role === USER_ROLES.TEMPLE_ADMIN && !isTempleAdmin) notFound();
  if (!isTempleAdmin && !isPublicProfile) notFound();
  // Private profiles (and private viewers) are limited to connections and temple suggestions.
  if (!isTempleAdmin && !(await canViewProfile(currentUser, profile))) notFound();

  const interestState = existingConnection
    ? (existingConnection.status === "ACCEPTED"
      ? "connected"
      : existingConnection.senderId === currentUser.id
        ? "sent"
        : "received")
    : "available";

  const savedResult = isTempleAdmin ? null : await isProfileSaved(profile.id);
  const isSaved = Boolean(savedResult?.success && savedResult.saved);
  const hiddenResult = isTempleAdmin ? null : await isProfileHidden(profile.id);
  const isHidden = Boolean(hiddenResult?.success && hiddenResult.hidden);

  const suggestedProfileIds = isTempleAdmin ? new Set() : await getSuggestedProfileIdSet(currentUser.id);
  const isSuggested = suggestedProfileIds.has(profile.id);

  const compatibility = getCompatibilityBreakdown(currentUser, profile);

  return (
    <PublicProfileView
      profile={profile}
      compatibility={compatibility}
      isAdminView={isTempleAdmin}
      headerBadge={isSuggested ? (
        <TempleRecommendationBadge className="inline-flex items-center gap-1 rounded-full border border-[#C9A961]/40 bg-[#FFF7E6] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[1.2px] text-[#9B2335] mb-2" />
      ) : null}
      actions={(
        <DiscoverProfileActions
          profileId={profile.id}
          profileName={profile.name}
          expressInterestAction={expressInterest}
          reportUserAction={reportUser}
          blockUserAction={blockUser}
          saveProfileAction={saveProfile}
          unsaveProfileAction={unsaveProfile}
          isSaved={isSaved}
          interestState={interestState}
          isTempleAdmin={isTempleAdmin}
          hideProfileAction={hideProfile}
          unhideProfileAction={unhideProfile}
          isHidden={isHidden}
        />
      )}
      nextStep={(
        <section className="sacred-card p-6 rounded-2xl">
          <h2 className="text-lg font-semibold tracking-tight mb-3">Next Step</h2>
          <p className="text-sm text-[#6B5B4F] leading-7">
            If this profile feels promising, use Express Interest above to send a respectful signal.
          </p>
        </section>
      )}
    />
  );
}
