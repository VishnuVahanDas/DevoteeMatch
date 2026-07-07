import { getQuestionnaireSections, formatAgeRange } from "@/lib/profile-questionnaire";

export function SectionHeading({ title }) {
  return (
    <div className="pt-1">
      <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">{title}</div>
    </div>
  );
}

export function InfoPill({ label, value }) {
  return (
    <div className="rounded-2xl border border-[#E8DFD0] bg-white px-4 py-3">
      <div className="text-[11px] uppercase tracking-[1.8px] text-[#6B5B4F] mb-1">{label}</div>
      <div className="text-sm font-medium text-[#3F2A1E]">{value}</div>
    </div>
  );
}

// Shared by Temple Review's "Full Questionnaire" disclosure and Discover's
// "View Profile" page so both always render the exact same fields from the
// exact same source (profile.preferences). Contact details are only shown to
// temple admins, or to other members when the profile owner has explicitly
// marked their contact info as public via the questionnaire's visibility field.
export default function FullQuestionnaireDetails({ profile, isAdminView = false, defaultOpen = false }) {
  const {
    partnerPreferences,
    contact,
    location,
    physical,
    family,
    socialAstro,
    spiritual,
    education,
    career,
  } = getQuestionnaireSections(profile);

  const showContact = isAdminView || contact.visibility === "public";

  return (
    <details className="mt-6 rounded-2xl border border-[#E8DFD0] bg-white p-5" open={defaultOpen || undefined}>
      <summary className="cursor-pointer list-none text-sm font-semibold tracking-tight text-[#3F2A1E]">
        Full Questionnaire
      </summary>

      <div className="mt-5 space-y-6">
        <SectionHeading title="Location" />
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <InfoPill label="Country / Nationality" value={location.country || profile.country || "Not provided"} />
          <InfoPill label="State" value={location.state || "Not provided"} />
          <InfoPill label="City" value={location.city || profile.city || profile.location || "Not provided"} />
          {isAdminView ? (
            <InfoPill label="Pincode" value={location.pincode || "Not provided"} />
          ) : null}
        </div>

        {showContact ? (
          <>
            <SectionHeading title="Contact" />
            <div className="grid md:grid-cols-3 gap-4 text-sm">
              <InfoPill label="Name" value={contact.name || "Not provided"} />
              <InfoPill label="Phone" value={contact.phone || "Not provided"} />
              <InfoPill label="Visibility" value={contact.visibility || "Not provided"} />
            </div>
          </>
        ) : null}

        <SectionHeading title="Education" />
        {education.length > 0 ? (
          <div className="space-y-2 text-sm">
            {education.map((entry, index) => (
              <div key={`${profile.id}-edu-${index}`} className="rounded-2xl border border-[#E8DFD0] bg-[#FCF8F0] px-4 py-3">
                <div className="font-medium text-[#3F2A1E]">{entry.degree || "Degree not provided"}</div>
                <div className="text-[#6B5B4F]">{entry.institute || "Institute not provided"}</div>
                <div className="text-xs text-[#6B5B4F] mt-1">
                  {entry.startYear || "Start"} - {entry.endYear || "End"}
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
                <div className="font-medium text-[#3F2A1E]">{entry.designation || "Designation not provided"}</div>
                <div className="text-[#6B5B4F]">{entry.employmentType || "Employment type not provided"} • {entry.workingCity || "Working city not provided"}</div>
                <div className="text-xs text-[#6B5B4F] mt-1">
                  {entry.startYear || "Start"} - {entry.endYear || "End"} • {entry.annualSalary ? `Annual salary ${entry.annualSalary}` : "Annual salary not provided"}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#6B5B4F]">No career entries yet.</p>
        )}

        <SectionHeading title="Physical" />
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <InfoPill label="Height" value={profile.height || physical.height || "Not provided"} />
          <InfoPill label="Weight" value={physical.weight || "Not provided"} />
          <InfoPill label="Complexion" value={physical.complexion || "Not provided"} />
          <InfoPill label="Disability" value={physical.disability || "Not provided"} />
        </div>

        <SectionHeading title="Family" />
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <InfoPill label="Father" value={family.fatherName || "Not provided"} />
          <InfoPill label="Father Occupation" value={family.fatherOccupation || "Not provided"} />
          <InfoPill label="Mother" value={family.motherName || "Not provided"} />
          <InfoPill label="Mother Occupation" value={family.motherOccupation || "Not provided"} />
          <InfoPill label="Brothers" value={family.brothers ?? "Not provided"} />
          <InfoPill label="Sisters" value={family.sisters ?? "Not provided"} />
        </div>

        <SectionHeading title="Social & Astrological" />
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <InfoPill label="Gotra" value={socialAstro.gotra || "Not provided"} />
          <InfoPill label="Caste" value={socialAstro.caste || "Not provided"} />
          <InfoPill label="Birth Time" value={socialAstro.birthTime || "Not provided"} />
          <InfoPill label="Birth Date" value={socialAstro.birthDate || "Not provided"} />
          <InfoPill
            label="Birth Place"
            value={[socialAstro.birthCity, socialAstro.birthState, socialAstro.birthCountry].filter(Boolean).join(", ") || "Not provided"}
          />
          <InfoPill label="Manglik" value={socialAstro.manglikStatus || "Not provided"} />
        </div>

        <SectionHeading title="Spiritual" />
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <InfoPill label="Temple" value={spiritual.temple || profile.temple || "Not provided"} />
          <InfoPill label="Counsellor" value={spiritual.counsellorName || "Not provided"} />
          <InfoPill label="Counsellor Number" value={spiritual.counsellorNumber || "Not provided"} />
          <InfoPill label="Four Principles" value={spiritual.fourPrinciples || "Not provided"} />
          <InfoPill label="Rounds" value={spiritual.chantingRounds ?? profile.chantingRounds ?? "Not provided"} />
          <InfoPill label="Chanting Since" value={spiritual.chantingSince || "Not provided"} />
          <InfoPill label="Temple Attendance" value={spiritual.templeAttendance || "Not provided"} />
          <InfoPill label="Spiritual Master" value={spiritual.spiritualMasterName || "Not provided"} />
          <InfoPill label="Initiation Status" value={spiritual.initiationStatus || "Not provided"} />
          <InfoPill label="Initiated" value={spiritual.isInitiated ? "Yes" : profile.isInitiated ? "Yes" : "No"} />
        </div>

        <SectionHeading title="Partner Preferences" />
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <InfoPill
            label="Age Range"
            value={formatAgeRange(partnerPreferences.ageRange, partnerPreferences.ageMin, partnerPreferences.ageMax)}
          />
          <InfoPill label="Height" value={partnerPreferences.height || "Not provided"} />
          <InfoPill label="Weight" value={partnerPreferences.weight || "Not provided"} />
          <InfoPill label="Marital Status" value={partnerPreferences.maritalStatus || "Not provided"} />
          <InfoPill label="Mother Tongue" value={partnerPreferences.motherTongue || "Not provided"} />
          <InfoPill label="Annual Income" value={partnerPreferences.annualIncome || "Not provided"} />
          <InfoPill label="Initiation Status" value={partnerPreferences.initiationStatus || "Not provided"} />
          <InfoPill label="Disability Status" value={partnerPreferences.disabilityStatus || "Not provided"} />
          <InfoPill label="Education Level" value={partnerPreferences.educationLevel || "Not provided"} />
          <InfoPill label="Profession Area" value={partnerPreferences.professionArea || "Not provided"} />
        </div>
      </div>
    </details>
  );
}
