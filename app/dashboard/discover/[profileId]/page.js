import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAge, getCompatibilityBreakdown } from "@/lib/matching";
import { expressInterest } from "@/lib/actions";
import {
  USER_ROLES,
  VERIFICATION_STATUSES,
  canAccessMatchmaking,
  getMatchmakingAccessState,
} from "@/lib/verification";
import TempleAccessNotice from "@/components/TempleAccessNotice";
import DiscoverProfileActions from "@/components/DiscoverProfileActions";
import FullQuestionnaireDetails from "@/components/FullQuestionnaireDetails";
import { getQuestionnaireSections } from "@/lib/profile-questionnaire";
import { isBlockedBetween, reportUser, blockUser } from "@/lib/report-actions";
import { isProfileSaved, saveProfile, unsaveProfile } from "@/lib/saved-profile-actions";
import { getSuggestedProfileIdSet } from "@/lib/suggestion-actions";
import { isProfileHidden, hideProfile, unhideProfile } from "@/lib/hidden-profile-actions";
import TempleRecommendationBadge from "@/components/TempleRecommendationBadge";

export const dynamic = "force-dynamic";

const VERIFICATION_LABELS = {
  [VERIFICATION_STATUSES.PENDING]: "Pending",
  [VERIFICATION_STATUSES.VERIFIED]: "Verified",
  [VERIFICATION_STATUSES.TRUSTED]: "Trusted Devotee",
  [VERIFICATION_STATUSES.TEMPLE_VERIFIED]: "Temple Verified",
};

function formatEnumValue(value, fallback = "Not shared") {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value)
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatPlainValue(value, fallback = "Not shared") {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}

function formatBoolean(value, positive = "Yes", negative = "No") {
  return value ? positive : negative;
}

function DetailRow({ label, value }) {
  return (
    <div className="rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] px-4 py-3">
      <div className="text-[11px] uppercase tracking-[2px] text-[#9B2335]">{label}</div>
      <div className="mt-1 text-sm font-medium text-[#3E2C22]">{value}</div>
    </div>
  );
}

function InfoSection({ title, children }) {
  return (
    <section className="rounded-2xl border border-[#E8DFD0] bg-white p-5">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ParagraphBlock({ title, value }) {
  return (
    <section className="rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] p-5">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <p className="mt-3 text-sm leading-7 text-[#6B5B4F] whitespace-pre-line">
        {formatPlainValue(value, "Not shared yet.")}
      </p>
    </section>
  );
}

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
    redirect("/dashboard/profile");
  }

  const profile = await prisma.user.findUnique({
    where: { id: profileId },
    select: {
      id: true,
      name: true,
      gender: true,
      dob: true,
      height: true,
      maritalStatus: true,
      country: true,
      city: true,
      location: true,
      temple: true,
      spiritualName: true,
      isInitiated: true,
      chantingRounds: true,
      bio: true,
      isVegetarian: true,
      isVegan: true,
      profilePhoto: true,
      verificationStatus: true,
      role: true,
      preferences: true,
      profilePhotos: {
        orderBy: { order: 'asc' },
        select: {
          id: true,
          url: true,
          isPrimary: true,
          order: true,
        },
      },
    },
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

  const age = getAge(profile.dob);
  const compatibility = getCompatibilityBreakdown(currentUser, profile);
  const location = profile.city || profile.location || profile.country || "Location not shared";
  const verificationLabel = VERIFICATION_LABELS[profile.verificationStatus] || "Pending";
  const badges = [];

  // The profile-edit form writes education/career/spiritual answers into
  // profile.preferences (JSON), not the legacy flat columns of the same name,
  // so this page must read from the same source Temple Review's "Full
  // Questionnaire" reads from or it shows permanently empty/stale fields.
  const { spiritual, education, career } = getQuestionnaireSections(profile);
  const latestEducation = education.length > 0 ? education[education.length - 1] : null;
  const educationSummary = latestEducation
    ? [latestEducation.degree, latestEducation.institute].filter(Boolean).join(" — ") || "Not shared"
    : "Not shared";
  const latestCareer = career.length > 0 ? career[career.length - 1] : null;
  const professionSummary = latestCareer
    ? [latestCareer.designation, latestCareer.workingCity].filter(Boolean).join(" — ") || "Not shared"
    : "Not shared";

  if (profile.isInitiated) badges.push("Initiated");
  if (profile.chantingRounds) badges.push(`${profile.chantingRounds} rounds`);
  if (profile.temple) badges.push(profile.temple);

  const allPhotos = profile.profilePhotos || [];
  const sortedPhotos = [...allPhotos].sort((a, b) => a.order - b.order);
  const galleryImages = sortedPhotos.length > 1 ? sortedPhotos : [];

  return (
    <div>
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 mb-6">
        <div>
          <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Discover Matches</div>
          {isSuggested && <TempleRecommendationBadge className="inline-flex items-center gap-1 rounded-full border border-[#C9A961]/40 bg-[#FFF7E6] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[1.2px] text-[#9B2335] mb-2" />}
          <h1 className="text-3xl font-semibold tracking-tight">{profile.name}</h1>
          <p className="text-sm text-[#6B5B4F] mt-1">
            Profile details and compatibility notes.
          </p>
        </div>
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
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_360px]">
        <div className="space-y-6">
          <section className="sacred-card p-8 rounded-2xl">
            <div className="flex flex-col lg:flex-row lg:items-start gap-6">
              {profile.profilePhoto ? (
                <img
                  src={profile.profilePhoto}
                  alt={profile.name}
                  className="w-36 h-36 rounded-3xl object-cover border border-[#E8DFD0] flex-shrink-0"
                />
              ) : (
                <div className="w-36 h-36 rounded-3xl bg-[#E8DFD0] flex items-center justify-center text-5xl flex-shrink-0">
                  🙏
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap gap-2 mb-4">
                  <span className="inline-flex items-center rounded-full border border-[#E8DFD0] bg-[#FFF9F2] px-3 py-1 text-xs font-medium text-[#6B5B4F]">
                    {age} years old
                  </span>
                  <span className="inline-flex items-center rounded-full border border-[#E8DFD0] bg-[#FFF9F2] px-3 py-1 text-xs font-medium text-[#6B5B4F]">
                    {location}
                  </span>
                  <span className="inline-flex items-center rounded-full border border-[#E8DFD0] bg-[#FFF9F2] px-3 py-1 text-xs font-medium text-[#6B5B4F]">
                    {verificationLabel}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <DetailRow label="Height" value={formatPlainValue(profile.height)} />
                  <DetailRow label="Education" value={educationSummary} />
                  <DetailRow label="Profession" value={professionSummary} />
                  <DetailRow label="Marital Status" value={formatEnumValue(profile.maritalStatus)} />
                </div>

                {badges.length > 0 ? (
                  <div className="flex flex-wrap gap-2 mt-5">
                    {badges.map((badge) => (
                      <span
                        key={badge}
                        className="inline-flex items-center rounded-full border border-[#E8DFD0] bg-white px-3 py-1 text-xs text-[#6B5B4F]"
                      >
                        {badge}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          {/* Photo Gallery Thumbnails */}
          {galleryImages.length > 1 && (
            <section className="sacred-card p-6 rounded-2xl">
              <h2 className="text-lg font-semibold tracking-tight mb-4">Photos ({galleryImages.length})</h2>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {galleryImages.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className={`relative rounded-xl overflow-hidden border-2 ${
                      photo.isPrimary ? 'border-[#9B2335] ring-1 ring-[#9B2335]/20' : 'border-[#E8DFD0]'
                    }`}
                  >
                    <img
                      src={photo.url}
                      alt={`${profile.name}'s photo ${idx + 1}`}
                      className="w-full aspect-[3/4] object-cover"
                    />
                    {photo.isPrimary && (
                      <div className="absolute bottom-1 left-1 bg-[#9B2335]/80 text-white text-[9px] font-medium px-1.5 py-0.5 rounded">
                        Primary
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <InfoSection title="Spiritual Details">
              <div className="grid gap-3">
                <DetailRow label="Temple Attendance" value={formatEnumValue(spiritual.templeAttendance)} />
                <DetailRow label="Temple" value={formatPlainValue(profile.temple)} />
                <DetailRow label="Spiritual Name" value={formatPlainValue(profile.spiritualName)} />
                <DetailRow label="Initiation" value={profile.isInitiated ? "Initiated" : "Not initiated"} />
                <DetailRow label="Spiritual Master" value={formatPlainValue(spiritual.spiritualMasterName)} />
                <DetailRow label="Chanting Since" value={formatPlainValue(spiritual.chantingSince)} />
                <DetailRow label="Chanting Rounds" value={profile.chantingRounds ? `${profile.chantingRounds} rounds` : "Not shared"} />
                <DetailRow label="Verification" value={verificationLabel} />
              </div>
            </InfoSection>

            <InfoSection title="Lifestyle & Values">
              <div className="grid gap-3">
                <DetailRow label="Country" value={formatPlainValue(profile.country)} />
                <DetailRow label="City" value={formatPlainValue(profile.city || profile.location)} />
                <DetailRow label="Vegetarian" value={formatBoolean(profile.isVegetarian)} />
                <DetailRow label="Vegan Preference" value={formatBoolean(profile.isVegan)} />
                <DetailRow label="Bio Presence" value={profile.bio ? "Shared" : "Not shared"} />
                <DetailRow label="Four Regulative Principles" value={formatEnumValue(spiritual.fourPrinciples)} />
                <DetailRow label="Initiation Status" value={formatEnumValue(spiritual.initiationStatus)} />
                <DetailRow label="Compatibility" value={`${compatibility.score}/100`} />
              </div>
            </InfoSection>
          </div>

          <ParagraphBlock title="About" value={profile.bio} />

          <FullQuestionnaireDetails profile={profile} isAdminView={isTempleAdmin} defaultOpen />
        </div>

        <aside className="space-y-6">
          <section className="sacred-card p-6 rounded-2xl">
            <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Compatibility With You</div>
            <div className="flex items-end gap-3">
              <div className="text-6xl font-semibold tabular-nums tracking-[-2px]">{compatibility.score}</div>
              <div className="pb-2 text-sm text-[#6B5B4F]">/ 100</div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {compatibility.reasons.map((reason) => (
                <span
                  key={reason}
                  className="inline-flex items-center rounded-full border border-[#E8DFD0] bg-[#FFF9F2] px-3 py-1 text-xs text-[#6B5B4F]"
                >
                  {reason}
                </span>
              ))}
            </div>
          </section>

          <section className="sacred-card p-6 rounded-2xl">
            <h2 className="text-lg font-semibold tracking-tight mb-4">Quick Facts</h2>
            <div className="space-y-3">
              <DetailRow label="Age" value={`${age} years`} />
              <DetailRow label="Location" value={location} />
              <DetailRow label="Verification" value={verificationLabel} />
              <DetailRow label="Initiation" value={profile.isInitiated ? "Initiated" : "Not initiated"} />
              <DetailRow label="Height" value={formatPlainValue(profile.height)} />
              <DetailRow label="Profession" value={professionSummary} />
              <DetailRow label="Education" value={educationSummary} />
              <DetailRow label="Marital Status" value={formatEnumValue(profile.maritalStatus)} />
            </div>
          </section>

          <section className="sacred-card p-6 rounded-2xl">
            <h2 className="text-lg font-semibold tracking-tight mb-3">Next Step</h2>
            <p className="text-sm text-[#6B5B4F] leading-7">
              If this profile feels promising, use Express Interest above to send a respectful signal.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
