/**
 * DevoteeMatch Compatibility Algorithm
 * Pure, transparent, spiritually-weighted scoring (0-100).
 *
 * Buckets:
 * - Spiritual Alignment      : 40 pts (Japa 20, Initiation 20)
 * - Lifestyle & Diet         : 20 pts (Prasadam standard / diet)
 * - Location & Proximity     : 25 pts (Temple/base 15, Geography 10)
 * - Age & Bio Affinity       : 15 pts (Age 10, Devotional keywords 5)
 */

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

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function toPreferences(user) {
  return (user?.preferences && typeof user.preferences === "object") ? user.preferences : {};
}

function normalizedText(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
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

// --- Bucket 1: Spiritual Alignment (40) ---------------------------------

function scoreJapaRounds(user1, user2) {
  const rounds1 = Number.isFinite(user1?.chantingRounds) ? user1.chantingRounds : null;
  const rounds2 = Number.isFinite(user2?.chantingRounds) ? user2.chantingRounds : null;

  if (rounds1 === null || rounds2 === null) return 10; // neutral, data missing

  if (rounds1 >= JAPA_STANDARD_ROUNDS && rounds2 >= JAPA_STANDARD_ROUNDS) return 20;

  if (rounds1 === rounds2) return 12; // same early stage, partial credit for shared stage

  const diff = Math.abs(rounds1 - rounds2);
  const proportional = 20 * (1 - diff / JAPA_STANDARD_ROUNDS);
  return clamp(Math.round(proportional), 0, 20);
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

  if (!pref1 && !pref2) return 10; // neutral, no stated preference either side

  const user1Satisfied = meetsInitiationPreference(pref1, user2?.isInitiated);
  const user2Satisfied = meetsInitiationPreference(pref2, user1?.isInitiated);

  if (user1Satisfied && user2Satisfied) {
    const eitherSpecific = (pref1 && pref1 !== "any") || (pref2 && pref2 !== "any");
    return eitherSpecific ? 20 : 10;
  }

  if (user1Satisfied || user2Satisfied) return 10; // one side aspiring, other open

  return 0; // hard conflict of stated criteria
}

function scoreSpiritualAlignment(user1, user2) {
  return scoreJapaRounds(user1, user2) + scoreInitiationStatus(user1, user2);
}

// --- Bucket 2: Lifestyle & Diet / Prasadam Standard (20) ----------------

function dietProfile(user) {
  if (user?.isVegan === true) return "vegan";
  if (user?.isVegetarian === true) return "vegetarian";
  if (user?.isVegetarian === false) return "nonveg";
  return null;
}

function scoreLifestyleDiet(user1, user2) {
  const diet1 = dietProfile(user1);
  const diet2 = dietProfile(user2);

  if (diet1 === null || diet2 === null) return 10; // neutral, data missing

  const strict1 = diet1 !== "nonveg";
  const strict2 = diet2 !== "nonveg";

  if (!strict1 || !strict2) {
    // One side sits outside the vegetarian/vegan foundation - fundamental conflict
    // unless both share the same non-vegetarian baseline.
    return strict1 === strict2 ? 8 : 0;
  }

  return diet1 === diet2 ? 20 : 15; // exact match (both vegan/both veg) vs compatible mix
}

// --- Bucket 3: Location & Proximity (25) --------------------------------

function scoreTempleBase(user1, user2) {
  const temple1 = normalizedText(user1?.temple);
  const temple2 = normalizedText(user2?.temple);

  if (!temple1 || !temple2) return 7; // neutral, missing data

  if (temple1 === temple2) return 15;

  const country1 = normalizedText(user1?.country);
  const country2 = normalizedText(user2?.country);
  if (country1 && country2 && country1 === country2) return 10; // same region/state proxy

  return 0;
}

function scoreGeography(user1, user2) {
  const loc1 = normalizedText(user1?.location || user1?.city);
  const loc2 = normalizedText(user2?.location || user2?.city);
  const country1 = normalizedText(user1?.country);
  const country2 = normalizedText(user2?.country);

  const prefs1 = toPreferences(user1);
  const prefs2 = toPreferences(user2);
  const preferredLocations1 = Array.isArray(prefs1.preferredLocations) ? prefs1.preferredLocations : [];
  const preferredLocations2 = Array.isArray(prefs2.preferredLocations) ? prefs2.preferredLocations : [];

  if (!loc1 && !loc2 && !country1 && !country2) return 5; // neutral, no data at all

  if (loc1 && loc2 && loc1 === loc2) return 10;

  const candidateMatchesPreferred1 = preferredLocations1.some((loc) => {
    const normalized = normalizedText(loc);
    return normalized && (normalized === loc2 || normalized === country2);
  });
  const candidateMatchesPreferred2 = preferredLocations2.some((loc) => {
    const normalized = normalizedText(loc);
    return normalized && (normalized === loc1 || normalized === country1);
  });
  if (candidateMatchesPreferred1 && candidateMatchesPreferred2) return 9;
  if (candidateMatchesPreferred1 || candidateMatchesPreferred2) return 6;

  if (country1 && country2 && country1 === country2) return 6;

  return 0;
}

function scoreLocationProximity(user1, user2) {
  return scoreTempleBase(user1, user2) + scoreGeography(user1, user2);
}

// --- Bucket 4: Age Compatibility & Bio Affinity (15) ---------------------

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

  if (check1 === null && check2 === null) return 6; // neutral, no preferences stated

  const results = [check1, check2].filter(Boolean);
  if (results.every((r) => r.fits)) return 10;

  const totalDistance = results.reduce((sum, r) => sum + (r.fits ? 0 : r.distance), 0);
  const penalty = totalDistance * 1.5;
  return clamp(Math.round(10 - penalty), 0, 10);
}

function scoreBioAffinity(user1, user2) {
  const text1 = normalizedText(user1?.devotionalInterests || user1?.bio);
  const text2 = normalizedText(user2?.devotionalInterests || user2?.bio);

  if (!text1 || !text2) return 2; // neutral-low, no bio data to compare

  const matches = DEVOTIONAL_KEYWORDS.filter((keyword) => text1.includes(keyword) && text2.includes(keyword));
  return clamp(matches.length, 0, 5);
}

function scoreAgeAndBio(user1, user2) {
  return scoreAgeCompatibility(user1, user2) + scoreBioAffinity(user1, user2);
}

// --- Public API -----------------------------------------------------------

/**
 * Calculates a transparent 0-100 compatibility score between two devotee
 * profiles, broken down into the four weighted buckets used across the UI.
 */
export function calculateMatchScore(user1, user2) {
  if (!user1 || !user2) {
    return { score: 0, breakdown: { spiritual: 0, lifestyle: 0, location: 0, demographics: 0 } };
  }

  // Same-gender pairings are outside this matrimonial platform's matching scope.
  if (user1.gender && user2.gender && user1.gender === user2.gender) {
    return { score: 0, breakdown: { spiritual: 0, lifestyle: 0, location: 0, demographics: 0 } };
  }

  const spiritual = clamp(scoreSpiritualAlignment(user1, user2), 0, 40);
  const lifestyle = clamp(scoreLifestyleDiet(user1, user2), 0, 20);
  const location = clamp(scoreLocationProximity(user1, user2), 0, 25);
  const demographics = clamp(scoreAgeAndBio(user1, user2), 0, 15);

  const score = clamp(Math.round(spiritual + lifestyle + location + demographics), 0, 100);

  return {
    score,
    breakdown: {
      spiritual: Math.round(spiritual),
      lifestyle: Math.round(lifestyle),
      location: Math.round(location),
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
  const reasons = [];

  if (breakdown.spiritual >= 30) reasons.push(`+${breakdown.spiritual} Spiritual alignment (japa & initiation)`);
  if (breakdown.lifestyle >= 15) reasons.push(`+${breakdown.lifestyle} Shared prasadam/diet standard`);
  if (breakdown.location >= 15) reasons.push(`+${breakdown.location} Temple & geographic proximity`);
  if (breakdown.demographics >= 10) reasons.push(`+${breakdown.demographics} Age & devotional interest match`);

  if (reasons.length === 0) reasons.push("+10 Shared devotional values");

  return { score, reasons: reasons.slice(0, 3) };
}
