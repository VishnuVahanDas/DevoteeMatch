import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { approveTempleProfile, unverifyTempleProfile, permanentlyDeleteTempleProfile } from "@/lib/actions";
import { getAge } from "@/lib/matching";
import { USER_ROLES, VERIFICATION_STATUSES } from "@/lib/verification";
import { logAdminProfileView } from "@/lib/admin-audit";
import PermanentDeleteProfileForm from "@/components/PermanentDeleteProfileForm";
import MarkUnverifiedProfileForm from "@/components/MarkUnverifiedProfileForm";
import { BadgeCheck, Clock3, ShieldCheck, Sparkles, ArrowLeft, Eye } from "lucide-react";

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
    },
  });

  // Audit log: admin viewed the review queue
  allProfiles.forEach(profile => {
    logAdminProfileView(currentUser, profile.id);
  });

  const publicProfiles = allProfiles.filter(p => p.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED);
  const pendingProfiles = allProfiles.filter(p => p.verificationStatus === VERIFICATION_STATUSES.PENDING);
  const readyProfiles = allProfiles.filter(p => p.verificationStatus === VERIFICATION_STATUSES.VERIFIED);

  const totalReviewable = readyProfiles.length;
  const pendingEmailCount = pendingProfiles.length;
  const approvedCount = publicProfiles.length;

  return (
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-10">
        <StatCard icon={Sparkles} label="Ready for Review" value={totalReviewable} />
        <StatCard icon={BadgeCheck} label="Already Public" value={approvedCount} />
        <StatCard icon={Clock3} label="Email Pending" value={pendingEmailCount} />
      </div>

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
  const questionnaire = profile.preferences?.profileQuestionnaire || {};
  const partnerPreferences = profile.preferences?.partnerPreferences || {};
  const contact = questionnaire.contactPerson || {};
  const location = questionnaire.location || {};
  const physical = questionnaire.physical || {};
  const family = questionnaire.family || {};
  const socialAstro = questionnaire.socialAstro || {};
  const spiritual = questionnaire.spiritual || {};
  const education = Array.isArray(questionnaire.education) ? questionnaire.education : [];
  const career = Array.isArray(questionnaire.career) ? questionnaire.career : [];
  const locationLine = [profile.city || profile.location || location.city, location.state || '', profile.country || location.country]
    .filter(Boolean)
    .join(' • ') || 'Unknown location';
  const statusMeta = STATUS_META[profile.verificationStatus] || STATUS_META[VERIFICATION_STATUSES.PENDING];
  const StatusIcon = statusMeta.icon;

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
            </div>

            <div className="shrink-0 flex flex-col items-stretch gap-2">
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

          <details className="mt-6 rounded-2xl border border-[#E8DFD0] bg-white p-5">
            <summary className="cursor-pointer list-none text-sm font-semibold tracking-tight text-[#3F2A1E]">
              Full Questionnaire
            </summary>

            <div className="mt-5 space-y-6">
              <SectionHeading title="Location" />
              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <InfoPill label="Country / Nationality" value={location.country || profile.country || 'Not provided'} />
                <InfoPill label="State" value={location.state || 'Not provided'} />
                <InfoPill label="City" value={location.city || profile.city || profile.location || 'Not provided'} />
                <InfoPill label="Pincode" value={location.pincode || 'Not provided'} />
              </div>

              <SectionHeading title="Contact" />
              <div className="grid md:grid-cols-3 gap-4 text-sm">
                <InfoPill label="Name" value={contact.name || 'Not provided'} />
                <InfoPill label="Phone" value={contact.phone || 'Not provided'} />
                <InfoPill label="Visibility" value={contact.visibility || 'Not provided'} />
              </div>

              <SectionHeading title="Education" />
              {education.length > 0 ? (
                <div className="space-y-2 text-sm">
                  {education.map((entry, index) => (
                    <div key={`${profile.id}-edu-${index}`} className="rounded-2xl border border-[#E8DFD0] bg-[#FCF8F0] px-4 py-3">
                      <div className="font-medium text-[#3F2A1E]">{entry.degree || 'Degree not provided'}</div>
                      <div className="text-[#6B5B4F]">{entry.institute || 'Institute not provided'}</div>
                      <div className="text-xs text-[#6B5B4F] mt-1">
                        {entry.startYear || 'Start'} - {entry.endYear || 'End'}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#6B5B4F]">No education entries yet.</p>
              )}

              <SectionHeading title="Career" />
              {career.length > 0 ? (
                <div className="space-y-2 text-sm">
                  {career.map((entry, index) => (
                    <div key={`${profile.id}-career-${index}`} className="rounded-2xl border border-[#E8DFD0] bg-[#FCF8F0] px-4 py-3">
                      <div className="font-medium text-[#3F2A1E]">{entry.designation || 'Designation not provided'}</div>
                      <div className="text-[#6B5B4F]">{entry.employmentType || 'Employment type not provided'} • {entry.workingCity || 'Working city not provided'}</div>
                      <div className="text-xs text-[#6B5B4F] mt-1">
                        {entry.startYear || 'Start'} - {entry.endYear || 'End'} • {entry.annualSalary ? `Annual salary ${entry.annualSalary}` : 'Annual salary not provided'}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#6B5B4F]">No career entries yet.</p>
              )}

              <SectionHeading title="Physical" />
              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <InfoPill label="Height" value={profile.height || physical.height || 'Not provided'} />
                <InfoPill label="Weight" value={physical.weight || 'Not provided'} />
                <InfoPill label="Complexion" value={physical.complexion || 'Not provided'} />
                <InfoPill label="Disability" value={physical.disability || 'Not provided'} />
              </div>

              <SectionHeading title="Family" />
              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <InfoPill label="Father" value={family.fatherName || 'Not provided'} />
                <InfoPill label="Father Occupation" value={family.fatherOccupation || 'Not provided'} />
                <InfoPill label="Mother" value={family.motherName || 'Not provided'} />
                <InfoPill label="Mother Occupation" value={family.motherOccupation || 'Not provided'} />
                <InfoPill label="Brothers" value={family.brothers ?? 'Not provided'} />
                <InfoPill label="Sisters" value={family.sisters ?? 'Not provided'} />
              </div>

              <SectionHeading title="Social & Astrological" />
              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <InfoPill label="Gotra" value={socialAstro.gotra || 'Not provided'} />
                <InfoPill label="Caste" value={socialAstro.caste || 'Not provided'} />
                <InfoPill label="Birth Time" value={socialAstro.birthTime || 'Not provided'} />
                <InfoPill label="Birth Date" value={socialAstro.birthDate || 'Not provided'} />
                <InfoPill label="Birth Place" value={[socialAstro.birthCity, socialAstro.birthState, socialAstro.birthCountry].filter(Boolean).join(', ') || 'Not provided'} />
                <InfoPill label="Manglik" value={socialAstro.manglikStatus || 'Not provided'} />
              </div>

              <SectionHeading title="Spiritual" />
              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <InfoPill label="Temple" value={spiritual.temple || profile.temple || 'Not provided'} />
                <InfoPill label="Counsellor" value={spiritual.counsellorName || 'Not provided'} />
                <InfoPill label="Counsellor Number" value={spiritual.counsellorNumber || 'Not provided'} />
                <InfoPill label="Four Principles" value={spiritual.fourPrinciples || 'Not provided'} />
                <InfoPill label="Rounds" value={spiritual.chantingRounds ?? profile.chantingRounds ?? 'Not provided'} />
                <InfoPill label="Chanting Since" value={spiritual.chantingSince || 'Not provided'} />
                <InfoPill label="Temple Attendance" value={spiritual.templeAttendance || 'Not provided'} />
                <InfoPill label="Spiritual Master" value={spiritual.spiritualMasterName || 'Not provided'} />
                <InfoPill label="Initiation Status" value={spiritual.initiationStatus || 'Not provided'} />
                <InfoPill label="Initiated" value={spiritual.isInitiated ? 'Yes' : profile.isInitiated ? 'Yes' : 'No'} />
              </div>

              <SectionHeading title="Partner Preferences" />
              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <InfoPill label="Age Range" value={formatAgeRange(partnerPreferences.ageRange, partnerPreferences.ageMin, partnerPreferences.ageMax)} />
                <InfoPill label="Height" value={partnerPreferences.height || 'Not provided'} />
                <InfoPill label="Weight" value={partnerPreferences.weight || 'Not provided'} />
                <InfoPill label="Marital Status" value={partnerPreferences.maritalStatus || 'Not provided'} />
                <InfoPill label="Mother Tongue" value={partnerPreferences.motherTongue || 'Not provided'} />
                <InfoPill label="Annual Income" value={partnerPreferences.annualIncome || 'Not provided'} />
                <InfoPill label="Initiation Status" value={partnerPreferences.initiationStatus || 'Not provided'} />
                <InfoPill label="Disability Status" value={partnerPreferences.disabilityStatus || 'Not provided'} />
                <InfoPill label="Education Level" value={partnerPreferences.educationLevel || 'Not provided'} />
                <InfoPill label="Profession Area" value={partnerPreferences.professionArea || 'Not provided'} />
              </div>
            </div>
          </details>

          <div className="mt-5 flex flex-col gap-1 text-xs text-[#6B5B4F]">
            <span>Applicant email: {profile.email}</span>
            <span>Submitted: {profile.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionHeading({ title }) {
  return (
    <div className="pt-1">
      <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">{title}</div>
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

function InfoPill({ label, value }) {
  return (
    <div className="rounded-2xl border border-[#E8DFD0] bg-white px-4 py-3">
      <div className="text-[11px] uppercase tracking-[1.8px] text-[#6B5B4F] mb-1">{label}</div>
      <div className="text-sm font-medium text-[#3F2A1E]">{value}</div>
    </div>
  );
}

function formatAgeRange(ageRange, ageMin, ageMax) {
  if (ageRange?.min || ageRange?.max) {
    return `${ageRange.min || '?'} - ${ageRange.max || '?'}`;
  }

  if (ageMin || ageMax) {
    return `${ageMin || '?'} - ${ageMax || '?'}`;
  }

  return 'Not provided';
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
