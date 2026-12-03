import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { approveTempleProfile, unverifyTempleProfile, permanentlyDeleteTempleProfile, searchUsersByContact, setMessagingEnabled } from "@/lib/actions";
import { suggestProfileToUser } from "@/lib/suggestion-actions";
import SuggestProfileButton from "@/components/SuggestProfileButton";
import { getAge } from "@/lib/matching";
import { USER_ROLES, VERIFICATION_STATUSES } from "@/lib/verification";
import { logAdminProfileView } from "@/lib/admin-audit";
import PermanentDeleteProfileForm from "@/components/PermanentDeleteProfileForm";
import MarkUnverifiedProfileForm from "@/components/MarkUnverifiedProfileForm";
import MessagingAccessControl from "@/components/MessagingAccessControl";
import DownloadProfilePdfButton from "@/components/DownloadProfilePdfButton";
import ProfileReminderButton from "@/components/ProfileReminderButton";
import BulkProfileReminder from "@/components/BulkProfileReminder";
import { getProfileCompleteness, isProfileReminderOnCooldown } from "@/lib/profile-completeness";
import FullQuestionnaireDetails, { InfoPill } from "@/components/FullQuestionnaireDetails";
import { getQuestionnaireSections } from "@/lib/profile-questionnaire";
import LastSeenBadge from "@/components/LastSeenBadge";
import { CompareSelectionProvider } from "@/components/CompareSelection";
import CompareCheckbox from "@/components/CompareCheckbox";
import CompareSelectedBar from "@/components/CompareSelectedBar";
import { BadgeCheck, Clock3, ShieldCheck, Sparkles, ArrowLeft, Eye, Search } from "lucide-react";

const STATUS_META = {
  [VERIFICATION_STATUSES.PENDING]: { label: "Email Pending", icon: Clock3, className: "bg-[#FDF1D6] text-[#9B5B17]" },
  [VERIFICATION_STATUSES.VERIFIED]: { label: "Ready to Review", icon: Sparkles, className: "bg-[#EEF6FF] text-[#2C5AA0]" },
  [VERIFICATION_STATUSES.TEMPLE_VERIFIED]: { label: "Public / Already Published", icon: BadgeCheck, className: "bg-emerald-50 text-emerald-900 border border-emerald-200" },
};

export const dynamic = 'force-dynamic';

export default async function TempleReviewPage({ searchParams }) {
  const params = await searchParams;
  const approved = params?.approved === '1';
  const alreadyApproved = params?.alreadyApproved === '1';
  const approveError = getApprovalErrorMessage(params?.approveError);
  const deleted = params?.deleted === '1';
  const deleteError = getDeleteErrorMessage(params?.deleteError);
  const unverified = params?.unverified === '1';
  const unverifyError = getUnverifyErrorMessage(params?.unverifyError);
  const searchQuery = typeof params?.q === 'string' ? params.q : '';
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    redirect('/login');
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true },
  });

  if (!currentUser || currentUser.role !== USER_ROLES.TEMPLE_ADMIN) {
    redirect('/dashboard');
  }

  const searchResult = searchQuery ? await searchUsersByContact(searchQuery) : null;
  const searchResults = searchResult?.success ? searchResult.data : [];
  const searchError = searchResult && !searchResult.success ? searchResult.error : '';

  const allProfiles = await prisma.user.findMany({
    where: {
      role: { not: USER_ROLES.TEMPLE_ADMIN },
      verificationStatus: {
        in: [
          VERIFICATION_STATUSES.PENDING,
          VERIFICATION_STATUSES.VERIFIED,
          VERIFICATION_STATUSES.TEMPLE_VERIFIED,
        ],
      },
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      name: true,
      email: true,
      mobile: true,
      gender: true,
      dob: true,
      city: true,
      location: true,
      country: true,
      temple: true,
      height: true,
      isInitiated: true,
      chantingRounds: true,
      bio: true,
      profilePhoto: true,
      preferences: true,
      verificationStatus: true,
      createdAt: true,
      updatedAt: true,
      lastSeen: true,
      messagingDisabled: true,
      messagingDisabledReason: true,
      messagingDisabledAt: true,
      education: true,
      profession: true,
      profileReminderSentAt: true,
    },
  });

  // Audit log: admin viewed the review queue
  allProfiles.forEach(profile => {
    logAdminProfileView(currentUser, profile.id);
  });

  const publicProfiles = allProfiles.filter(p => p.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED);
  const pendingProfiles = allProfiles.filter(p => p.verificationStatus === VERIFICATION_STATUSES.PENDING);
  const readyProfiles = allProfiles.filter(p => p.verificationStatus === VERIFICATION_STATUSES.VERIFIED);

  const [pendingRevisionUsers, pendingPhotoUsers] = await Promise.all([
    prisma.profileRevision.findMany({ where: { status: 'PENDING' }, select: { userId: true } }),
    prisma.profilePhoto.findMany({ where: { approved: false }, distinct: ['userId'], select: { userId: true } }),
  ]);
  const pendingChangesCount = new Set([
    ...pendingRevisionUsers.map((r) => r.userId),
    ...pendingPhotoUsers.map((p) => p.userId),
  ]).size;

  const totalReviewable = readyProfiles.length;
  const unapprovedProfiles = [...pendingProfiles, ...readyProfiles];
  const remindableNow = unapprovedProfiles.filter((p) => !isProfileReminderOnCooldown(p.profileReminderSentAt)).length;
  const pendingEmailCount = pendingProfiles.length;
  const approvedCount = publicProfiles.length;

  return (
    <CompareSelectionProvider>
    <div>
      {approveError ? (
        <div className="mb-6 rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] px-4 py-3 text-sm text-[#8D1E31]" role="alert">
          {approveError}
        </div>
      ) : null}

      {approved ? (
        <div className={`mb-6 rounded-2xl px-4 py-3 text-sm ${alreadyApproved ? 'border border-[#C9A961]/40 bg-[#FFF7E6] text-[#9B5B17]' : 'border border-emerald-200 bg-emerald-50 text-emerald-900'}`} role="status">
          {alreadyApproved ? 'This profile was already approved.' : 'Profile approved successfully.'}
        </div>
      ) : null}

      {deleteError ? (
        <div className="mb-6 rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] px-4 py-3 text-sm text-[#8D1E31]" role="alert">
          {deleteError}
        </div>
      ) : null}

      {deleted ? (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
          Account permanently deleted.
        </div>
      ) : null}

      {unverifyError ? (
        <div className="mb-6 rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] px-4 py-3 text-sm text-[#8D1E31]" role="alert">
          {unverifyError}
        </div>
      ) : null}

      {unverified ? (
        <div className="mb-6 rounded-2xl border border-[#C9A961]/40 bg-[#FFF7E6] px-4 py-3 text-sm text-[#9B5B17]" role="status">
          Profile marked as unverified and moved back to the review queue.
        </div>
      ) : null}

      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <ShieldCheck size={24} className="text-[#9B2335]" />
          <span className="uppercase tracking-[2px] text-sm text-[#9B2335]">Temple Administration</span>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight">Review Profiles Before They Go Public</h1>
        <p className="mt-3 max-w-3xl text-[#6B5B4F] leading-relaxed">
          Every applicant appears here, whether their email is still pending, ready for your approval, or already public. Approving a profile makes it visible in Discover Matches for sincere devotees, and permanent delete is available if an account needs to be removed entirely.
        </p>
      </div>

      <form method="GET" className="sacred-card p-6 rounded-2xl mb-10 flex flex-col sm:flex-row gap-4 sm:items-end">
        <div className="flex-1">
          <label className="text-sm text-[#6B5B4F] block mb-1">Search by mobile or email</label>
          <input
            type="text"
            name="q"
            defaultValue={searchQuery}
            placeholder="9876543210 or devotee@example.com"
            className="sacred-input w-full rounded-xl px-3 py-2 text-sm"
          />
        </div>
        <div className="flex gap-3">
          <button type="submit" data-testid="admin-search-submit" className="sacred-button sacred-button-primary inline-flex items-center justify-center gap-2 px-6 py-2 rounded-full text-sm">
            <Search size={16} /> Search
          </button>
          {searchQuery ? (
            <Link href="/dashboard/admin" className="px-6 py-2 text-sm border border-[#E8DFD0] rounded-full hover:bg-[#FDF8F0] inline-flex items-center justify-center">
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      {searchQuery ? (
        <div className="mb-10">
          <div className="flex items-center gap-2 mb-4">
            <Search size={18} className="text-[#9B2335]" />
            <h3 className="text-xl font-semibold tracking-tight">Search Results</h3>
            <span className="text-sm text-[#6B5B4F]">({searchResults.length})</span>
          </div>

          {searchError ? (
            <div className="sacred-card p-8 rounded-2xl text-center">
              <p className="text-[#8D1E31]">{searchError}</p>
            </div>
          ) : searchResults.length > 0 ? (
            <div className="space-y-4">
              {searchResults.map((profile) => (
                <SearchResultCard key={profile.id} profile={profile} />
              ))}
            </div>
          ) : (
            <div className="sacred-card p-8 rounded-2xl text-center">
              <p className="text-[#6B5B4F]">No matches found for &ldquo;{searchQuery}&rdquo;.</p>
            </div>
          )}
        </div>
      ) : null}

      {pendingChangesCount > 0 ? (
        <Link
          href="/dashboard/admin/changes"
          className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-[#C9A961]/40 bg-[#FFF7E6] px-5 py-4 text-sm text-[#7A4A12] hover:bg-[#FFF1D6]"
        >
          <span>
            <span className="font-medium">{pendingChangesCount} verified profile{pendingChangesCount === 1 ? ' has' : 's have'} changes awaiting review.</span>{' '}
            Public profiles keep showing the approved version until you review them.
          </span>
          <span className="shrink-0 font-medium text-[#9B2335]">Review changes →</span>
        </Link>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-10">
        <StatCard icon={Sparkles} label="Ready for Review" value={totalReviewable} />
        <StatCard icon={BadgeCheck} label="Already Public" value={approvedCount} />
        <StatCard icon={Clock3} label="Email Pending" value={pendingEmailCount} />
      </div>

      <BulkProfileReminder totalUnapproved={unapprovedProfiles.length} readyNow={remindableNow} />

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-semibold tracking-tight">Profiles</h2>
        <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline inline-flex items-center gap-1">
          <ArrowLeft size={14} /> Back to dashboard
        </Link>
      </div>

      <ProfileGroup
        title="Public / Already Published"
        icon={BadgeCheck}
        profiles={publicProfiles}
        emptyMessage="No public profiles yet."
      />

      <ProfileGroup
        title="Email Pending"
        icon={Clock3}
        profiles={pendingProfiles}
        emptyMessage="No profiles with a pending email verification right now."
      />

      <ProfileGroup
        title="Ready to Review"
        icon={Sparkles}
        profiles={readyProfiles}
        emptyMessage="No profiles are waiting for temple review right now."
      />

      <CompareSelectedBar />
    </div>
    </CompareSelectionProvider>
  );
}

function SearchResultCard({ profile }) {
  const locationLine = profile.city || profile.location || 'Unknown location';
  const statusMeta = STATUS_META[profile.verificationStatus] || STATUS_META[VERIFICATION_STATUSES.PENDING];
  const StatusIcon = statusMeta.icon;

  return (
    <div className="sacred-card p-5 rounded-2xl flex items-center gap-4">
      <Link
        href={`/dashboard/discover/${profile.id}`}
        className="flex flex-1 min-w-0 items-center gap-4 hover:opacity-90 transition-opacity"
      >
        {profile.profilePhoto ? (
          <img src={profile.profilePhoto} alt={profile.name} className="w-16 h-16 rounded-xl object-cover border border-[#E8DFD0]" />
        ) : (
          <div className="w-16 h-16 rounded-xl border border-dashed border-[#E8DFD0] bg-[#FBF4E8] flex items-center justify-center text-2xl shrink-0">
            🙏
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h4 className="text-base font-semibold tracking-tight truncate">{profile.name}</h4>
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[1.2px] ${statusMeta.className}`}>
              <StatusIcon size={11} /> {statusMeta.label}
            </span>
          </div>
          <p className="text-sm text-[#6B5B4F] truncate">{profile.email} • {profile.mobile || 'No mobile on file'}</p>
          <p className="text-xs text-[#6B5B4F]/70 mt-0.5">
            {locationLine} • Joined {profile.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </p>
        </div>
      </Link>

      <div className="flex flex-col items-end gap-2 shrink-0">
        <CompareCheckbox profileId={profile.id} />
        <Link href={`/dashboard/discover/${profile.id}`} aria-label={`View ${profile.name}'s profile`}>
          <Eye size={18} className="text-[#9B2335]" />
        </Link>
      </div>
    </div>
  );
}

function ProfileGroup({ title, icon: Icon, profiles, emptyMessage }) {
  return (
    <div className="mb-10">
      <div className="flex items-center gap-2 mb-4">
        <Icon size={18} className="text-[#9B2335]" />
        <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
        <span className="text-sm text-[#6B5B4F]">({profiles.length})</span>
      </div>

      {profiles.length > 0 ? (
        <div className="space-y-6">
          {profiles.map((profile) => (
            <ProfileCard key={profile.id} profile={profile} />
          ))}
        </div>
      ) : (
        <div className="sacred-card p-8 rounded-2xl text-center">
          <p className="text-[#6B5B4F]">{emptyMessage}</p>
        </div>
      )}
    </div>
  );
}

function ProfileCard({ profile }) {
  const { contact, location } = getQuestionnaireSections(profile);
  const locationLine = [profile.city || profile.location || location.city, location.state || '', profile.country || location.country]
    .filter(Boolean)
    .join(' • ') || 'Unknown location';
  const statusMeta = STATUS_META[profile.verificationStatus] || STATUS_META[VERIFICATION_STATUSES.PENDING];
  const StatusIcon = statusMeta.icon;
  const isApproved = profile.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED;
  const completeness = isApproved ? null : getProfileCompleteness(profile);
  const reminderOnCooldown = isProfileReminderOnCooldown(profile.profileReminderSentAt);

  return (
    <div className="sacred-card p-6 rounded-2xl">
      <div className="grid gap-6 md:grid-cols-[160px,1fr] items-start">
        <div>
          {profile.profilePhoto ? (
            <img src={profile.profilePhoto} alt={profile.name} className="w-40 h-40 rounded-2xl object-cover border border-[#E8DFD0]" />
          ) : (
            <div className="w-40 h-40 rounded-2xl border border-dashed border-[#E8DFD0] bg-[#FBF4E8] flex items-center justify-center text-4xl">
              🙏
            </div>
          )}
        </div>

        <div>
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[1.8px] ${statusMeta.className}`}>
                  <StatusIcon size={13} /> {statusMeta.label}
                </span>
              </div>
              <h3 className="text-2xl font-semibold tracking-tight">{profile.name}</h3>
              <p className="text-sm text-[#6B5B4F] mt-1">
                {getAge(profile.dob)} years old • {locationLine} • {profile.gender}
              </p>
              <LastSeenBadge date={profile.lastSeen} className="text-xs text-[#6B5B4F]/70 mt-1 block" />
              {completeness ? (
                <p className="mt-2 text-xs text-[#6B5B4F]">
                  <span className={`font-semibold ${completeness.percent < 60 ? 'text-[#9B5B17]' : 'text-[#16794C]'}`}>
                    Profile {completeness.percent}% complete
                  </span>
                  {completeness.missing.length > 0 ? ` • Missing: ${completeness.missing.join(', ')}` : ''}
                </p>
              ) : null}
            </div>

            <div className="shrink-0 flex flex-col items-stretch gap-2">
              <div className="flex justify-center">
                <CompareCheckbox profileId={profile.id} />
              </div>

              {profile.verificationStatus === VERIFICATION_STATUSES.VERIFIED ? (
                <form action={approveTempleProfile}>
                  <input type="hidden" name="profileId" value={profile.id} />
                  <button type="submit" className="w-full sacred-button sacred-button-primary inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-medium">
                    <BadgeCheck size={16} /> Approve Profile
                  </button>
                </form>
              ) : null}

              {profile.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED ? (
                <MarkUnverifiedProfileForm
                  profileId={profile.id}
                  profileName={profile.name}
                  unverifyProfileAction={unverifyTempleProfile}
                />
              ) : null}

              <Link
                href={`/dashboard/discover/${profile.id}`}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#E8DFD0] px-5 py-3 text-sm font-medium hover:bg-[#FDF8F0]"
              >
                <Eye size={16} /> View Profile
              </Link>

              <DownloadProfilePdfButton profileId={profile.id} profileName={profile.name} />

              {!isApproved ? (
                <ProfileReminderButton
                  profileId={profile.id}
                  profileName={profile.name}
                  lastSentAt={profile.profileReminderSentAt ? profile.profileReminderSentAt.toISOString() : null}
                  onCooldown={reminderOnCooldown}
                />
              ) : null}

              <SuggestProfileButton
                profileId={profile.id}
                profileName={profile.name}
                searchUsersByContactAction={searchUsersByContact}
                suggestProfileToUserAction={suggestProfileToUser}
              />

              <MessagingAccessControl
                profileId={profile.id}
                profileName={profile.name}
                messagingDisabled={profile.messagingDisabled}
                messagingDisabledReason={profile.messagingDisabledReason}
                messagingDisabledAt={profile.messagingDisabledAt}
                setMessagingEnabledAction={setMessagingEnabled}
              />

              <PermanentDeleteProfileForm
                profileId={profile.id}
                profileName={profile.name}
                deleteProfileAction={permanentlyDeleteTempleProfile}
              />
            </div>
          </div>

          <div className="mt-6 grid md:grid-cols-3 gap-4 text-sm">
            <InfoPill label="Temple" value={profile.temple || 'Not provided'} />
            <InfoPill label="Chanting" value={profile.chantingRounds ? `${profile.chantingRounds} rounds` : 'Not provided'} />
            <InfoPill label="Initiated" value={profile.isInitiated ? 'Yes' : 'No'} />
          </div>

          <div className="mt-6 grid md:grid-cols-3 gap-4 text-sm">
            <InfoPill label="Contact Visibility" value={contact.visibility || 'Not provided'} />
            <InfoPill label="Contact Person" value={contact.name || 'Not provided'} />
            <InfoPill label="Contact Email" value={contact.email || 'Not provided'} />
          </div>

          {profile.bio ? (
            <div className="mt-6 rounded-2xl border border-[#E8DFD0] bg-[#FCF8F0] p-5">
              <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Bio</div>
              <p className="text-sm leading-relaxed text-[#3F2A1E]">{profile.bio}</p>
            </div>
          ) : null}

          <FullQuestionnaireDetails profile={profile} isAdminView />

          <div className="mt-5 flex flex-col gap-1 text-xs text-[#6B5B4F]">
            <span>Applicant email: {profile.email}</span>
            <span>Applicant mobile: {profile.mobile || 'Not provided'}</span>
            <span>Submitted: {profile.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="sacred-card p-6 rounded-2xl">
      <div className="flex items-center gap-2 text-sm text-[#6B5B4F]">
        <Icon size={16} className="text-[#9B2335]" />
        <span>{label}</span>
      </div>
      <div className="text-5xl font-semibold tracking-[-1.5px] mt-3 tabular-nums">{value}</div>
    </div>
  );
}

function getApprovalErrorMessage(code) {
  const messages = {
    approval_failed: 'Could not approve this profile right now. Please try again.',
    invalid_profile: 'This profile is no longer available for approval. Refresh the queue and try again.',
    not_authorized: 'You do not have permission to approve profiles.',
    not_waiting: 'This profile is no longer waiting for temple review.',
    email_not_verified: 'This profile cannot be approved until the email address is verified.',
    rate_limited: 'Too many approval attempts. Please wait a moment and try again.',
  };

  return messages[code] || '';
}

function getUnverifyErrorMessage(code) {
  const messages = {
    unverify_failed: 'Could not update this profile right now. Please try again.',
    invalid_profile: 'This profile is no longer available to update. Refresh the queue and try again.',
    not_authorized: 'You do not have permission to change verification status.',
    not_verified: 'This profile is not currently temple verified.',
    rate_limited: 'Too many attempts. Please wait a moment and try again.',
  };

  return messages[code] || '';
}

function getDeleteErrorMessage(code) {
  const messages = {
    delete_failed: 'Could not delete this account right now. Please try again.',
    invalid_profile: 'This account is no longer available to delete. Refresh the queue and try again.',
    not_authorized: 'You do not have permission to delete accounts.',
    rate_limited: 'Too many deletion attempts. Please wait a moment and try again.',
  };

  return messages[code] || '';
}
