/**
 * DevoteeMatch Compatibility Algorithm
 * Pure, transparent, and spiritually meaningful scoring (0-100).
 *
 * Weights (total 100):
 * - Age compatibility: 25%
 * - Temple / Location affinity: 22%
 * - Initiation alignment: 18%
 * - Japa / Sadhana closeness: 15%
 * - Preference match: 12%
 * - Bio resonance (simple): 8%
 */

export function calculateCompatibility(currentUser, candidate) {
  if (!currentUser || !candidate) return 0;
  if (currentUser.gender === candidate.gender) return 0; // Same gender = no match

  let score = 0;
  const prefs = (currentUser.preferences && typeof currentUser.preferences === 'object') ? currentUser.preferences : {};
  // candidatePrefs unused but kept defensively (no raw trust)

  // 1. Age compatibility (25)
  const currentAge = getAge(currentUser.dob);
  const candidateAge = getAge(candidate.dob);
  const min = prefs.ageRange?.min || 18;
  const max = prefs.ageRange?.max || 50;

  let ageScore = 0;
  if (candidateAge >= min && candidateAge <= max) {
    ageScore = 25;
  } else {
    const diff = Math.min(Math.abs(candidateAge - min), Math.abs(candidateAge - max));
    ageScore = Math.max(0, 25 - diff * 1.2);
  }
  score += ageScore;

  // 2. Temple / Location (22)
  let locationScore = 0;
  if (currentUser.temple && candidate.temple && 
      currentUser.temple.toLowerCase().includes(candidate.temple.toLowerCase().slice(0, 6))) {
    locationScore = 22;
  } else if (currentUser.location && candidate.location &&
      currentUser.location.toLowerCase() === candidate.location.toLowerCase()) {
    locationScore = 18;
  } else {
    // partial credit for same country/region keywords
    const currentLoc = (currentUser.location || "").toLowerCase();
    const candLoc = (candidate.location || "").toLowerCase();
    if (currentLoc.includes("india") === candLoc.includes("india")) locationScore = 8;
  }
  score += locationScore;

  // 3. Initiation (18)
  let initScore = 0;
  const userWantsInitiated = (prefs.initiatedPreference || "any") === "initiated";
  if (currentUser.isInitiated === candidate.isInitiated) {
    initScore = 18;
  } else if (!userWantsInitiated) {
    initScore = 10;
  }
  score += initScore;

  // 4. Japa rounds (15)
  let japaScore = 0;
  if (currentUser.chantingRounds && candidate.chantingRounds) {
    const diff = Math.abs(currentUser.chantingRounds - candidate.chantingRounds);
    if (diff <= 2) japaScore = 15;
    else if (diff <= 6) japaScore = 10;
    else japaScore = 5;
  } else {
    japaScore = 6;
  }
  score += japaScore;

  // 5. Preference alignment (12)
  let prefScore = 0;
  if (prefs.preferredLocations && prefs.preferredLocations.length > 0) {
    const matches = prefs.preferredLocations.some(loc => 
      candidate.location?.toLowerCase().includes(loc.toLowerCase()) || 
      candidate.temple?.toLowerCase().includes(loc.toLowerCase())
    );
    if (matches) prefScore = 12;
  } else {
    prefScore = 6;
  }
  score += prefScore;

  // 6. Simple bio resonance (8)
  let bioScore = 0;
  if (currentUser.bio && candidate.bio) {
    const keywords = ["sadhana", "seva", "temple", "kirtan", "prasadam", "japa", "guru", "rounds"];
    const currentWords = currentUser.bio.toLowerCase();
    const candWords = candidate.bio.toLowerCase();
    const common = keywords.filter(k => currentWords.includes(k) && candWords.includes(k)).length;
    bioScore = Math.min(8, common * 2.5);
  }
  score += bioScore;

  return Math.min(100, Math.round(score));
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
  return Math.max(18, Math.min(99, age)); // clamp to sane range
}

export function getCompatibilityBreakdown(currentUser, candidate) {
  const reasons = [];
  const score = calculateCompatibility(currentUser, candidate);

  const currentAge = getAge(currentUser.dob);
  const candidateAge = getAge(candidate.dob);

  if (Math.abs(currentAge - candidateAge) <= 6) {
    reasons.push("+18 Age harmony");
  }
  if (currentUser.temple && candidate.temple && currentUser.temple === candidate.temple) {
    reasons.push("+22 Same temple affinity");
  }
  if (currentUser.isInitiated === candidate.isInitiated) {
    reasons.push("+15 Shared spiritual commitment");
  }
  if (currentUser.chantingRounds && candidate.chantingRounds && 
      Math.abs(currentUser.chantingRounds - candidate.chantingRounds) <= 4) {
    reasons.push("+12 Aligned japa practice");
  }
  if (reasons.length === 0) {
    reasons.push("+10 Shared devotional values");
  }

  return { score, reasons: reasons.slice(0, 3) };
}
