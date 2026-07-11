import { getAge } from "./matching";
import { getQuestionnaireSections } from "./profile-questionnaire";

// Not a "use server" module (unlike lib/actions.js): buildComparableProfile is a
// plain synchronous shape builder, meant to be imported directly by other
// server-side code (e.g. the upcoming temple-suggested-matches feature)
// without going through the admin-only compareProfiles action.

export const COMPARE_PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  gender: true,
  dob: true,
  height: true,
  maritalStatus: true,
  country: true,
  city: true,
  location: true,
  education: true,
  profession: true,
  iskconAffiliation: true,
  temple: true,
  spiritualName: true,
  isInitiated: true,
  dikshaYear: true,
  initiatingGuru: true,
  yearsPractice: true,
  chantingRounds: true,
  sadhanaDetails: true,
  devotionalInterests: true,
  bio: true,
  isVegetarian: true,
  isVegan: true,
  profilePhoto: true,
  preferences: true,
  verificationStatus: true,
  emailVerified: true,
  messagingDisabled: true,
  createdAt: true,
};

/**
 * Shapes a raw User row into a flat, category-grouped snapshot for side-by-side
 * comparison. Deliberately plain data (no JSX/labels) so the upcoming
 * temple-suggested-matches feature can reuse it directly.
 */
export function buildComparableProfile(user) {
  const { spiritual, family } = getQuestionnaireSections(user);

  return {
    id: user.id,
    name: user.name,
    gender: user.gender || null,
    profilePhoto: user.profilePhoto || null,
    bio: user.bio || null,
    personal: {
      age: getAge(user.dob),
      height: user.height || null,
      maritalStatus: user.maritalStatus || null,
      country: user.country || null,
      city: user.city || null,
      location: user.location || user.city || null,
      education: user.education || null,
      profession: user.profession || null,
    },
    spiritual: {
      iskconAffiliation: user.iskconAffiliation || null,
      temple: user.temple || null,
      isInitiated: Boolean(user.isInitiated),
      initiationStage: spiritual.initiationStatus || null,
      spiritualName: user.spiritualName || null,
      initiatingGuru: user.initiatingGuru || spiritual.spiritualMasterName || null,
      dikshaYear: user.dikshaYear || null,
      yearsPractice: Number.isFinite(user.yearsPractice) ? user.yearsPractice : null,
      chantingRounds: Number.isFinite(user.chantingRounds) ? user.chantingRounds : null,
      serviceEngagement: spiritual.templeAttendance || null,
    },
    lifestyle: {
      isVegetarian: Boolean(user.isVegetarian),
      isVegan: Boolean(user.isVegan),
    },
    family: {
      fatherName: family.fatherName || null,
      fatherOccupation: family.fatherOccupation || null,
      motherName: family.motherName || null,
      motherOccupation: family.motherOccupation || null,
      brothers: Number.isFinite(family.brothers) ? family.brothers : null,
      sisters: Number.isFinite(family.sisters) ? family.sisters : null,
    },
    verification: {
      status: user.verificationStatus || null,
      emailVerified: Boolean(user.emailVerified),
      messagingDisabled: Boolean(user.messagingDisabled),
    },
  };
}
