// Partner-preference filters for Discover.
//
// Each filter has a priority:
//   - "must"      → candidates who don't match (or haven't filled the detail) are hidden
//   - "preferred" → nobody is hidden; candidates meeting more preferences rank higher
//   - "none"      → ignored
//
// Filters are saved at User.preferences.partnerPreferences.filters and edited from
// both Discover and the profile's Partner Preferences section (same form fields,
// parsed by parsePartnerFiltersFromFormData). The older flat partner-preference
// fields (ageMin, height, maritalStatus, ...) are kept in sync via
// legacyPartnerPreferenceFields so PDFs and the Temple Review view keep working.
//
// Pure functions only — safe to import from server and client code.

export const PRIORITIES = {
  MUST: "must",
  PREFERRED: "preferred",
  NONE: "none",
};

export const PRIORITY_OPTIONS = [
  { value: PRIORITIES.MUST, label: "Must match" },
  { value: PRIORITIES.PREFERRED, label: "Preferred" },
  { value: PRIORITIES.NONE, label: "No preference" },
];

const PRIORITY_VALUES = PRIORITY_OPTIONS.map((o) => o.value);

export const MARITAL_STATUS_OPTIONS = [
  { value: "unmarried", label: "Never married" },
  { value: "married", label: "Married" },
  { value: "divorced", label: "Divorced" },
  { value: "widow_widower", label: "Widow / Widower" },
];

// "Married" isn't a sensible partner preference on a matrimonial site.
export const PARTNER_MARITAL_STATUS_OPTIONS = MARITAL_STATUS_OPTIONS.filter((o) => o.value !== "married");

// Profiles store the label (human-readable everywhere it's displayed);
// filters store the value.
export const DIET_OPTIONS = [
  { value: "veg_no_onion_garlic", label: "Vegetarian — avoids egg, onion and garlic" },
  { value: "veg_no_egg", label: "Vegetarian — no egg" },
  { value: "vegan", label: "Vegan" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "non_vegetarian", label: "Non-vegetarian" },
];

export const MOTHER_TONGUE_OPTIONS = [
  "Hindi", "Bengali", "Marathi", "Gujarati", "Tamil", "Telugu", "Kannada",
  "Malayalam", "Odia", "Punjabi", "Assamese", "Bhojpuri", "Maithili",
  "Rajasthani", "Haryanvi", "Konkani", "Sindhi", "Urdu", "Nepali",
  "Sanskrit", "English", "Russian", "Other",
].map((label) => ({ value: label.toLowerCase(), label }));

const MOTHER_TONGUE_ALIASES = {
  oriya: "odia",
  bangla: "bengali",
  marwari: "rajasthani",
  punjaabi: "punjabi",
};

export const INITIATION_OPTIONS = [
  { value: "not_yet", label: "Not yet initiated" },
  { value: "aspiring", label: "Aspiring" },
  { value: "first", label: "First initiation" },
  { value: "second", label: "Second initiation" },
];

export const MIN_COMPATIBILITY_OPTIONS = [0, 30, 40, 50, 60, 70, 80, 90].map((n) => ({
  value: String(n),
  label: n === 0 ? "Any" : `${n}% or more`,
}));

// Heights in inches, 4'0" to 7'0".
export const MIN_HEIGHT_IN = 48;
export const MAX_HEIGHT_IN = 84;

export function formatHeight(inches) {
  const feet = Math.floor(inches / 12);
  const rest = inches % 12;
  return `${feet}'${rest}"`;
}

export const HEIGHT_OPTIONS = Array.from(
  { length: MAX_HEIGHT_IN - MIN_HEIGHT_IN + 1 },
  (_, i) => {
    const inches = MIN_HEIGHT_IN + i;
    return { value: String(inches), label: `${formatHeight(inches)} (${Math.round(inches * 2.54)} cm)` };
  }
);

// --- Normalizers for free-text profile values --------------------------------

/** Parse "5'6\"", "5 ft 6 in", "5.6", "168 cm", "168" into whole inches, or null. */
export function parseHeightInches(text) {
  if (text === null || text === undefined) return null;
  const s = String(text).trim().toLowerCase();
  if (!s) return null;

  const cm = s.match(/(\d{3}(?:\.\d+)?)\s*(?:cm)?/);
  const feetInches = s.match(/(\d)\s*(?:'|ft|feet|foot)\s*(\d{1,2})?/);

  let inches = null;
  if (feetInches) {
    inches = Number(feetInches[1]) * 12 + Number(feetInches[2] || 0);
  } else if (/^\d\.\d{1,2}$/.test(s)) {
    // "5.6" is commonly typed to mean 5'6".
    const [ft, inch] = s.split(".");
    inches = Number(ft) * 12 + Number(inch);
  } else if (cm) {
    inches = Math.round(Number(cm[1]) / 2.54);
  }

  if (inches === null || inches < 36 || inches > 96) return null;
  return inches;
}

export function normalizeMaritalStatus(value) {
  if (!value) return null;
  const s = String(value).trim().toLowerCase();
  if (s === "single" || s === "never married" || s === "unmarried") return "unmarried";
  if (s.startsWith("widow")) return "widow_widower";
  const match = MARITAL_STATUS_OPTIONS.find((o) => o.value === s || o.label.toLowerCase() === s);
  return match ? match.value : null;
}

export function normalizeDiet(value) {
  if (!value) return null;
  const s = String(value).trim().toLowerCase();
  const exact = DIET_OPTIONS.find((o) => o.value === s || o.label.toLowerCase() === s);
  if (exact) return exact.value;
  if (/non[\s-]?veg/.test(s)) return "non_vegetarian";
  if (/vegan/.test(s)) return "vegan";
  if (/egg[ei]tarian/.test(s)) return "eggetarian";
  if (/onion|garlic|sattvi?c|satvi?k|prasad/.test(s)) return "veg_no_onion_garlic";
  if (/veg/.test(s)) return "veg_no_egg";
  return null;
}

export function normalizeMotherTongue(value) {
  if (!value) return null;
  // "Hindi / English" → first language listed.
  const first = String(value).trim().toLowerCase().split(/[,/&;]|\band\b/)[0].trim();
  if (!first) return null;
  const aliased = MOTHER_TONGUE_ALIASES[first] || first;
  const match = MOTHER_TONGUE_OPTIONS.find((o) => o.value === aliased);
  return match ? match.value : null;
}

export function normalizeInitiationStatus(value) {
  if (!value) return null;
  const s = String(value).trim().toLowerCase();
  return INITIATION_OPTIONS.some((o) => o.value === s) ? s : null;
}

export function dietLabel(value) {
  return DIET_OPTIONS.find((o) => o.value === value)?.label || "";
}

export function motherTongueLabel(value) {
  return MOTHER_TONGUE_OPTIONS.find((o) => o.value === value)?.label || "";
}

// --- Filter shape ------------------------------------------------------------

export function emptyPartnerFilters() {
  return {
    age: { min: null, max: null, priority: PRIORITIES.NONE },
    height: { min: null, max: null, priority: PRIORITIES.NONE },
    maritalStatus: { values: [], priority: PRIORITIES.NONE },
    diet: { values: [], priority: PRIORITIES.NONE },
    motherTongue: { values: [], priority: PRIORITIES.NONE },
    education: { keywords: "", priority: PRIORITIES.NONE },
    community: { keywords: "", priority: PRIORITIES.NONE },
    gotra: { priority: PRIORITIES.NONE },
    initiation: { values: [], priority: PRIORITIES.NONE },
    minCompatibility: 0,
  };
}

function cleanPriority(value) {
  return PRIORITY_VALUES.includes(value) ? value : PRIORITIES.NONE;
}

function cleanInt(value, min, max) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function cleanValues(values, options) {
  const allowed = new Set(options.map((o) => o.value));
  const list = Array.isArray(values) ? values : [];
  return [...new Set(list.map((v) => String(v)).filter((v) => allowed.has(v)))];
}

function cleanKeywords(value) {
  if (typeof value !== "string") return "";
  return value.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 200);
}

function orderedRange(min, max) {
  if (min !== null && max !== null && min > max) return [max, min];
  return [min, max];
}

/** Validate/normalize a stored or submitted filters object. */
export function normalizePartnerFilters(raw) {
  const f = raw && typeof raw === "object" ? raw : {};
  const [ageMin, ageMax] = orderedRange(cleanInt(f.age?.min, 18, 99), cleanInt(f.age?.max, 18, 99));
  const [heightMin, heightMax] = orderedRange(
    cleanInt(f.height?.min, MIN_HEIGHT_IN, MAX_HEIGHT_IN),
    cleanInt(f.height?.max, MIN_HEIGHT_IN, MAX_HEIGHT_IN)
  );

  return {
    age: { min: ageMin, max: ageMax, priority: cleanPriority(f.age?.priority) },
    height: { min: heightMin, max: heightMax, priority: cleanPriority(f.height?.priority) },
    maritalStatus: {
      values: cleanValues(f.maritalStatus?.values, PARTNER_MARITAL_STATUS_OPTIONS),
      priority: cleanPriority(f.maritalStatus?.priority),
    },
    diet: { values: cleanValues(f.diet?.values, DIET_OPTIONS), priority: cleanPriority(f.diet?.priority) },
    motherTongue: {
      values: cleanValues(f.motherTongue?.values, MOTHER_TONGUE_OPTIONS),
      priority: cleanPriority(f.motherTongue?.priority),
    },
    education: { keywords: cleanKeywords(f.education?.keywords), priority: cleanPriority(f.education?.priority) },
    community: { keywords: cleanKeywords(f.community?.keywords), priority: cleanPriority(f.community?.priority) },
    gotra: { priority: cleanPriority(f.gotra?.priority) },
    initiation: {
      values: cleanValues(f.initiation?.values, INITIATION_OPTIONS),
      priority: cleanPriority(f.initiation?.priority),
    },
    minCompatibility: cleanInt(f.minCompatibility, 0, 100) ?? 0,
  };
}

/**
 * Read a user's saved filters. Users who saved partner preferences before
 * filters existed get them derived from the older flat fields as "Preferred".
 */
export function getPartnerFilters(preferences) {
  const partnerPreferences = preferences?.partnerPreferences || {};
  if (partnerPreferences.filters) {
    return normalizePartnerFilters(partnerPreferences.filters);
  }

  const derived = emptyPartnerFilters();
  const pref = (hasValue) => (hasValue ? PRIORITIES.PREFERRED : PRIORITIES.NONE);

  const ageMin = partnerPreferences.ageMin ?? preferences?.ageRange?.min ?? null;
  const ageMax = partnerPreferences.ageMax ?? preferences?.ageRange?.max ?? null;
  derived.age = { min: ageMin, max: ageMax, priority: pref(ageMin || ageMax) };

  if (partnerPreferences.height) {
    const [lo, hi] = String(partnerPreferences.height).split(/\s*(?:-|–|to)\s*/);
    const min = parseHeightInches(lo);
    const max = parseHeightInches(hi);
    derived.height = { min, max, priority: pref(min || max) };
  }

  const marital = normalizeMaritalStatus(partnerPreferences.maritalStatus);
  if (marital) derived.maritalStatus = { values: [marital], priority: PRIORITIES.PREFERRED };

  const tongue = normalizeMotherTongue(partnerPreferences.motherTongue);
  if (tongue) derived.motherTongue = { values: [tongue], priority: PRIORITIES.PREFERRED };

  const initiation = normalizeInitiationStatus(partnerPreferences.initiationStatus);
  if (initiation) derived.initiation = { values: [initiation], priority: PRIORITIES.PREFERRED };

  if (partnerPreferences.educationLevel) {
    derived.education = { keywords: partnerPreferences.educationLevel, priority: PRIORITIES.PREFERRED };
  }

  return normalizePartnerFilters(derived);
}

/** Parse the shared PartnerFilterFields form inputs (all prefixed "pf_"). */
export function parsePartnerFiltersFromFormData(formData) {
  const str = (name) => {
    const v = formData.get(name);
    return typeof v === "string" ? v : "";
  };
  const all = (name) => formData.getAll(name).filter((v) => typeof v === "string");

  return normalizePartnerFilters({
    age: { min: str("pf_age_min"), max: str("pf_age_max"), priority: str("pf_age_priority") },
    height: { min: str("pf_height_min"), max: str("pf_height_max"), priority: str("pf_height_priority") },
    maritalStatus: { values: all("pf_marital"), priority: str("pf_marital_priority") },
    diet: { values: all("pf_diet"), priority: str("pf_diet_priority") },
    motherTongue: { values: all("pf_tongue"), priority: str("pf_tongue_priority") },
    education: { keywords: str("pf_education"), priority: str("pf_education_priority") },
    community: { keywords: str("pf_community"), priority: str("pf_community_priority") },
    gotra: { priority: str("pf_gotra_priority") },
    initiation: { values: all("pf_initiation"), priority: str("pf_initiation_priority") },
    minCompatibility: str("pf_min_compat"),
  });
}

/** Flat partner-preference fields shown by the PDF and Temple Review views. */
export function legacyPartnerPreferenceFields(filters) {
  const heightParts = [filters.height.min, filters.height.max].filter((v) => v !== null).map(formatHeight);
  const maritalLabels = filters.maritalStatus.values
    .map((v) => MARITAL_STATUS_OPTIONS.find((o) => o.value === v)?.label)
    .filter(Boolean);

  return {
    ageMin: filters.age.min ?? undefined,
    ageMax: filters.age.max ?? undefined,
    height: heightParts.join(" - "),
    maritalStatus: maritalLabels.join(", "),
    motherTongue: filters.motherTongue.values.map(motherTongueLabel).filter(Boolean).join(", "),
    educationLevel: filters.education.keywords,
    // Older single-choice field: first selected, or "any" when none.
    initiationStatus: filters.initiation.values[0] || "any",
  };
}

/**
 * Return a copy of a user's preferences JSON with new filters merged in and
 * the flat legacy partner-preference fields kept in sync.
 */
export function mergePartnerFiltersIntoPreferences(existingPreferences, filters) {
  const prefs = existingPreferences && typeof existingPreferences === "object"
    ? JSON.parse(JSON.stringify(existingPreferences))
    : {};
  const legacy = legacyPartnerPreferenceFields(filters);

  prefs.partnerPreferences = {
    ...(prefs.partnerPreferences || {}),
    ...legacy,
    filters,
  };
  if (legacy.ageMin === undefined) delete prefs.partnerPreferences.ageMin;
  if (legacy.ageMax === undefined) delete prefs.partnerPreferences.ageMax;

  if (legacy.ageMin !== undefined || legacy.ageMax !== undefined) {
    prefs.ageRange = { min: legacy.ageMin ?? null, max: legacy.ageMax ?? null };
  } else {
    delete prefs.ageRange;
  }
  return prefs;
}

// --- Evaluation --------------------------------------------------------------

function getQuestionnaire(user) {
  const prefs = user?.preferences && typeof user.preferences === "object" ? user.preferences : {};
  return prefs.profileQuestionnaire || {};
}

function getAgeYears(dob) {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age;
}

function splitKeywords(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[,;/]/)
    .map((k) => k.trim())
    .filter(Boolean);
}

/** The filterable attributes of a profile, normalized from whatever was stored. */
export function getFilterableAttributes(user) {
  const q = getQuestionnaire(user);
  const educationText = [
    user?.education,
    ...(Array.isArray(q.education) ? q.education.map((row) => row?.degree) : []),
  ].filter(Boolean).join(" ").toLowerCase();

  let diet = normalizeDiet(q.hobbies?.diet);
  if (!diet && user?.isVegan) diet = "vegan";

  const gotra = String(q.socialAstro?.gotra || "").trim().toLowerCase();

  // Fall back to the simple initiated checkbox when the detailed status is blank.
  const initiation = normalizeInitiationStatus(q.spiritual?.initiationStatus)
    || (user?.isInitiated ? "first" : "not_yet");

  return {
    age: getAgeYears(user?.dob),
    heightInches: parseHeightInches(user?.height || q.physical?.height),
    maritalStatus: normalizeMaritalStatus(user?.maritalStatus),
    diet,
    motherTongue: normalizeMotherTongue(q.basic?.motherTongue),
    educationText,
    communityText: String(q.socialAstro?.caste || "").trim().toLowerCase(),
    gotra: gotra || null,
    initiation,
  };
}

function inRange(value, min, max) {
  if (value === null) return false;
  if (min !== null && value < min) return false;
  if (max !== null && value > max) return false;
  return true;
}

function matchesKeywords(text, keywords) {
  if (!text) return false;
  return splitKeywords(keywords).some((k) => text.includes(k));
}

/**
 * Which filters are switched on (priority set AND a value chosen).
 * Returns [{ key, priority, test(candidateAttrs) → bool }].
 */
function activeChecks(filters, viewerAttrs) {
  const checks = [];
  const add = (key, priority, hasValue, test) => {
    if (priority !== PRIORITIES.NONE && hasValue) checks.push({ key, priority, test });
  };

  const f = filters;
  add("age", f.age.priority, f.age.min !== null || f.age.max !== null,
    (c) => inRange(c.age, f.age.min, f.age.max));
  add("height", f.height.priority, f.height.min !== null || f.height.max !== null,
    (c) => inRange(c.heightInches, f.height.min, f.height.max));
  add("maritalStatus", f.maritalStatus.priority, f.maritalStatus.values.length > 0,
    (c) => f.maritalStatus.values.includes(c.maritalStatus));
  add("diet", f.diet.priority, f.diet.values.length > 0,
    (c) => f.diet.values.includes(c.diet));
  add("motherTongue", f.motherTongue.priority, f.motherTongue.values.length > 0,
    (c) => f.motherTongue.values.includes(c.motherTongue));
  add("education", f.education.priority, splitKeywords(f.education.keywords).length > 0,
    (c) => matchesKeywords(c.educationText, f.education.keywords));
  add("community", f.community.priority, splitKeywords(f.community.keywords).length > 0,
    (c) => matchesKeywords(c.communityText, f.community.keywords));
  add("initiation", f.initiation.priority, f.initiation.values.length > 0,
    (c) => f.initiation.values.includes(c.initiation));
  // "Different gotra" only makes sense once the viewer has entered their own gotra.
  add("gotra", f.gotra.priority, Boolean(viewerAttrs.gotra),
    (c) => Boolean(c.gotra) && c.gotra !== viewerAttrs.gotra);

  return checks;
}

/** Number of filters currently switched on (for the "N active" summary). */
export function countActiveFilters(filters, viewer) {
  return activeChecks(filters, getFilterableAttributes(viewer)).length + (filters.minCompatibility > 0 ? 1 : 0);
}

/**
 * Prepare an evaluator for one viewer. Returned function takes a candidate user
 * and returns { excluded, preferredMet, preferredTotal }.
 * "Must match" also hides candidates who haven't filled in that detail.
 */
export function createPartnerFilterEvaluator(filters, viewer) {
  const checks = activeChecks(filters, getFilterableAttributes(viewer));
  const preferredTotal = checks.filter((c) => c.priority === PRIORITIES.PREFERRED).length;

  return (candidate) => {
    const attrs = getFilterableAttributes(candidate);
    let preferredMet = 0;
    for (const check of checks) {
      const ok = check.test(attrs);
      if (check.priority === PRIORITIES.MUST && !ok) {
        return { excluded: true, preferredMet: 0, preferredTotal };
      }
      if (check.priority === PRIORITIES.PREFERRED && ok) preferredMet += 1;
    }
    return { excluded: false, preferredMet, preferredTotal };
  };
}
