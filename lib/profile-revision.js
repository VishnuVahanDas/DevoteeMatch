// Profile change review ("re-verification") helpers.
//
// Once a profile is temple verified, the live User columns always hold the
// temple-approved values — that is what Discover, matching, the PDF and every
// other public read use. Edits to reviewed fields are stored as a pending
// ProfileRevision instead, and only copied onto the User when a temple admin
// approves them. Partner preferences/filters are the user's own search settings,
// not public profile content, so they are never held for review.
//
// Pure functions only (no Prisma / no server-only imports) so pages, server
// actions and tests can all share them.

// User columns that updateProfile() can change and that need re-approval.
export const REVIEWED_USER_FIELDS = Object.freeze([
  "name",
  "spiritualName",
  "maritalStatus",
  "bio",
  "education",
  "profession",
  "country",
  "city",
  "location",
  "height",
  "temple",
  "chantingRounds",
  "isInitiated",
  "dikshaYear",
  "yearsPractice",
  "sadhanaDetails",
]);

const FIELD_LABELS = {
  name: "Name",
  spiritualName: "Spiritual name",
  maritalStatus: "Marital status",
  bio: "About me",
  education: "Education",
  profession: "Profession",
  country: "Country",
  city: "City",
  location: "Location",
  height: "Height",
  temple: "Temple",
  chantingRounds: "Chanting rounds",
  isInitiated: "Initiated",
  dikshaYear: "Diksha year",
  yearsPractice: "Years in devotional practice",
  sadhanaDetails: "Sadhana details",
};

const QUESTIONNAIRE_SECTION_LABELS = {
  basic: "Basic",
  contactPerson: "Contact person",
  location: "Location",
  education: "Education history",
  career: "Career history",
  physical: "Physical",
  hobbies: "Hobbies",
  family: "Family",
  socialAstro: "Social & astrological",
  spiritual: "Spiritual",
};

const QUESTIONNAIRE_KEY_LABELS = {
  motherTongue: "Mother tongue",
  surname: "Surname",
  name: "Name",
  email: "Email",
  phone: "Phone",
  visibility: "Visibility",
  country: "Country",
  city: "City",
  state: "State",
  pincode: "Pincode",
  height: "Height",
  weight: "Weight",
  complexion: "Complexion",
  disability: "Disability",
  music: "Music",
  dance: "Dance",
  movie: "Movies",
  interest: "General interests",
  books: "Books",
  tvShow: "TV shows",
  fitnessActivity: "Fitness activity",
  dressStyle: "Dress style",
  sports: "Sports",
  drink: "Drink",
  smoke: "Smoke",
  diet: "Diet",
  fatherName: "Father name",
  fatherOccupation: "Father occupation",
  motherName: "Mother name",
  motherOccupation: "Mother occupation",
  brothers: "Brothers",
  sisters: "Sisters",
  gotra: "Gotra",
  caste: "Community / caste",
  birthTime: "Birth time",
  birthCountry: "Birth country",
  birthState: "Birth state",
  birthCity: "Birth city",
  birthDate: "Birth date",
  manglikStatus: "Manglik status",
  temple: "Temple",
  counsellorName: "Counsellor name",
  counsellorNumber: "Counsellor number",
  fourPrinciples: "Four principles",
  chantingRounds: "Chanting rounds",
  chantingSince: "Chanting since",
  templeAttendance: "Temple attendance",
  spiritualMasterName: "Spiritual master",
  initiationStatus: "Initiation status",
  isInitiated: "Initiated",
};

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// JSON.stringify with sorted object keys, so two equal objects built in a
// different key order compare equal.
function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isPlainObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .filter((key) => value[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

function isSameValue(a, b) {
  return stableStringify(normalizeEmpty(a)) === stableStringify(normalizeEmpty(b));
}

// Treat "", null, undefined, [] and {} (at any depth) as the same "empty" value
// when comparing — updateProfile() compacts the questionnaire before saving, but
// older rows (e.g. from signup) may still carry empty strings.
function normalizeEmpty(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value.trim() === "" ? null : value;
  if (Array.isArray(value)) {
    const items = value.map(normalizeEmpty).filter((item) => item !== null);
    return items.length ? items : null;
  }
  if (isPlainObject(value)) {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      const normalized = normalizeEmpty(item);
      if (normalized !== null) out[key] = normalized;
    }
    return Object.keys(out).length ? out : null;
  }
  return value;
}

function getQuestionnaire(preferences) {
  return isPlainObject(preferences) && isPlainObject(preferences.profileQuestionnaire)
    ? preferences.profileQuestionnaire
    : {};
}

/**
 * Compare what updateProfile() would write against the live (approved) user.
 *
 * @param {object} user - live User row (approved values)
 * @param {object} proposedFields - the User column data updateProfile() built;
 *   `undefined` means "leave unchanged", exactly as in a Prisma update.
 * @param {object|undefined} proposedQuestionnaire - the full proposed
 *   preferences.profileQuestionnaire object.
 * @returns {{ fields: object, profileQuestionnaire?: object } | null} only the
 *   parts that differ, or null when nothing reviewed has changed.
 */
export function buildRevisionChanges(user, proposedFields, proposedQuestionnaire) {
  const fields = {};
  for (const key of REVIEWED_USER_FIELDS) {
    const next = proposedFields?.[key];
    if (next === undefined) continue;
    if (!isSameValue(user?.[key], next)) fields[key] = next;
  }

  const changes = { fields };
  const currentQuestionnaire = getQuestionnaire(user?.preferences);
  const nextQuestionnaire = isPlainObject(proposedQuestionnaire) ? proposedQuestionnaire : {};
  if (!isSameValue(currentQuestionnaire, nextQuestionnaire)) {
    changes.profileQuestionnaire = nextQuestionnaire;
  }

  const hasChanges = Object.keys(fields).length > 0 || changes.profileQuestionnaire !== undefined;
  return hasChanges ? changes : null;
}

function readChanges(changes) {
  const safe = isPlainObject(changes) ? changes : {};
  const fields = {};
  if (isPlainObject(safe.fields)) {
    // Only ever apply whitelisted columns, whatever is stored in the JSON.
    for (const key of REVIEWED_USER_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(safe.fields, key)) fields[key] = safe.fields[key];
    }
  }
  const profileQuestionnaire = isPlainObject(safe.profileQuestionnaire) ? safe.profileQuestionnaire : undefined;
  return { fields, profileQuestionnaire };
}

/**
 * The user as it will look once the revision is approved. Used to prefill the
 * owner's edit form so they keep editing on top of their pending changes.
 */
export function applyRevisionToUser(user, changes) {
  if (!user || !changes) return user;
  const { fields, profileQuestionnaire } = readChanges(changes);
  const merged = { ...user, ...fields };
  if (profileQuestionnaire) {
    const preferences = isPlainObject(user.preferences) ? user.preferences : {};
    merged.preferences = { ...preferences, profileQuestionnaire };
  }
  return merged;
}

/**
 * Prisma `data` for applying an approved revision on top of the user's
 * *current* row. Preferences are re-read at approval time so partner
 * preferences saved since the edit are kept; only the questionnaire is swapped.
 */
export function buildApprovedUserUpdate(currentUser, changes) {
  const { fields, profileQuestionnaire } = readChanges(changes);
  const data = { ...fields };
  if (profileQuestionnaire) {
    const preferences = isPlainObject(currentUser?.preferences) ? currentUser.preferences : {};
    data.preferences = { ...preferences, profileQuestionnaire };
  }
  return data;
}

function formatScalar(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function formatRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return "—";
  return rows
    .map((row) => (isPlainObject(row)
      ? Object.values(row).filter((v) => v !== null && v !== undefined && v !== "").join(", ")
      : formatScalar(row)))
    .filter(Boolean)
    .join("\n") || "—";
}

/**
 * Human-readable list of changed values for the admin review screen.
 * Compares against the live user at review time, so it always shows exactly
 * what approving would change.
 *
 * @returns {Array<{ key: string, label: string, before: string, after: string }>}
 */
export function describeRevisionChanges(user, changes) {
  const { fields, profileQuestionnaire } = readChanges(changes);
  const rows = [];

  for (const key of REVIEWED_USER_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) continue;
    if (isSameValue(user?.[key], fields[key])) continue;
    rows.push({
      key,
      label: FIELD_LABELS[key] || key,
      before: formatScalar(user?.[key]),
      after: formatScalar(fields[key]),
    });
  }

  if (profileQuestionnaire) {
    const current = getQuestionnaire(user?.preferences);
    const sections = new Set([...Object.keys(current), ...Object.keys(profileQuestionnaire)]);
    for (const section of sections) {
      const before = current[section];
      const after = profileQuestionnaire[section];
      if (isSameValue(before, after)) continue;
      const sectionLabel = QUESTIONNAIRE_SECTION_LABELS[section] || section;

      if (Array.isArray(before) || Array.isArray(after)) {
        rows.push({ key: `q.${section}`, label: sectionLabel, before: formatRows(before), after: formatRows(after) });
        continue;
      }

      if (isPlainObject(before) || isPlainObject(after)) {
        const b = isPlainObject(before) ? before : {};
        const a = isPlainObject(after) ? after : {};
        for (const key of new Set([...Object.keys(b), ...Object.keys(a)])) {
          if (isSameValue(b[key], a[key])) continue;
          rows.push({
            key: `q.${section}.${key}`,
            label: `${sectionLabel} · ${QUESTIONNAIRE_KEY_LABELS[key] || key}`,
            before: formatScalar(b[key]),
            after: formatScalar(a[key]),
          });
        }
        continue;
      }

      rows.push({ key: `q.${section}`, label: sectionLabel, before: formatScalar(before), after: formatScalar(after) });
    }
  }

  return rows;
}
