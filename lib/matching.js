/**
 * DevoteeMatch Compatibility Algorithm
 * Pure, transparent, spiritually-weighted scoring (0-100).
 *
 * Buckets:
 * - Spiritual Alignment      : 30 pts (Japa 12, Initiation 10, Temple 4, Guru lineage 2, Years practice 2)
 * - Devotional Service       : 10 pts (Temple attendance / service engagement)
 * - Lifestyle & Diet         : 15 pts (Prasadam standard / diet)
 * - Location & Proximity     : 20 pts (Geography)
 * - Life Compatibility       : 15 pts (Profession preference 8, Education preference 7)
 * - Age & Bio Affinity       : 10 pts (Age 7, Devotional keywords 3)
 *
 * Fields intentionally NOT scored (see AGENTS.md's "Not yet factored into
 * scoring" list vs. what actually exists in prisma/schema.prisma + lib/actions.js):
 * - Marriage expectations, family values, future goals, relocation preference:
 *   no such field (structured or free-text) exists anywhere in the schema,
 *   User.preferences JSON, or the profile-edit form today. Nothing to score.
 * - Service involvement: there is no dedicated "service" field either. The
 *   closest structured signal is questionnaire.spiritual.templeAttendance
 *   (regular/casual/occasional/rarely), used here as a proxy for the
 *   Devotional Service bucket. Free-text service mentions (e.g. "seva",
 *   "temple service") are still picked up incidentally by the existing
 *   bio-keyword match in the Demographics bucket - that is not new.
 */

import { getQuestionnaireSections } from "./profile-questionnaire";

const JAPA_STANDARD_ROUNDS = 16;

const DEVOTIONAL_KEYWORDS = [
  "kirtan",
  "book distribution",
  "book marathon",
  "deity worship",
  "preaching",
  "sravanam",
  "sadhana",
  "japa",
  "seva",
  "cooking for krishna",
  "prasadam",
  "harinam",
  "sankirtan",
  "temple service",
  "festival seva",
  "vaishnava",
];

const TEMPLE_ATTENDANCE_LEVELS = { regular: 3, casual: 2, occasional: 1, rarely: 0 };

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function toPreferences(user) {
  return (user?.preferences && typeof user.preferences === "object") ? user.preferences : {};
}

function normalizedText(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

// Reads the shared User.preferences.profileQuestionnaire shape the same way
// the Discover/Temple Review pages do, so this file never drifts out of sync
// with that JSON shape (see lib/profile-questionnaire.js).
function getSpiritualQuestionnaire(user) {
  return getQuestionnaireSections(user).spiritual;
}

function getPartnerPreferences(user) {
  return getQuestionnaireSections(user).partnerPreferences;
}

export function getAge(dob) {
  if (!dob) return 30;
  const birth = new Date(dob);
  if (isNaN(birth.getTime())) return 30;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return clamp(age, 18, 99);
}

// --- Bucket 1: Spiritual Alignment (30) ----------------------------------

function scoreJapaRounds(user1, user2) {
  const rounds1 = Number.isFinite(user1?.chantingRounds) ? user1.chantingRounds : null;
  const rounds2 = Number.isFinite(user2?.chantingRounds) ? user2.chantingRounds : null;

  if (rounds1 === null || rounds2 === null) return 6; // neutral, data missing

  if (rounds1 >= JAPA_STANDARD_ROUNDS && rounds2 >= JAPA_STANDARD_ROUNDS) return 12;

  if (rounds1 === rounds2) return 7; // same early stage, partial credit for shared stage

  const diff = Math.abs(rounds1 - rounds2);
  const proportional = 12 * (1 - diff / JAPA_STANDARD_ROUNDS);
  return clamp(Math.round(proportional), 0, 12);
}

function meetsInitiationPreference(preference, otherIsInitiated) {
  if (!preference || preference === "any") return true;
  if (preference === "initiated") return otherIsInitiated === true;
  if (preference === "aspiring") return otherIsInitiated !== true;
  return true;
}

function scoreInitiationStatus(user1, user2) {
  const pref1 = toPreferences(user1).initiatedPreference || null;
  const pref2 = toPreferences(user2).initiatedPreference || null;

  if (!pref1 && !pref2) return 5; // neutral, no stated preference either side

  const user1Satisfied = meetsInitiationPreference(pref1, user2?.isInitiated);
  const user2Satisfied = meetsInitiationPreference(pref2, user1?.isInitiated);

  if (user1Satisfied && user2Satisfied) {
    const eitherSpecific = (pref1 && pref1 !== "any") || (pref2 && pref2 !== "any");
    return eitherSpecific ? 10 : 5;
  }

  if (user1Satisfied || user2Satisfied) return 5; // one side aspiring, other open

  return 0; // hard conflict of stated criteria
}

function scoreTempleMatch(user1, user2) {
  const temple1 = normalizedText(user1?.temple);
  const temple2 = normalizedText(user2?.temple);

  if (!temple1 || !temple2) return 2; // neutral, missing data

  return temple1 === temple2 ? 4 : 0;
}

// Exact-match on the stated guru/spiritual-master name (like temple matching
// above) - a deterministic equality check, not fuzzy/NLP text comparison.
function scoreGuruLineage(user1, user2) {
  const guru1 = normalizedText(user1?.initiatingGuru) || normalizedText(getSpiritualQuestionnaire(user1).spiritualMasterName);
  const guru2 = normalizedText(user2?.initiatingGuru) || normalizedText(getSpiritualQuestionnaire(user2).spiritualMasterName);

  if (!guru1 || !guru2) return 1; // neutral, missing data

  return guru1 === guru2 ? 2 : 0;
}

function scoreYearsPractice(user1, user2) {
  const years1 = Number.isFinite(user1?.yearsPractice) ? user1.yearsPractice : null;
  const years2 = Number.isFinite(user2?.yearsPractice) ? user2.yearsPractice : null;

  if (years1 === null || years2 === null) return 1; // neutral, missing data

  const diff = Math.abs(years1 - years2);
  const proportional = 2 * (1 - diff / 15);
  return clamp(Math.round(proportional), 0, 2);
}

function scoreSpiritualAlignment(user1, user2) {
  return (
    scoreJapaRounds(user1, user2) +
    scoreInitiationStatus(user1, user2) +
    scoreTempleMatch(user1, user2) +
    scoreGuruLineage(user1, user2) +
    scoreYearsPractice(user1, user2)
  );
}

// --- Bucket 2: Devotional Service (10) -----------------------------------
// Proxy: questionnaire.spiritual.templeAttendance is the only structured
// signal today for service/engagement level - there is no dedicated
// "service involvement" field in the schema.

function scoreDevotionalService(user1, user2) {
  const max = 10;
  const attendance1 = normalizedText(getSpiritualQuestionnaire(user1).templeAttendance);
  const attendance2 = normalizedText(getSpiritualQuestionnaire(user2).templeAttendance);

  const level1 = attendance1 in TEMPLE_ATTENDANCE_LEVELS ? TEMPLE_ATTENDANCE_LEVELS[attendance1] : null;
  const level2 = attendance2 in TEMPLE_ATTENDANCE_LEVELS ? TEMPLE_ATTENDANCE_LEVELS[attendance2] : null;

  if (level1 === null || level2 === null) return 5; // neutral, data missing

  if (level1 >= 2 && level2 >= 2) return max; // both regularly engaged in temple/service life

  if (level1 === level2) return 6; // same engagement stage, partial credit

  const diff = Math.abs(level1 - level2);
  const proportional = max * (1 - diff / 3);
  return clamp(Math.round(proportional), 0, max);
}

// --- Bucket 3: Lifestyle & Diet / Prasadam Standard (15) -----------------

function dietProfile(user) {
  if (user?.isVegan === true) return "vegan";
  if (user?.isVegetarian === true) return "vegetarian";
  if (user?.isVegetarian === false) return "nonveg";
  return null;
}

function scoreLifestyleDiet(user1, user2) {
  const diet1 = dietProfile(user1);
  const diet2 = dietProfile(user2);

  if (diet1 === null || diet2 === null) return 8; // neutral, data missing

  const strict1 = diet1 !== "nonveg";
  const strict2 = diet2 !== "nonveg";

  if (!strict1 || !strict2) {
    // One side sits outside the vegetarian/vegan foundation - fundamental conflict
    // unless both share the same non-vegetarian baseline.
    return strict1 === strict2 ? 6 : 0;
  }

  return diet1 === diet2 ? 15 : 11; // exact match (both vegan/both veg) vs compatible mix
}

// --- Bucket 4: Location & Proximity (20) ---------------------------------
// Relocation-preference compatibility would slot in here too, but no such
// field exists in the schema/preferences JSON yet - this bucket is geography only.

function scoreGeography(user1, user2) {
  const loc1 = normalizedText(user1?.location || user1?.city);
  const loc2 = normalizedText(user2?.location || user2?.city);
  const country1 = normalizedText(user1?.country);
  const country2 = normalizedText(user2?.country);

  const prefs1 = toPreferences(user1);
  const prefs2 = toPreferences(user2);
  const preferredLocations1 = Array.isArray(prefs1.preferredLocations) ? prefs1.preferredLocations : [];
  const preferredLocations2 = Array.isArray(prefs2.preferredLocations) ? prefs2.preferredLocations : [];

  if (!loc1 && !loc2 && !country1 && !country2) return 10; // neutral, no data at all

  if (loc1 && loc2 && loc1 === loc2) return 20;

  const candidateMatchesPreferred1 = preferredLocations1.some((loc) => {
    const normalized = normalizedText(loc);
    return normalized && (normalized === loc2 || normalized === country2);
  });
  const candidateMatchesPreferred2 = preferredLocations2.some((loc) => {
    const normalized = normalizedText(loc);
    return normalized && (normalized === loc1 || normalized === country1);
  });
  if (candidateMatchesPreferred1 && candidateMatchesPreferred2) return 18;
  if (candidateMatchesPreferred1 || candidateMatchesPreferred2) return 12;

  if (country1 && country2 && country1 === country2) return 12;

  return 0;
}

function scoreLocationProximity(user1, user2) {
  return scoreGeography(user1, user2);
}

// --- Bucket 5: Life Compatibility (15) -----------------------------------
// Education/profession are compared against each other's *stated partner
// preference* (partnerPreferences.professionArea / educationLevel), not
// against each other's own field - so differing professions/education are
// never penalized, only unmet stated preferences reduce the bonus below max.
// Matching is a deterministic substring/equality check, not fuzzy/NLP.

function matchesStatedPreference(preferenceText, otherText) {
  if (!preferenceText || preferenceText === "any") return null; // no stated preference
  if (!otherText) return false;
  return otherText.includes(preferenceText) || preferenceText.includes(otherText);
}

function scorePreferenceCompatibility(preference1, preference2, value1, value2, max) {
  const match1 = matchesStatedPreference(preference1, value2); // does candidate meet user1's stated preference?
  const match2 = matchesStatedPreference(preference2, value1); // does user1 meet candidate's stated preference?

  const applicable = [match1, match2].filter((m) => m !== null);
  if (applicable.length === 0) return Math.round(max / 2); // neither side stated a preference - neutral baseline

  const metCount = applicable.filter(Boolean).length;
  // Baseline 50% (no penalty for differing profession/education) + up to 50% bonus for meeting stated preferences.
  return Math.round(max * (0.5 + 0.5 * (metCount / applicable.length)));
}

function scoreProfessionCompatibility(user1, user2) {
  const pref1 = normalizedText(getPartnerPreferences(user1).professionArea);
  const pref2 = normalizedText(getPartnerPreferences(user2).professionArea);
  const profession1 = normalizedText(user1?.profession);
  const profession2 = normalizedText(user2?.profession);

  return scorePreferenceCompatibility(pref1, pref2, profession1, profession2, 8);
}

function scoreEducationCompatibility(user1, user2) {
  const pref1 = normalizedText(getPartnerPreferences(user1).educationLevel);
  const pref2 = normalizedText(getPartnerPreferences(user2).educationLevel);
  const education1 = normalizedText(user1?.education);
  const education2 = normalizedText(user2?.education);

  return scorePreferenceCompatibility(pref1, pref2, education1, education2, 7);
}

function scoreLifeCompatibility(user1, user2) {
  return scoreProfessionCompatibility(user1, user2) + scoreEducationCompatibility(user1, user2);
}

// --- Bucket 6: Age Compatibility & Bio Affinity (10) ---------------------

function ageWithinRange(age, range) {
  if (!range || (range.min == null && range.max == null)) return null; // no preference stated
  const min = Number.isFinite(range.min) ? range.min : 18;
  const max = Number.isFinite(range.max) ? range.max : 99;
  if (age >= min && age <= max) return { fits: true, distance: 0 };
  const distance = age < min ? min - age : age - max;
  return { fits: false, distance };
}

function scoreAgeCompatibility(user1, user2) {
  const age1 = getAge(user1?.dob);
  const age2 = getAge(user2?.dob);

  const range1 = toPreferences(user1).ageRange;
  const range2 = toPreferences(user2).ageRange;

  const check1 = ageWithinRange(age2, range1); // does candidate fit user1's preference?
  const check2 = ageWithinRange(age1, range2); // does user1 fit candidate's preference?

  if (check1 === null && check2 === null) return 4; // neutral, no preferences stated

  const results = [check1, check2].filter(Boolean);
  if (results.every((r) => r.fits)) return 7;

  const totalDistance = results.reduce((sum, r) => sum + (r.fits ? 0 : r.distance), 0);
  return clamp(Math.round(7 - totalDistance), 0, 7);
}

function scoreBioAffinity(user1, user2) {
  const text1 = normalizedText(user1?.devotionalInterests || user1?.bio);
  const text2 = normalizedText(user2?.devotionalInterests || user2?.bio);

  if (!text1 || !text2) return 1; // neutral-low, no bio data to compare

  const matches = DEVOTIONAL_KEYWORDS.filter((keyword) => text1.includes(keyword) && text2.includes(keyword));
  return clamp(matches.length, 0, 3);
}

function scoreAgeAndBio(user1, user2) {
  return scoreAgeCompatibility(user1, user2) + scoreBioAffinity(user1, user2);
}

// --- Public API -----------------------------------------------------------

const EMPTY_BREAKDOWN = {
  spiritual: 0,
  service: 0,
  lifestyle: 0,
  location: 0,
  lifeCompatibility: 0,
  demographics: 0,
};

/**
 * Calculates a transparent 0-100 compatibility score between two devotee
 * profiles, broken down into the six weighted buckets used across the UI.
 */
export function calculateMatchScore(user1, user2) {
  if (!user1 || !user2) {
    return { score: 0, breakdown: { ...EMPTY_BREAKDOWN } };
  }

  // Same-gender pairings are outside this matrimonial platform's matching scope.
  if (user1.gender && user2.gender && user1.gender === user2.gender) {
    return { score: 0, breakdown: { ...EMPTY_BREAKDOWN } };
  }

  const spiritual = clamp(scoreSpiritualAlignment(user1, user2), 0, 30);
  const service = clamp(scoreDevotionalService(user1, user2), 0, 10);
  const lifestyle = clamp(scoreLifestyleDiet(user1, user2), 0, 15);
  const location = clamp(scoreLocationProximity(user1, user2), 0, 20);
  const lifeCompatibility = clamp(scoreLifeCompatibility(user1, user2), 0, 15);
  const demographics = clamp(scoreAgeAndBio(user1, user2), 0, 10);

  const score = clamp(Math.round(spiritual + service + lifestyle + location + lifeCompatibility + demographics), 0, 100);

  return {
    score,
    breakdown: {
      spiritual: Math.round(spiritual),
      service: Math.round(service),
      lifestyle: Math.round(lifestyle),
      location: Math.round(location),
      lifeCompatibility: Math.round(lifeCompatibility),
      demographics: Math.round(demographics),
    },
  };
}

/** Back-compat wrapper: returns just the numeric score, used across dashboard/discover pages. */
export function calculateCompatibility(currentUser, candidate) {
  return calculateMatchScore(currentUser, candidate).score;
}

/** Back-compat wrapper: returns { score, reasons[] }, used on the profile detail page. */
export function getCompatibilityBreakdown(currentUser, candidate) {
  const { score, breakdown } = calculateMatchScore(currentUser, candidate);

  const candidateReasons = [
    { value: breakdown.spiritual, threshold: 22, label: `+${breakdown.spiritual} Spiritual alignment (japa, initiation & guru lineage)` },
    { value: breakdown.service, threshold: 7, label: `+${breakdown.service} Shared devotional service engagement` },
    { value: breakdown.lifestyle, threshold: 11, label: `+${breakdown.lifestyle} Shared prasadam/diet standard` },
    { value: breakdown.location, threshold: 14, label: `+${breakdown.location} Temple & geographic proximity` },
    { value: breakdown.lifeCompatibility, threshold: 11, label: `+${breakdown.lifeCompatibility} Education & profession compatibility` },
    { value: breakdown.demographics, threshold: 7, label: `+${breakdown.demographics} Age & devotional interest match` },
  ];

  const reasons = candidateReasons
    .filter((r) => r.value >= r.threshold)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3)
    .map((r) => r.label);

  if (reasons.length === 0) reasons.push("+10 Shared devotional values");

  return { score, reasons };
}
