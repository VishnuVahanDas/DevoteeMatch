// Indian mobile numbers: 10 digits, starting with 6, 7, 8, or 9.
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

/**
 * Strips spaces, dashes, parentheses, and an optional leading "+91"/"91"
 * country code so users can type numbers in common formats.
 */
export function normalizeIndianMobile(value) {
  if (typeof value !== "string") return "";
  let digits = value.replace(/[\s\-()]/g, "");
  digits = digits.replace(/^\+?91/, "");
  return digits;
}

export function isValidIndianMobile(value) {
  const normalized = normalizeIndianMobile(value);
  return INDIAN_MOBILE_REGEX.test(normalized);
}
