import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import Link from "next/link";
import { calculateCompatibility } from "@/lib/matching";
import { LotusIcon } from "@/components/DevotionalLogo";
import { USER_ROLES, VERIFICATION_STATUSES, canAccessMatchmaking, getMatchmakingAccessState } from "@/lib/verification";
import TempleAccessNotice from "@/components/TempleAccessNotice";
import { PUBLIC_VISIBILITY_WHERE, isPrivateProfile } from "@/lib/profile-visibility";
import { getSuggestedProfileIdSet } from "@/lib/suggestion-actions";

export const dynamic = 'force-dynamic';

export default async function DashboardOverview() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    return null;
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
  });

  if (!currentUser) {
    return <div>Error loading profile.</div>;
  }

  const profileCompleteness = calculateProfileCompleteness(currentUser);
  const accessState = getMatchmakingAccessState(currentUser);
  const canBrowseMatches = canAccessMatchmaking(currentUser);
  const isTempleAdmin = currentUser.role === USER_ROLES.TEMPLE_ADMIN;
  const gitaQuote = "For one who has conquered the mind, the mind is the best of friends; but for one who has failed to do so, his mind will remain the greatest enemy.";

  if (!canBrowseMatches && !isTempleAdmin) {
    return (
      <div>
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-1">
            <LotusIcon size={26} className="text-[#9B2335]" />
            <span className="uppercase tracking-[2px] text-sm text-[#9B2335]">Hare Krishna</span>
          </div>
          <h1 className="text-4xl font-semibold tracking-tight">Welcome back, {currentUser.name.split(" ")[0]}.</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <div className="lg:col-span-2 sacred-card p-8 rounded-2xl">
            <div className="text-sm uppercase tracking-widest text-[#9B2335] mb-3">TODAY&apos;S REFLECTION</div>
            <p className="italic text-2xl leading-tight tracking-tight max-w-3xl">
              “{gitaQuote}”
            </p>
            <div className="mt-3 text-sm text-[#6B5B4F]">— Bhagavad-gītā 6.6</div>
          </div>

          <div className="sacred-card p-8 rounded-2xl flex flex-col">
            <div className="text-sm text-[#6B5B4F] mb-2">Profile Strength</div>
            <div className="text-6xl font-semibold tabular-nums tracking-tighter mb-1">{profileCompleteness}<span className="text-3xl text-[#6B5B4F]">%</span></div>
            <div className="text-sm">Complete your profile while temple review is pending.</div>
            <Link href="/dashboard/profile" className="mt-auto text-sm text-[#9B2335] hover:underline">Update Profile →</Link>
          </div>
        </div>

        <TempleAccessNotice
          badge={accessState === "awaiting_temple_review" ? "Temple Review Pending" : "Profile Locked"}
          title="You can complete your profile now."
          description="Your email is confirmed, so you can log in and finish your profile. Discovery, interests, requests, and messages stay hidden until the temple administration verifies your profile details."
          primaryHref="/dashboard/profile"
          primaryLabel="Complete My Profile"
          secondaryHref="/login"
          secondaryLabel="Back to Login"
        />
      </div>
    );
  }

  // Exclude existing connections for top matches preview
  const existingConnectionIds = await prisma.connection.findMany({
    where: { OR: [{ senderId: currentUser.id }, { receiverId: currentUser.id }] },
    select: { senderId: true, receiverId: true },
  });
  const excludeIds = new Set([currentUser.id]);
  existingConnectionIds.forEach(c => { excludeIds.add(c.senderId); excludeIds.add(c.receiverId); });

  // Same visibility rules as Discover: private profiles only appear when the temple suggested
  // them to this viewer, and a private viewer only sees temple-suggested profiles.
  const suggestedProfileIds = isTempleAdmin ? new Set() : await getSuggestedProfileIdSet(currentUser.id);
  const visibilityWhere = isTempleAdmin
    ? {}
    : isPrivateProfile(currentUser)
      ? { id: { in: [...suggestedProfileIds] } }
      : { OR: [PUBLIC_VISIBILITY_WHERE, { id: { in: [...suggestedProfileIds] } }] };

  const allUsers = await prisma.user.findMany({
    where: {
      AND: [{ id: { notIn: Array.from(excludeIds) } }],
      gender: { not: currentUser.gender },
      role: { not: USER_ROLES.TEMPLE_ADMIN },
      verificationStatus: VERIFICATION_STATUSES.TEMPLE_VERIFIED,
      ...visibilityWhere,
    },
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
    },
    take: 50,
  });

  // Calculate real connection stats
  const sentPending = await prisma.connection.count({
    where: { senderId: currentUser.id, status: 'PENDING' },
  });
  const receivedPending = await prisma.connection.count({
    where: { receiverId: currentUser.id, status: 'PENDING' },
  });
  const mutual = await prisma.connection.count({
    where: {
      OR: [
        { senderId: currentUser.id, status: 'ACCEPTED' },
        { receiverId: currentUser.id, status: 'ACCEPTED' },
      ],
    },
  });

  const topMatches = allUsers
    .map((u) => ({
      ...u,
      compatibility: calculateCompatibility(currentUser, u),
    }))
    .sort((a, b) => b.compatibility - a.compatibility)
    .slice(0, 3);

  const reviewQueueCount = currentUser.role === USER_ROLES.TEMPLE_ADMIN
    ? await prisma.user.count({
        where: {
          role: { not: USER_ROLES.TEMPLE_ADMIN },
          emailVerified: true,
          verificationStatus: VERIFICATION_STATUSES.VERIFIED,
        },
      })
    : 0;

  const profileStrengthCopy = canBrowseMatches
    ? 'Complete your profile to improve visibility.'
    : 'Complete your profile while temple review is pending.';

  return (
    <div>
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <LotusIcon size={26} className="text-[#9B2335]" />
          <span className="uppercase tracking-[2px] text-sm text-[#9B2335]">Hare Krishna</span>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight">Welcome back, {currentUser.name.split(" ")[0]}.</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="lg:col-span-2 sacred-card p-8 rounded-2xl">
          <div className="text-sm uppercase tracking-widest text-[#9B2335] mb-3">TODAY&apos;S REFLECTION</div>
          <p className="italic text-2xl leading-tight tracking-tight max-w-3xl">
            “{gitaQuote}”
          </p>
          <div className="mt-3 text-sm text-[#6B5B4F]">— Bhagavad-gītā 6.6</div>
        </div>

        <div className="sacred-card p-8 rounded-2xl flex flex-col">
          <div className="text-sm text-[#6B5B4F] mb-2">Profile Strength</div>
          <div className="text-6xl font-semibold tabular-nums tracking-tighter mb-1">{profileCompleteness}<span className="text-3xl text-[#6B5B4F]">%</span></div>
          <div className="text-sm">{profileStrengthCopy}</div>
          <Link href="/dashboard/profile" className="mt-auto text-sm text-[#9B2335] hover:underline">Update Profile →</Link>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${currentUser.role === USER_ROLES.TEMPLE_ADMIN ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-6 mb-10`}>
        <StatCard label="New Matches This Week" value={topMatches.length} />
        <StatCard label="Pending Interests" value={sentPending + receivedPending} />
        <StatCard label="Mutual Connections" value={mutual} />
        {currentUser.role === USER_ROLES.TEMPLE_ADMIN ? (
          <Link href="/dashboard/admin" className="sacred-card p-6 rounded-2xl block hover:border-[#C9A961] transition-colors">
            <div className="text-sm text-[#6B5B4F]">Temple Review Queue</div>
            <div className="text-5xl font-semibold tracking-[-1.5px] mt-2 tabular-nums">{reviewQueueCount}</div>
            <div className="text-xs text-[#9B2335] mt-3">Review approved applications →</div>
          </Link>
        ) : null}
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-semibold tracking-tight">Top Spiritually Compatible Matches</h2>
          <Link href="/dashboard/discover" className="text-sm text-[#9B2335] hover:underline">View all →</Link>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {topMatches.length > 0 ? (
            topMatches.map((match) => (
              <Link 
                key={match.id} 
                href={`/dashboard/discover/${encodeURIComponent(match.id)}`}
                className="sacred-card p-6 rounded-2xl block hover:border-[#C9A961] transition-colors"
              >
                <div className="flex items-center gap-4 mb-4">
                  {match.profilePhoto ? (
                    <img src={match.profilePhoto} alt="" className="w-14 h-14 rounded-full object-cover border border-[#E8DFD0]" />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-[#E8DFD0] flex items-center justify-center text-xl">🙏</div>
                  )}
                  <div>
                    <div className="font-medium">{match.name}</div>
                    <div className="text-sm text-[#6B5B4F]">{match.city || match.location} • {match.temple || "Devotee"}</div>
                  </div>
                </div>
                <div className="flex justify-between items-end">
                  <div>
                    <div className="text-xs uppercase tracking-widest text-[#6B5B4F]">Compatibility</div>
                    <div className="match-score text-4xl font-semibold tabular-nums tracking-[-2px]">{match.compatibility}</div>
                  </div>
                  <div className="text-[#9B2335] text-sm">View Profile →</div>
                </div>
              </Link>
            ))
          ) : (
            <p className="text-[#6B5B4F]">No matches found yet. Complete your profile to begin receiving recommendations.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="sacred-card p-6 rounded-2xl">
      <div className="text-sm text-[#6B5B4F]">{label}</div>
      <div className="text-5xl font-semibold tracking-[-1.5px] mt-2 tabular-nums">{value}</div>
    </div>
  );
}

function calculateProfileCompleteness(user) {
  const questionnaire = user.preferences?.profileQuestionnaire || {};
  const partnerPreferences = user.preferences?.partnerPreferences || {};

  let score = 20;
  if (user.name) score += 8;
  if (user.gender) score += 5;
  if (user.dob) score += 5;
  if (user.bio) score += 5;
  if (user.profilePhoto) score += 5;
  if (user.temple) score += 5;
  if (user.chantingRounds !== null && user.chantingRounds !== undefined) score += 5;
  if (user.isInitiated) score += 5;

  if (questionnaire.basic?.surname) score += 3;
  if (questionnaire.basic?.motherTongue) score += 3;
  if (questionnaire.contactPerson?.name || questionnaire.contactPerson?.email || questionnaire.contactPerson?.phone) score += 5;
  if (questionnaire.location?.country || questionnaire.location?.state || questionnaire.location?.city || questionnaire.location?.pincode) score += 5;
  if (Array.isArray(questionnaire.education) && questionnaire.education.length > 0) score += 6;
  if (Array.isArray(questionnaire.career) && questionnaire.career.length > 0) score += 6;
  if (questionnaire.physical?.height || questionnaire.physical?.weight || questionnaire.physical?.complexion || questionnaire.physical?.disability) score += 5;
  if (questionnaire.family?.fatherName || questionnaire.family?.motherName) score += 5;
  if (questionnaire.socialAstro?.gotra || questionnaire.socialAstro?.birthDate) score += 5;
  if (questionnaire.spiritual?.temple || questionnaire.spiritual?.counsellorName || questionnaire.spiritual?.spiritualMasterName) score += 6;
  if (partnerPreferences.ageRange || partnerPreferences.height || partnerPreferences.weight || partnerPreferences.educationLevel || partnerPreferences.professionArea) score += 6;

  return Math.min(100, score);
}
