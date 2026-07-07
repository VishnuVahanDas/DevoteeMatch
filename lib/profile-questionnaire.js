// The matrimonial questionnaire (education, career, family, spiritual details,
// partner preferences, etc.) is stored as a single `Json?` column, User.preferences,
// rather than dedicated relations. Both the Temple Review "Full Questionnaire" view
// and the Discover "View Profile" page must read it the same way so they never
// drift out of sync with each other or with what the profile-edit form last saved
// (see updateProfile() in lib/actions.js for the shape this mirrors).
export function getQuestionnaireSections(user) {
  const preferences = user?.preferences && typeof user.preferences === "object" ? user.preferences : {};
  const questionnaire = preferences.profileQuestionnaire || {};
  const partnerPreferences = preferences.partnerPreferences || {};

  return {
    questionnaire,
    partnerPreferences,
    contact: questionnaire.contactPerson || {},
    location: questionnaire.location || {},
    physical: questionnaire.physical || {},
    hobbies: questionnaire.hobbies || {},
    family: questionnaire.family || {},
    socialAstro: questionnaire.socialAstro || {},
    spiritual: questionnaire.spiritual || {},
    education: Array.isArray(questionnaire.education) ? questionnaire.education : [],
    career: Array.isArray(questionnaire.career) ? questionnaire.career : [],
  };
}

export function formatAgeRange(ageRange, ageMin, ageMax) {
  if (ageRange?.min || ageRange?.max) {
    return `${ageRange.min || "?"} - ${ageRange.max || "?"}`;
  }

  if (ageMin || ageMax) {
    return `${ageMin || "?"} - ${ageMax || "?"}`;
  }

  return "Not provided";
}
