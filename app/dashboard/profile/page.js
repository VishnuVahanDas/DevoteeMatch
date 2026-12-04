import { auth } from "@/lib/auth";
import TempleAuthorityNameForm from "@/components/TempleAuthorityNameForm";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { updateProfile } from "@/lib/actions";
import { uploadPhotos, setPrimaryPhoto, deletePhoto, reorderPhotos } from "@/lib/photo-actions";
import { splitDisplayName } from "@/lib/name";
import Link from "next/link";
import { VERIFICATION_STATUSES, USER_ROLES } from "@/lib/verification";
import RepeatableTable from "@/components/RepeatableTable";
import PhotoGallery from "@/components/PhotoGallery";
import ProfileSaveToast from "@/components/ProfileSaveToast";
import ProfileSubmitButton from "@/components/ProfileSubmitButton";
import InitiationFields from "@/components/InitiationFields";
import PartnerFilterFields from "@/components/PartnerFilterFields";
import { applyRevisionToUser } from "@/lib/profile-revision";
import { withdrawProfileChanges } from "@/lib/profile-revision-actions";
import { setProfileVisibility } from "@/lib/profile-visibility-actions";
import { PROFILE_VISIBILITY, isPrivateProfile } from "@/lib/profile-visibility";
import {
  MARITAL_STATUS_OPTIONS,
  DIET_OPTIONS,
  MOTHER_TONGUE_OPTIONS,
  MIN_HEIGHT_IN,
  MAX_HEIGHT_IN,
  formatHeight,
  parseHeightInches,
  normalizeDiet,
  normalizeMotherTongue,
  dietLabel,
  motherTongueLabel,
  getPartnerFilters,
  getFilterableAttributes,
} from "@/lib/partner-filters";

export const dynamic = 'force-dynamic';

const GENDER_OPTIONS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
];

// Profiles store the human-readable label so every existing display keeps working.
const DIET_SELECT_OPTIONS = DIET_OPTIONS.map((o) => ({ value: o.label, label: o.label }));
const MOTHER_TONGUE_SELECT_OPTIONS = MOTHER_TONGUE_OPTIONS.map((o) => ({ value: o.label, label: o.label }));
const HEIGHT_SELECT_OPTIONS = Array.from({ length: MAX_HEIGHT_IN - MIN_HEIGHT_IN + 1 }, (_, i) => {
  const inches = MIN_HEIGHT_IN + i;
  return { value: formatHeight(inches), label: `${formatHeight(inches)} (${Math.round(inches * 2.54)} cm)` };
});

const YES_NO_OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

const CONTACT_VISIBILITY_OPTIONS = [
  { value: 'public', label: 'Show to everyone' },
  { value: 'temple_admin', label: 'Temple admin only' },
];

const TEMPLE_ATTENDANCE_OPTIONS = [
  { value: 'regular', label: 'Regular' },
  { value: 'casual', label: 'Casual' },
  { value: 'occasional', label: 'Occasional' },
  { value: 'rarely', label: 'Rarely' },
];

const INITIATION_OPTIONS = [
  { value: 'not_yet', label: 'Not yet' },
  { value: 'aspiring', label: 'Aspiring' },
  { value: 'first', label: 'First initiation' },
  { value: 'second', label: 'Second initiation' },
];

const EMPLOYMENT_OPTIONS = [
  { value: 'salaried', label: 'Salaried' },
  { value: 'self_employed', label: 'Self employed' },
  { value: 'business', label: 'Business' },
  { value: 'contract', label: 'Contract' },
  { value: 'student', label: 'Student' },
  { value: 'other', label: 'Other' },
];

function formatDateInput(date) {
  if (!date) return '';
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return '';

  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, '0');
  const day = String(value.getUTCDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function SectionCard({ title, description, children }) {
  return (
    <div className="sacred-card p-8 rounded-2xl">
      <div className="mb-6">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {description ? <p className="text-sm text-[#6B5B4F] mt-1">{description}</p> : null}
      </div>
      {children}
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue = '',
  type = 'text',
  placeholder = '',
  required = false,
  helpText = '',
  min,
  max,
  step,
  className = '',
}) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1.5">
        {label}
        {required ? <span className="text-[#9B2335]"> *</span> : null}
      </label>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required={required}
        min={min}
        max={max}
        step={step}
        className={`sacred-input w-full rounded-xl px-4 py-3 ${className}`}
      />
      {helpText ? <p className="text-xs text-[#6B5B4F] mt-1">{helpText}</p> : null}
    </div>
  );
}

function SelectField({
  label,
  name,
  defaultValue = '',
  options = [],
  required = false,
  helpText = '',
  className = '',
}) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1.5">
        {label}
        {required ? <span className="text-[#9B2335]"> *</span> : null}
      </label>
      <select
        name={name}
        defaultValue={defaultValue}
        required={required}
        className={`sacred-input w-full rounded-xl px-4 py-3 ${className}`}
      >
        <option value="">Select...</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {helpText ? <p className="text-xs text-[#6B5B4F] mt-1">{helpText}</p> : null}
    </div>
  );
}

function TextAreaField({
  label,
  name,
  defaultValue = '',
  rows = 4,
  placeholder = '',
  helpText = '',
  className = '',
}) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1.5">{label}</label>
      <textarea
        name={name}
        defaultValue={defaultValue}
        rows={rows}
        placeholder={placeholder}
        className={`sacred-input w-full rounded-xl px-4 py-3 ${className}`}
      />
      {helpText ? <p className="text-xs text-[#6B5B4F] mt-1">{helpText}</p> : null}
    </div>
  );
}

// Show a "changes not approved" notice for two weeks after the rejection.
const REJECTION_NOTICE_MS = 14 * 24 * 60 * 60 * 1000;
function isRecentRejection(reviewedAt) {
  return Boolean(reviewedAt) && Date.now() - reviewedAt.getTime() < REJECTION_NOTICE_MS;
}

export default async function MyProfile({ searchParams }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return <div>Please log in.</div>;

  const params = await searchParams;
  const savedSuccess = params?.saved === '1';
  const savedPending = params?.saved === 'pending';
  const withdrawn = params?.withdrawn === '1';
  const visibilityNotice = params?.visibility === PROFILE_VISIBILITY.PRIVATE
    ? 'Your profile is now private. It is hidden from Discover, and you will see only profiles suggested by the temple.'
    : params?.visibility === PROFILE_VISIBILITY.PUBLIC
      ? 'Your profile is now public.'
      : null;
  const errorMsg = params?.error === 'rate_limited' ? 'Too many updates. Please wait a moment.' :
                   params?.error === 'save_failed' ? 'Unable to save profile. Please try again.' : null;

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: {
      profilePhotos: {
        orderBy: { order: 'asc' },
      },
    },
  });

  if (!dbUser) return <div>Error loading profile.</div>;

  // The latest revision tells us whether edits are waiting for temple review
  // (PENDING) or were recently turned down (REJECTED).
  const latestRevision = await prisma.profileRevision.findFirst({
    where: { userId: dbUser.id },
    orderBy: { updatedAt: 'desc' },
    select: { status: true, changes: true, rejectionReason: true, reviewedAt: true, updatedAt: true },
  });
  const pendingRevision = latestRevision?.status === 'PENDING' ? latestRevision : null;
  const recentRejection = latestRevision?.status === 'REJECTED' && isRecentRejection(latestRevision.reviewedAt)
    ? latestRevision
    : null;
  const pendingPhotoCount = dbUser.profilePhotos.filter((p) => !p.approved).length;

  // Prefill the form with the pending values so the devotee keeps editing on
  // top of what they already submitted, not the older approved profile.
  const user = pendingRevision ? applyRevisionToUser(dbUser, pendingRevision.changes) : dbUser;

  const prefs = user.preferences || {};
  const questionnaire = prefs.profileQuestionnaire || {};
  const partnerPreferences = prefs.partnerPreferences || {};
  const basicQuestionnaire = questionnaire.basic || {};
  const nameParts = splitDisplayName(user.name || "", basicQuestionnaire.surname || "");
  const contactQuestionnaire = questionnaire.contactPerson || {};
  const locationQuestionnaire = questionnaire.location || {};
  const physicalQuestionnaire = questionnaire.physical || {};
  const hobbiesQuestionnaire = questionnaire.hobbies || {};
  const familyQuestionnaire = questionnaire.family || {};
  const socialAstroQuestionnaire = questionnaire.socialAstro || {};

  // Map older free-text values onto the dropdown choices where we can.
  const currentHeightInches = parseHeightInches(user.height || physicalQuestionnaire.height);
  const heightDefault = currentHeightInches ? formatHeight(currentHeightInches) : '';
  const dietDefault = dietLabel(normalizeDiet(hobbiesQuestionnaire.diet));
  const motherTongueDefault = motherTongueLabel(normalizeMotherTongue(basicQuestionnaire.motherTongue));
  const partnerFilters = getPartnerFilters(prefs);
  const viewerHasGotra = Boolean(getFilterableAttributes(user).gotra);
  const spiritualQuestionnaire = questionnaire.spiritual || {};
  const isTempleAdmin = user.role === USER_ROLES.TEMPLE_ADMIN;
  const isPublic = user.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED;
  const isPrivate = isPrivateProfile(dbUser);
  const verificationLabel = isPublic ? 'Temple verified' : 'Email confirmed';
  const verificationDescription = isPublic
    ? (isPrivateProfile(dbUser)
      ? 'Your profile is temple verified. It is currently private, so it is not shown in discovery.'
      : 'Your profile is visible in discovery and eligible for new matches.')
    : 'Your email is confirmed. You can complete your profile now, but discovery, interests, requests, and messages unlock after temple review.';


  if (isTempleAdmin) {
    return (
      <div>
        <div className="flex justify-between mb-6">
          <h1 className="text-3xl font-semibold tracking-tight">My Profile</h1>
          <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Overview</Link>
        </div>

        <div className="sacred-card p-6 rounded-2xl mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Account Type</div>
            <h2 className="text-xl font-semibold tracking-tight">Temple authority</h2>
            <p className="text-sm text-[#6B5B4F] mt-1">
              This is a staff account, not a matrimonial profile. It is never shown in Discover or to devotees.
            </p>
          </div>
          <div className="inline-flex items-center rounded-full px-4 py-2 text-sm font-medium bg-[#F3EEF9] text-[#5B3B8C]">
            Not visible to devotees
          </div>
        </div>

        <div className="sacred-card p-8 rounded-2xl mb-6">
          <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Your Details</div>
          <p className="text-sm text-[#6B5B4F] mb-5">
            Signed in as <span className="font-medium text-[#3F2A1E]">{user.email}</span>. Change your email,
            mobile number or password in{' '}
            <Link href="/dashboard/account-management" className="text-[#9B2335] hover:underline">Account Management</Link>.
          </p>
          <TempleAuthorityNameForm name={user.name} />
        </div>

        <div className="sacred-card p-8 rounded-2xl">
          <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Temple Tools</div>
          <p className="text-sm text-[#6B5B4F] max-w-2xl leading-relaxed">
            Review and approve devotee profiles, or add another temple authority.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/dashboard/admin" className="sacred-button sacred-button-primary px-6 py-3 rounded-full text-sm font-medium">
              Open Temple Review
            </Link>
            <Link href="/dashboard/admin/authorities" className="px-6 py-3 border border-[#E8DFD0] rounded-full text-sm hover:bg-[#FDF8F0]">
              Manage Temple Authorities
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between mb-6 gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">My Profile</h1>
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/profile/preview"
            className="px-4 py-2 border border-[#E8DFD0] rounded-full text-sm text-[#9B2335] hover:bg-[#FDF8F0]"
          >
            👁 View as others see it
          </Link>
          <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Overview</Link>
        </div>
      </div>

      <div className="sacred-card p-6 rounded-2xl mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Verification Status</div>
          <h2 className="text-xl font-semibold tracking-tight">{verificationLabel}</h2>
          <p className="text-sm text-[#6B5B4F] mt-1">{verificationDescription}</p>
        </div>
        <div className={`inline-flex items-center rounded-full px-4 py-2 text-sm font-medium ${isPublic ? 'bg-[#EAF6EC] text-[#16794C]' : 'bg-[#FFF3E8] text-[#9B5B17]'}`}>
          {!isPublic ? 'Hidden until temple review' : isPrivate ? 'Private' : 'Public in Discover'}
        </div>
      </div>

      <div className="sacred-card p-6 rounded-2xl mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Profile Visibility</div>
          <h2 className="text-xl font-semibold tracking-tight">{isPrivate ? 'Private' : 'Public'}</h2>
          <p className="text-sm text-[#6B5B4F] mt-1 max-w-2xl">
            {isPrivate
              ? 'Your profile is hidden from Discover and other devotees cannot open it. You can only view and respond to profiles suggested by the temple authorities.'
              : 'Your profile can appear in Discover, and you can browse and express interest in other devotees.'}
            {' '}Devotees you are already connected with, or have a pending interest with, are not affected either way.
          </p>
        </div>
        <form action={setProfileVisibility} className="shrink-0">
          <input type="hidden" name="visibility" value={isPrivate ? PROFILE_VISIBILITY.PUBLIC : PROFILE_VISIBILITY.PRIVATE} />
          <button type="submit" className="rounded-full border border-[#9B2335] px-5 py-2 text-sm font-medium text-[#9B2335] hover:bg-[#FFF0F1]">
            {isPrivate ? 'Make profile public' : 'Make profile private'}
          </button>
        </form>
      </div>

      {visibilityNotice ? (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
          {visibilityNotice}
        </div>
      ) : null}

      {savedSuccess ? (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
          Profile updated successfully.
        </div>
      ) : null}

      {savedPending ? (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
          Changes saved and sent to the temple for review. Partner preferences are updated right away.
        </div>
      ) : null}

      {withdrawn ? (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
          Your pending changes were withdrawn. Your approved profile is unchanged.
        </div>
      ) : null}

      {isPublic && (pendingRevision || pendingPhotoCount > 0) ? (
        <div className="mb-6 rounded-2xl border border-[#C9A961]/40 bg-[#FFF7E6] px-5 py-4 text-sm text-[#7A4A12] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3" role="status">
          <div>
            <p className="font-medium">Changes awaiting temple review</p>
            <p className="mt-1 text-[#9B5B17]">
              {pendingRevision ? 'Your profile edits' : null}
              {pendingRevision && pendingPhotoCount > 0 ? ' and ' : null}
              {pendingPhotoCount > 0 ? `${pendingPhotoCount} new photo${pendingPhotoCount === 1 ? '' : 's'}` : null}
              {' '}will become visible once the temple approves them. Until then, other devotees see your previously approved profile.
            </p>
          </div>
          {pendingRevision ? (
            <form action={withdrawProfileChanges}>
              <button type="submit" className="shrink-0 rounded-full border border-[#9B5B17] px-4 py-2 text-xs font-medium text-[#9B5B17] hover:bg-white">
                Withdraw edits
              </button>
            </form>
          ) : null}
        </div>
      ) : null}

      {isPublic && !pendingRevision && recentRejection ? (
        <div className="mb-6 rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] px-5 py-4 text-sm text-[#8D1E31]" role="status">
          <p className="font-medium">Your last profile changes were not approved</p>
          <p className="mt-1">
            {recentRejection.rejectionReason ? `Reason: ${recentRejection.rejectionReason}. ` : ''}
            Your previously approved profile is still visible. You can edit and resubmit at any time.
          </p>
        </div>
      ) : null}

      {isPublic ? (
        <p className="mb-6 text-xs text-[#6B5B4F]">
          Your profile is temple verified, so changes to your details and new photos are reviewed by the temple before other devotees see them. Partner preferences save instantly.
        </p>
      ) : null}

      {errorMsg ? (
        <div className="mb-6 rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] px-4 py-3 text-sm text-[#8D1E31]" role="alert">
          {errorMsg}
        </div>
      ) : null}

      {/* Keyed on the pending/approved state so the uncontrolled fields remount
          (and pick up fresh defaultValues) after a save, withdraw or review. */}
      <form
        key={pendingRevision ? `pending-${pendingRevision.updatedAt.toISOString()}` : `live-${dbUser.updatedAt.toISOString()}`}
        action={updateProfile}
        className="space-y-8"
      >
        <SectionCard title="Basic Details" description="The essentials that appear on your profile and help others know you better.">
          <div className="grid md:grid-cols-2 gap-6">
            <Field label="First Name" name="name" defaultValue={nameParts.firstName} required helpText="Use your given first name as it should appear on your profile." />
            <Field label="Surname" name="surname" defaultValue={nameParts.surname} />
            <Field label="Spiritual Name" name="spiritualName" defaultValue={user.spiritualName || ''} />
            <SelectField label="Gender" name="gender" defaultValue={user.gender || ''} options={GENDER_OPTIONS} required />
            <SelectField label="Marital Status" name="maritalStatus" defaultValue={user.maritalStatus === 'single' ? 'unmarried' : user.maritalStatus || 'unmarried'} options={MARITAL_STATUS_OPTIONS} required />
            <Field label="Date of Birth" name="dob" type="date" defaultValue={formatDateInput(user.dob)} required />
            <SelectField label="Mother Tongue" name="motherTongue" defaultValue={motherTongueDefault} options={MOTHER_TONGUE_SELECT_OPTIONS} />
            <div className="md:col-span-2">
              <TextAreaField
                label="About Me"
                name="bio"
                defaultValue={user.bio || ''}
                rows={4}
                placeholder="Share a short description of your devotional life, personality, and what you value."
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Personal & Professional Background" description="Your education and current profession.">
          <div className="grid md:grid-cols-2 gap-6">
            <Field label="Education" name="education" defaultValue={user.education || ''} placeholder="B.Tech in Computer Science" />
            <Field label="Profession" name="profession" defaultValue={user.profession || ''} placeholder="Software Engineer" />
          </div>
        </SectionCard>

        <SectionCard title="Contact Person Details" description="This can be shown to everyone or kept hidden from normal users and visible only to temple admins.">
          <div className="grid md:grid-cols-2 gap-6">
            <Field label="Contact Person Name" name="contactPersonName" defaultValue={contactQuestionnaire.name || ''} />
            <Field label="Contact Email" name="contactPersonEmail" type="email" defaultValue={contactQuestionnaire.email || ''} />
            <Field label="Contact Number" name="contactPersonPhone" type="tel" defaultValue={contactQuestionnaire.phone || ''} />
            <SelectField
              label="Contact Visibility"
              name="contactVisibility"
              defaultValue={contactQuestionnaire.visibility || 'temple_admin'}
              options={CONTACT_VISIBILITY_OPTIONS}
              helpText="Choose who can see the contact person details on the platform."
            />
          </div>
        </SectionCard>

        <SectionCard title="Location" description="Your residence and background location details.">
          <div className="grid md:grid-cols-2 gap-6">
            <Field label="Country / Nationality" name="country" defaultValue={locationQuestionnaire.country || user.country || ''} />
            <Field label="City" name="city" defaultValue={locationQuestionnaire.city || user.city || user.location || ''} />
            <Field label="State" name="state" defaultValue={locationQuestionnaire.state || ''} />
            <Field label="Pincode" name="pincode" defaultValue={locationQuestionnaire.pincode || ''} />
          </div>
        </SectionCard>

        <SectionCard title="Education" description="Add one row for each degree. You can add or remove rows as needed.">
          <RepeatableTable
            title="Education History"
            description="Each row becomes one education record on your profile."
            storageName="educationJson"
            initialRows={Array.isArray(questionnaire.education) ? questionnaire.education : []}
            columns={[
              { name: 'degree', label: 'Degree', placeholder: 'B.A., B.Tech, M.A.' },
              { name: 'institute', label: 'Institute', placeholder: 'University / college name' },
              { name: 'startYear', label: 'Start Year', type: 'number', placeholder: '2018', min: 1900, max: 2100 },
              { name: 'endYear', label: 'End Year', type: 'number', placeholder: '2022', min: 1900, max: 2100 },
            ]}
          />
        </SectionCard>

        <SectionCard title="Career" description="You can add more than one employment entry.">
          <RepeatableTable
            title="Career History"
            description="Add salaried, self-employed, business, or other work history."
            storageName="careerJson"
            initialRows={Array.isArray(questionnaire.career) ? questionnaire.career : []}
            columns={[
              { name: 'employmentType', label: 'Employment Type', type: 'select', options: EMPLOYMENT_OPTIONS },
              { name: 'designation', label: 'Designation', placeholder: 'Engineer, manager, entrepreneur...' },
              { name: 'startYear', label: 'Start Year', type: 'number', placeholder: '2020', min: 1900, max: 2100 },
              { name: 'endYear', label: 'End Year', type: 'number', placeholder: '2024', min: 1900, max: 2100 },
              { name: 'workingCity', label: 'Working City', placeholder: 'Bangalore, Vrindavan...' },
              { name: 'annualSalary', label: 'Annual Salary', type: 'number', placeholder: '500000', min: 0, step: 1000 },
            ]}
          />
        </SectionCard>

        <SectionCard title="Physical Attributes" description="Practical details for profile matching.">
          <div className="grid md:grid-cols-2 gap-6">
            <SelectField label="Height" name="height" defaultValue={heightDefault} options={HEIGHT_SELECT_OPTIONS} />
            <Field label="Weight" name="weight" defaultValue={physicalQuestionnaire.weight || ''} placeholder="60 kg" />
            <Field label="Complexion" name="complexion" defaultValue={physicalQuestionnaire.complexion || ''} placeholder="Fair, wheatish, dark..." />
            <Field label="Disability" name="disability" defaultValue={physicalQuestionnaire.disability || ''} placeholder="None or describe respectfully" />
          </div>
        </SectionCard>

        <SectionCard title="Hobbies & Interests" description="A quick view of your interests and lifestyle.">
          <div className="grid md:grid-cols-3 gap-6">
            <Field label="Music" name="music" defaultValue={hobbiesQuestionnaire.music || ''} />
            <Field label="Dance" name="dance" defaultValue={hobbiesQuestionnaire.dance || ''} />
            <Field label="Movies" name="movie" defaultValue={hobbiesQuestionnaire.movie || ''} />
            <Field label="General Interests" name="interest" defaultValue={hobbiesQuestionnaire.interest || ''} />
            <Field label="Books" name="books" defaultValue={hobbiesQuestionnaire.books || ''} />
            <Field label="TV Shows" name="tvShow" defaultValue={hobbiesQuestionnaire.tvShow || ''} />
            <Field label="Fitness Activity" name="fitnessActivity" defaultValue={hobbiesQuestionnaire.fitnessActivity || ''} />
            <Field label="Dress Style" name="dressStyle" defaultValue={hobbiesQuestionnaire.dressStyle || ''} />
            <Field label="Sports" name="sports" defaultValue={hobbiesQuestionnaire.sports || ''} />
            <SelectField label="Drink" name="drink" defaultValue={hobbiesQuestionnaire.drink || ''} options={YES_NO_OPTIONS} />
            <SelectField label="Smoke" name="smoke" defaultValue={hobbiesQuestionnaire.smoke || ''} options={YES_NO_OPTIONS} />
            <SelectField label="Diet" name="diet" defaultValue={dietDefault} options={DIET_SELECT_OPTIONS} />
          </div>
        </SectionCard>

        <SectionCard title="Family Background" description="A small snapshot of your family structure.">
          <div className="grid md:grid-cols-2 gap-6">
            <Field label="Father Name" name="fatherName" defaultValue={familyQuestionnaire.fatherName || ''} />
            <Field label="Father Occupation" name="fatherOccupation" defaultValue={familyQuestionnaire.fatherOccupation || ''} />
            <Field label="Mother Name" name="motherName" defaultValue={familyQuestionnaire.motherName || ''} />
            <Field label="Mother Occupation" name="motherOccupation" defaultValue={familyQuestionnaire.motherOccupation || ''} />
            <Field label="Number of Brothers" name="brothers" type="number" defaultValue={familyQuestionnaire.brothers ?? ''} min={0} step={1} />
            <Field label="Number of Sisters" name="sisters" type="number" defaultValue={familyQuestionnaire.sisters ?? ''} min={0} step={1} />
          </div>
        </SectionCard>

        <SectionCard title="Social & Astrological" description="Optional details that many families use for background checks and compatibility.">
          <div className="grid md:grid-cols-2 gap-6">
            <Field label="Gotra" name="gotra" defaultValue={socialAstroQuestionnaire.gotra || ''} />
            <Field label="Community / Caste" name="caste" defaultValue={socialAstroQuestionnaire.caste || ''} />
            <Field label="Birth Time" name="birthTime" type="time" defaultValue={socialAstroQuestionnaire.birthTime || ''} />
            <Field label="Birth Country" name="birthCountry" defaultValue={socialAstroQuestionnaire.birthCountry || ''} />
            <Field label="Birth State" name="birthState" defaultValue={socialAstroQuestionnaire.birthState || ''} />
            <Field label="Birth City" name="birthCity" defaultValue={socialAstroQuestionnaire.birthCity || ''} />
            <Field label="Birth Date" name="birthDate" type="date" defaultValue={socialAstroQuestionnaire.birthDate || ''} />
            <SelectField label="Manglik Status" name="manglikStatus" defaultValue={socialAstroQuestionnaire.manglikStatus || ''} options={YES_NO_OPTIONS} />
          </div>
        </SectionCard>

        <SectionCard title="Spiritual" description="Your devotional background and current practice.">
          <div className="grid md:grid-cols-2 gap-6">
            <Field label="Local Temple" name="temple" defaultValue={user.temple || spiritualQuestionnaire.temple || ''} />
            <Field label="Counsellor Name" name="counsellorName" defaultValue={spiritualQuestionnaire.counsellorName || ''} />
            <Field label="Counsellor Number" name="counsellorNumber" type="tel" defaultValue={spiritualQuestionnaire.counsellorNumber || ''} />
            <SelectField label="Four Principles" name="fourPrinciples" defaultValue={spiritualQuestionnaire.fourPrinciples || ''} options={YES_NO_OPTIONS} />
            <Field label="No. of Rounds" name="chantingRounds" type="number" defaultValue={user.chantingRounds ?? ''} min={0} max={108} step={1} />
            <Field label="Chanting Since" name="chantingSince" defaultValue={spiritualQuestionnaire.chantingSince || ''} placeholder="2018 or 5 years" />
            <SelectField label="Attending Temple" name="templeAttendance" defaultValue={spiritualQuestionnaire.templeAttendance || ''} options={TEMPLE_ATTENDANCE_OPTIONS} />
            <Field label="Spiritual Master Name" name="spiritualMasterName" defaultValue={spiritualQuestionnaire.spiritualMasterName || ''} />
            <SelectField label="Initiation Status" name="initiationStatus" defaultValue={spiritualQuestionnaire.initiationStatus || ''} options={INITIATION_OPTIONS} />
            <Field label="Years in Devotional Practice" name="yearsPractice" type="number" defaultValue={user.yearsPractice ?? ''} min={0} max={100} step={1} />
            <div className="md:col-span-2">
              <TextAreaField
                label="Sadhana Details"
                name="sadhanaDetails"
                defaultValue={user.sadhanaDetails || ''}
                rows={3}
                placeholder="Describe your daily japa, reading, and service routine..."
              />
            </div>
            <div className="md:col-span-2">
              <InitiationFields
                defaultChecked={Boolean(user.isInitiated)}
                defaultDikshaYear={user.dikshaYear ?? ''}
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Partner Preferences" description="Tell us what you are looking for in a future partner. These same choices filter and rank your Discover matches.">
          <div className="mb-6">
            <PartnerFilterFields filters={partnerFilters} viewerHasGotra={viewerHasGotra} />
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            <Field label="Weight" name="preferredWeight" defaultValue={partnerPreferences.weight || ''} placeholder="55 kg - 70 kg" />
            <Field label="Annual Income" name="preferredAnnualIncome" defaultValue={partnerPreferences.annualIncome || ''} placeholder="Any / range / amount" />
            <Field label="Disability Status" name="preferredDisabilityStatus" defaultValue={partnerPreferences.disabilityStatus || ''} placeholder="Any / not preferred / open" />
            <Field label="Profession Area" name="preferredProfessionArea" defaultValue={partnerPreferences.professionArea || ''} />
          </div>
        </SectionCard>

        <SectionCard title="Photo Gallery" description="Upload multiple photos. The first one is your primary profile picture. Drag to reorder.">
          <PhotoGallery
            photos={user.profilePhotos.map((p) => ({
              id: p.id,
              url: p.url,
              isPrimary: p.isPrimary,
              order: p.order,
              approved: p.approved,
            }))}
            uploadAction={uploadPhotos}
            setPrimaryAction={setPrimaryPhoto}
            deleteAction={deletePhoto}
            reorderAction={reorderPhotos}
            maxPhotos={10}
          />
        </SectionCard>

        <div className="flex flex-wrap gap-3">
          <ProfileSubmitButton />
          <Link href="/dashboard" className="px-8 py-3 border border-[#E8DFD0] rounded-full text-sm hover:bg-[#FDF8F0]">
            Cancel
          </Link>
        </div>
      </form>

      <ProfileSaveToast
        key={`${params?.saved ?? ''}-${params?.error ?? ''}-${pendingRevision ? pendingRevision.updatedAt.toISOString() : dbUser.updatedAt.toISOString()}`}
        tone={errorMsg ? 'error' : 'success'}
        message={
          errorMsg
            || (savedSuccess ? 'Profile updated successfully.' : null)
            || (savedPending ? 'Changes saved and sent to the temple for review. Partner preferences are updated right away.' : null)
        }
      />
    </div>
  );
}
