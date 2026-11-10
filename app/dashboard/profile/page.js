import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { updateProfile } from "@/lib/actions";
import { uploadPhotos, setPrimaryPhoto, deletePhoto, reorderPhotos } from "@/lib/photo-actions";
import { splitDisplayName } from "@/lib/name";
import Link from "next/link";
import { VERIFICATION_STATUSES, USER_ROLES } from "@/lib/verification";
import RepeatableTable from "@/components/RepeatableTable";
import PhotoGallery from "@/components/PhotoGallery";
import InitiationFields from "@/components/InitiationFields";
import PartnerFilterFields from "@/components/PartnerFilterFields";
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

const PARTNER_INITIATION_OPTIONS = [
  { value: 'any', label: 'Any' },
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

export default async function MyProfile({ searchParams }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return <div>Please log in.</div>;

  const params = await searchParams;
  const savedSuccess = params?.saved === '1';
  const errorMsg = params?.error === 'rate_limited' ? 'Too many updates. Please wait a moment.' :
                   params?.error === 'save_failed' ? 'Unable to save profile. Please try again.' : null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: {
      profilePhotos: {
        orderBy: { order: 'asc' },
      },
    },
  });

  if (!user) return <div>Error loading profile.</div>;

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
  const verificationLabel = isPublic ? 'Temple verified' : 'Email confirmed';
  const verificationDescription = isPublic
    ? 'Your profile is visible in discovery and eligible for new matches.'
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
            <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Verification Status</div>
            <h2 className="text-xl font-semibold tracking-tight">{verificationLabel}</h2>
            <p className="text-sm text-[#6B5B4F] mt-1">{verificationDescription}</p>
          </div>
          <div className="inline-flex items-center rounded-full px-4 py-2 text-sm font-medium bg-[#EAF6EC] text-[#16794C]">
            Public review account
          </div>
        </div>

        <div className="sacred-card p-8 rounded-2xl">
          <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Temple Admin</div>
          <h2 className="text-2xl font-semibold tracking-tight">Profile questionnaire disabled</h2>
          <p className="text-sm text-[#6B5B4F] mt-3 max-w-2xl leading-relaxed">
            Temple admin accounts do not use the matrimonial profile questionnaire. Use the admin dashboard to review applicant profiles, verify devotees, and manage approvals.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/dashboard/admin" className="sacred-button sacred-button-primary px-6 py-3 rounded-full text-sm font-medium">
              Open Admin Dashboard
            </Link>
            <Link href="/dashboard" className="px-6 py-3 border border-[#E8DFD0] rounded-full text-sm hover:bg-[#FDF8F0]">
              Back to Overview
            </Link>
          </div>
        </div>

      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between mb-6 gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">My Profile</h1>
        <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Overview</Link>
      </div>

      <div className="sacred-card p-6 rounded-2xl mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Verification Status</div>
          <h2 className="text-xl font-semibold tracking-tight">{verificationLabel}</h2>
          <p className="text-sm text-[#6B5B4F] mt-1">{verificationDescription}</p>
        </div>
        <div className={`inline-flex items-center rounded-full px-4 py-2 text-sm font-medium ${isPublic ? 'bg-[#EAF6EC] text-[#16794C]' : 'bg-[#FFF3E8] text-[#9B5B17]'}`}>
          {isPublic ? 'Public in Discover' : 'Hidden until temple review'}
        </div>
      </div>

      {savedSuccess ? (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
          Profile updated successfully.
        </div>
      ) : null}

      {errorMsg ? (
        <div className="mb-6 rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] px-4 py-3 text-sm text-[#8D1E31]" role="alert">
          {errorMsg}
        </div>
      ) : null}

      <form action={updateProfile} className="space-y-8">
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
            <SelectField label="Initiation Status" name="preferredInitiationStatus" defaultValue={partnerPreferences.initiationStatus || ''} options={PARTNER_INITIATION_OPTIONS} />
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
            }))}
            uploadAction={uploadPhotos}
            setPrimaryAction={setPrimaryPhoto}
            deleteAction={deletePhoto}
            reorderAction={reorderPhotos}
            maxPhotos={10}
          />
        </SectionCard>

        <div className="flex flex-wrap gap-3">
          <button type="submit" className="sacred-button sacred-button-primary px-8 py-3 rounded-full text-sm font-medium">
            Save Changes
          </button>
          <Link href="/dashboard" className="px-8 py-3 border border-[#E8DFD0] rounded-full text-sm hover:bg-[#FDF8F0]">
            Cancel
          </Link>
        </div>
      </form>

    </div>
  );
}
