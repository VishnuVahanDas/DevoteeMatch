export const VERIFICATION_STATUSES = Object.freeze({
  PENDING: "pending",
  VERIFIED: "verified",
  TRUSTED: "trusted",
  TEMPLE_VERIFIED: "temple_verified",
});

export const USER_ROLES = Object.freeze({
  USER: "user",
  TEMPLE_ADMIN: "temple_admin",
});

export function isTempleAdminRole(role) {
  return role === USER_ROLES.TEMPLE_ADMIN;
}

export function isTempleVerifiedStatus(status) {
  return status === VERIFICATION_STATUSES.TEMPLE_VERIFIED;
}

export function canAccessMatchmaking(user) {
  if (!user) return false;
  if (isTempleAdminRole(user.role)) return false;
  return Boolean(user.emailVerified) && isTempleVerifiedStatus(user.verificationStatus);
}

export function getMatchmakingAccessState(user) {
  if (!user) return "guest";
  if (isTempleAdminRole(user.role)) return "admin";
  if (!user.emailVerified) return "email_unverified";
  if (isTempleVerifiedStatus(user.verificationStatus)) return "public";
  if (user.verificationStatus === VERIFICATION_STATUSES.VERIFIED) return "awaiting_temple_review";
  return "profile_private";
}
