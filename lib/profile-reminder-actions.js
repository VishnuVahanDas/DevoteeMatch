'use server';

// Temple authorities can email a devotee who has not been approved yet
// (email not confirmed, or awaiting temple review) asking them to complete
// their profile. The email lists the important items still missing and can
// carry a short personal note from the temple team.

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { auth } from './auth';
import { prisma } from './prisma';
import { USER_ROLES, VERIFICATION_STATUSES } from './verification.js';
import { getProfileCompleteness, isProfileReminderOnCooldown, PROFILE_COMPLETENESS_SELECT, PROFILE_REMINDER_COOLDOWN_MS as REMINDER_COOLDOWN_MS } from './profile-completeness';
import { logAdminAction } from './admin-audit';
import { sendCompleteProfileReminderEmail, renderCompleteProfileReminderEmail } from '@/emails/send.js';

const MAX_ID_LENGTH = 128;
const MAX_NOTE_LENGTH = 1000;

const REMINDABLE_STATUSES = [VERIFICATION_STATUSES.PENDING, VERIFICATION_STATUSES.VERIFIED];

const rateLimitStore = new Map();
function checkRateLimit(userId, key, max, windowMs = 60000) {
  const now = Date.now();
  const storeKey = `${userId}:${key}`;
  const entry = rateLimitStore.get(storeKey) || { count: 0, reset: now + windowMs };
  if (now > entry.reset) {
    entry.count = 0;
    entry.reset = now + windowMs;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  rateLimitStore.set(storeKey, entry);
  return true;
}

function cleanText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, '').replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

async function requireTempleAuthority() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true },
  });

  return user?.role === USER_ROLES.TEMPLE_ADMIN ? user : null;
}

const REMINDER_PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  emailVerified: true,
  verificationStatus: true,
  profileReminderSentAt: true,
  ...PROFILE_COMPLETENESS_SELECT,
};

// Which devotees can be reminded: not approved yet, and not a temple authority.
const REMINDABLE_WHERE = {
  role: { not: USER_ROLES.TEMPLE_ADMIN },
  verificationStatus: { in: REMINDABLE_STATUSES },
};

/** The reminder email's content for one devotee (shared by send and preview). */
function buildReminderEmail(profile, note) {
  const baseURL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const emailConfirmed = Boolean(profile.emailVerified);
  // Unconfirmed devotees cannot sign in yet: send them to the page where they
  // can request a fresh confirmation email.
  const url = emailConfirmed
    ? new URL('/dashboard/profile', baseURL).toString()
    : new URL(`/check-email?email=${encodeURIComponent(profile.email)}`, baseURL).toString();
  const { missing } = getProfileCompleteness(profile);
  return { name: profile.name, url, missing, note, emailConfirmed };
}

/**
 * Sends one reminder. Shared by the single and the "send to all" actions.
 * Returns 'sent' | 'cooldown' | 'failed'.
 */
async function remindOne(admin, profile, note, now) {
  if (isProfileReminderOnCooldown(profile.profileReminderSentAt, now.getTime())) return 'cooldown';

  // Claim the slot before sending so two authorities clicking at the same
  // moment cannot both email the devotee.
  const claimed = await prisma.user.updateMany({
    where: {
      id: profile.id,
      OR: [
        { profileReminderSentAt: null },
        { profileReminderSentAt: { lt: new Date(now.getTime() - REMINDER_COOLDOWN_MS) } },
      ],
    },
    data: { profileReminderSentAt: now },
  });
  if (claimed.count === 0) return 'cooldown';

  const email = buildReminderEmail(profile, note);
  const { missing } = email;

  try {
    await sendCompleteProfileReminderEmail({ to: profile.email, ...email });
  } catch (err) {
    console.error('profile completion reminder email error', profile.id, err);
    // Release the slot so the authority can try again.
    await prisma.user.update({
      where: { id: profile.id },
      data: { profileReminderSentAt: profile.profileReminderSentAt },
    });
    return 'failed';
  }

  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'send_profile_completion_reminder',
    targetId: profile.id,
    details: `Reminder sent to ${profile.email}; missing: ${missing.join(', ') || 'none'}${note ? '; with note' : ''}`,
  });
  return 'sent';
}

/**
 * Form fields: `profileId`, optional `note`.
 * Returns { success, error?, sentAt? }.
 */
export async function sendProfileCompletionReminder(formData) {
  const admin = await requireTempleAuthority();
  if (!admin) return { success: false, error: 'Only a temple authority can send this email.' };

  if (!checkRateLimit(admin.id, 'sendProfileCompletionReminder', 20)) {
    return { success: false, error: 'Too many emails in a short time. Please wait a minute.' };
  }

  const profileId = cleanText(formData.get('profileId'), MAX_ID_LENGTH);
  const note = cleanText(formData.get('note'), MAX_NOTE_LENGTH);
  if (!profileId) return { success: false, error: 'Profile not found.' };

  const profile = await prisma.user.findUnique({ where: { id: profileId }, select: REMINDER_PROFILE_SELECT });

  if (!profile || profile.role === USER_ROLES.TEMPLE_ADMIN) {
    return { success: false, error: 'Profile not found.' };
  }
  if (!REMINDABLE_STATUSES.includes(profile.verificationStatus)) {
    return { success: false, error: 'This profile is already approved, so no reminder is needed.' };
  }

  const now = new Date();
  const result = await remindOne(admin, profile, note, now);
  if (result === 'cooldown') {
    return { success: false, error: 'A reminder was already sent to this devotee in the last 24 hours.' };
  }
  if (result === 'failed') {
    return { success: false, error: 'The email could not be sent. Please try again later.' };
  }

  revalidatePath('/dashboard/admin');
  return { success: true, sentAt: now.toISOString() };
}

/**
 * Sends the reminder to every devotee who is not approved yet (email not
 * confirmed, or waiting for temple review), skipping anyone reminded in the
 * last 24 hours. Optional form field: `note` (same note for everyone).
 * Returns { success, sent, skipped, failed }.
 */
export async function sendProfileCompletionReminderToAll(formData) {
  const admin = await requireTempleAuthority();
  if (!admin) return { success: false, error: 'Only a temple authority can send this email.' };

  if (!checkRateLimit(admin.id, 'sendProfileCompletionReminderToAll', 3, 60 * 60 * 1000)) {
    return { success: false, error: 'You can send to everyone at most 3 times an hour.' };
  }

  const note = cleanText(formData?.get('note'), MAX_NOTE_LENGTH);
  const profiles = await prisma.user.findMany({
    where: REMINDABLE_WHERE,
    orderBy: { createdAt: 'asc' },
    select: REMINDER_PROFILE_SELECT,
  });

  const now = new Date();
  const counts = { sent: 0, skipped: 0, failed: 0 };
  // One at a time, so the mail server is not hit with a burst.
  for (const profile of profiles) {
    const result = await remindOne(admin, profile, note, now);
    if (result === 'sent') counts.sent += 1;
    else if (result === 'cooldown') counts.skipped += 1;
    else counts.failed += 1;
  }

  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'send_profile_completion_reminder_to_all',
    targetId: 'all_unapproved',
    details: `Sent ${counts.sent}, skipped ${counts.skipped} (reminded in last 24h), failed ${counts.failed}`,
  });

  revalidatePath('/dashboard/admin');
  return { success: true, ...counts };
}

/**
 * Renders the reminder email without sending it. Form fields: optional
 * `profileId` (otherwise the first devotee "send to all" would email next),
 * optional `note`. Returns { success, subject, html, recipientName, recipientEmail }.
 */
export async function previewProfileCompletionReminder(formData) {
  const admin = await requireTempleAuthority();
  if (!admin) return { success: false, error: 'Only a temple authority can preview this email.' };

  if (!checkRateLimit(admin.id, 'previewProfileCompletionReminder', 60)) {
    return { success: false, error: 'Too many previews. Please wait a minute.' };
  }

  const profileId = cleanText(formData?.get('profileId'), MAX_ID_LENGTH);
  const note = cleanText(formData?.get('note'), MAX_NOTE_LENGTH);

  let profile;
  if (profileId) {
    profile = await prisma.user.findFirst({ where: { id: profileId, ...REMINDABLE_WHERE }, select: REMINDER_PROFILE_SELECT });
    if (!profile) return { success: false, error: 'Profile not found, or it is already approved.' };
  } else {
    const candidates = await prisma.user.findMany({
      where: REMINDABLE_WHERE,
      orderBy: { createdAt: 'asc' },
      select: REMINDER_PROFILE_SELECT,
    });
    profile = candidates.find((p) => !isProfileReminderOnCooldown(p.profileReminderSentAt)) || candidates[0];
    if (!profile) return { success: false, error: 'There are no unapproved devotees to preview an email for.' };
  }

  const { subject, html } = await renderCompleteProfileReminderEmail(buildReminderEmail(profile, note));
  return { success: true, subject, html, recipientName: profile.name, recipientEmail: profile.email };
}
