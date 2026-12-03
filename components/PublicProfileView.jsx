import { getAge } from "@/lib/matching";
import { VERIFICATION_STATUSES } from "@/lib/verification";
import FullQuestionnaireDetails from "@/components/FullQuestionnaireDetails";
import { getQuestionnaireSections } from "@/lib/profile-questionnaire";

// Fields a viewer is allowed to see on another devotee's profile. Shared by
// Discover's profile page and the owner's "View as others see it" preview so
// the preview can never drift from what is actually shown to others.
export const PUBLIC_PROFILE_SELECT = Object.freeze({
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
  profileVisibility: true,
  role: true,
  preferences: true,
  profilePhotos: {
    // Photos added after temple verification stay hidden until re-approved.
    where: { approved: true },
    orderBy: { order: "asc" },
    select: {
      id: true,
      url: true,
      isPrimary: true,
      order: true,
    },
  },
});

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

/**
 * The profile as another devotee sees it.
 *
 * - `compatibility` ({ score, reasons }) is viewer-specific; pass null to hide it.
 * - `headerBadge`, `actions`, `sidebarTop` and `nextStep` are slots the caller fills.
 */
export default function PublicProfileView({
  profile,
  compatibility = null,
  isAdminView = false,
  eyebrow = "Discover Matches",
  subtitle = "Profile details and compatibility notes.",
  headerBadge = null,
  actions = null,
  sidebarTop = null,
  nextStep = null,
}) {
  const age = getAge(profile.dob);
  const location = profile.city || profile.location || profile.country || "Location not shared";
  const verificationLabel = VERIFICATION_LABELS[profile.verificationStatus] || "Pending";
  const badges = [];

  // The profile-edit form writes education/career/spiritual answers into
  // profile.preferences (JSON), not the legacy flat columns of the same name,
  // so this view must read from the same source Temple Review's "Full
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
          <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">{eyebrow}</div>
          {headerBadge}
          <h1 className="text-3xl font-semibold tracking-tight">{profile.name}</h1>
          <p className="text-sm text-[#6B5B4F] mt-1">{subtitle}</p>
        </div>
        {actions}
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
                {compatibility ? (
                  <DetailRow label="Compatibility" value={`${compatibility.score}/100`} />
                ) : null}
              </div>
            </InfoSection>
          </div>

          <ParagraphBlock title="About" value={profile.bio} />

          <FullQuestionnaireDetails profile={profile} isAdminView={isAdminView} defaultOpen />
        </div>

        <aside className="space-y-6">
          {sidebarTop}

          {compatibility ? (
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
          ) : null}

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

          {nextStep}
        </aside>
      </div>
    </div>
  );
}
