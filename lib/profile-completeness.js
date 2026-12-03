// Which important parts of a devotee's matrimonial profile are still empty.
// Used on the Temple Review page and in the "please complete your profile"
// reminder email. Values may live in a User column or, for older/newer form
// versions, in the profile questionnaire JSON, so both are checked.

import { getQuestionnaireSections } from './profile-questionnaire';

function hasText(value) {
  return typeof value === 'string' ? value.trim().length > 0 : Boolean(value);
}

// One "please complete your profile" email per devotee per day, across all
// temple authorities (lib/profile-reminder-actions.js).
export const PROFILE_REMINDER_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** True if a reminder was sent less than 24 hours ago. */
export function isProfileReminderOnCooldown(sentAt, now = Date.now()) {
  if (!sentAt) return false;
  return now - new Date(sentAt).getTime() < PROFILE_REMINDER_COOLDOWN_MS;
}

const PROFILE_ITEMS = [
  { label: 'Profile photo', isFilled: (u) => hasText(u.profilePhoto) },
  { label: 'About me', isFilled: (u) => hasText(u.bio) },
  { label: 'Mobile number', isFilled: (u) => hasText(u.mobile) },
  { label: 'City', isFilled: (u, q) => hasText(u.city) || hasText(u.location) || hasText(q.location.city) },
  { label: 'Temple', isFilled: (u) => hasText(u.temple) },
  { label: 'Height', isFilled: (u, q) => hasText(u.height) || hasText(q.physical.height) },
  { label: 'Education', isFilled: (u, q) => hasText(u.education) || q.education.length > 0 },
  { label: 'Profession', isFilled: (u, q) => hasText(u.profession) || q.career.length > 0 },
  { label: 'Chanting rounds', isFilled: (u) => u.chantingRounds !== null && u.chantingRounds !== undefined },
  { label: 'Family details', isFilled: (u, q) => hasText(q.family.fatherName) || hasText(q.family.motherName) },
];

/** Prisma `select` covering every field the check reads. */
export const PROFILE_COMPLETENESS_SELECT = {
  profilePhoto: true,
  bio: true,
  mobile: true,
  city: true,
  location: true,
  temple: true,
  height: true,
  education: true,
  profession: true,
  chantingRounds: true,
  preferences: true,
};

/**
 * @returns {{ missing: string[], percent: number }}
 */
export function getProfileCompleteness(user) {
  const sections = getQuestionnaireSections(user);
  const missing = PROFILE_ITEMS.filter((item) => !item.isFilled(user, sections)).map((item) => item.label);
  const percent = Math.round(((PROFILE_ITEMS.length - missing.length) / PROFILE_ITEMS.length) * 100);
  return { missing, percent };
}
