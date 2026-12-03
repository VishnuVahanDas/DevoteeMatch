'use server';

// Temple authority (temple_admin) account management.
//
// A temple authority account is a staff account, never a matrimonial profile:
// it is excluded from Discover, matching, the review queue and every other
// devotee-facing list (all of those filter `role: { not: TEMPLE_ADMIN }`).
//
// Only an existing temple authority can add another one. The new authority
// receives an invite email and sets their own password through Better Auth's
// normal reset-password flow (which creates the credential on first use), so
// nobody ever has to choose or share a password for someone else. After that,
// forgot-password, change email/password, etc. work exactly as for any user.

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { auth } from './auth';
import { prisma } from './prisma';
import { USER_ROLES, VERIFICATION_STATUSES } from './verification.js';
import { logAdminAction } from './admin-audit';

const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 160;
const MAX_ID_LENGTH = 128;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The User table requires gender and dob because it was designed for
// matrimonial profiles. Authority accounts never use them; these neutral
// placeholders only satisfy the schema and are never shown anywhere.
const AUTHORITY_PLACEHOLDER_GENDER = 'male';
const AUTHORITY_PLACEHOLDER_DOB = new Date('1970-01-01T00:00:00.000Z');

const INVITE_REDIRECT = '/reset-password?invite=1';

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
  return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

async function requireTempleAuthority() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true },
  });

  return user?.role === USER_ROLES.TEMPLE_ADMIN ? user : null;
}

async function sendInvite(email) {
  // Better Auth's sendResetPassword hook (lib/auth.js) sends the invite copy
  // instead of the reset copy for a temple authority with no password yet.
  await auth.api.requestPasswordReset({
    body: { email, redirectTo: INVITE_REDIRECT },
    headers: await headers(),
  });
}

function revalidate() {
  revalidatePath('/dashboard/admin/authorities');
}

/**
 * Lists every temple authority account, with whether they have set a password.
 */
export async function listTempleAuthorities() {
  const admin = await requireTempleAuthority();
  if (!admin) return { success: false, error: 'Not authorized.' };

  const users = await prisma.user.findMany({
    where: { role: USER_ROLES.TEMPLE_ADMIN },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      accounts: { where: { providerId: 'credential' }, select: { id: true } },
    },
  });

  return {
    success: true,
    currentUserId: admin.id,
    data: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      createdAt: u.createdAt.toISOString(),
      hasPassword: u.accounts.length > 0,
    })),
  };
}

/**
 * Creates a new temple authority account and emails them an invite link to
 * set their password. Form fields: `name`, `email`.
 */
export async function addTempleAuthority(formData) {
  const admin = await requireTempleAuthority();
  if (!admin) return { success: false, error: 'Only a temple authority can add another temple authority.' };

  if (!checkRateLimit(admin.id, 'addTempleAuthority', 10)) {
    return { success: false, error: 'Too many requests. Please wait a minute and try again.' };
  }

  const name = cleanText(formData.get('name'), MAX_NAME_LENGTH);
  const email = cleanText(formData.get('email'), MAX_EMAIL_LENGTH).toLowerCase();

  if (name.length < 2) return { success: false, error: 'Enter the full name of the temple authority.' };
  if (!EMAIL_PATTERN.test(email)) return { success: false, error: 'Enter a valid email address.' };

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: true },
  });

  if (existing) {
    return {
      success: false,
      error: existing.role === USER_ROLES.TEMPLE_ADMIN
        ? 'This email is already a temple authority.'
        : 'This email already belongs to a devotee profile. A temple authority needs a separate email address.',
    };
  }

  const created = await prisma.user.create({
    data: {
      email,
      name,
      role: USER_ROLES.TEMPLE_ADMIN,
      emailVerified: true, // the invite link goes to this inbox, so setting a password proves ownership
      verificationStatus: VERIFICATION_STATUSES.TEMPLE_VERIFIED,
      gender: AUTHORITY_PLACEHOLDER_GENDER,
      dob: AUTHORITY_PLACEHOLDER_DOB,
    },
    select: { id: true },
  });

  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'add_temple_authority',
    targetId: created.id,
    details: `Added temple authority ${email}`,
  });

  try {
    await sendInvite(email);
  } catch (err) {
    console.error('addTempleAuthority invite email error', err);
    revalidate();
    return {
      success: true,
      warning: 'The account was created, but the invite email could not be sent. Use "Resend invite" to try again.',
    };
  }

  revalidate();
  return { success: true };
}

/**
 * Re-sends the set-password invite to a temple authority. Form field: `userId`.
 */
export async function resendTempleAuthorityInvite(formData) {
  const admin = await requireTempleAuthority();
  if (!admin) return { success: false, error: 'Not authorized.' };

  if (!checkRateLimit(admin.id, 'resendTempleAuthorityInvite', 5)) {
    return { success: false, error: 'Too many requests. Please wait a minute and try again.' };
  }

  const userId = cleanText(formData.get('userId'), MAX_ID_LENGTH);
  const target = userId
    ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true } })
    : null;

  if (!target || target.role !== USER_ROLES.TEMPLE_ADMIN) {
    return { success: false, error: 'Temple authority not found.' };
  }

  try {
    await sendInvite(target.email);
  } catch (err) {
    console.error('resendTempleAuthorityInvite error', err);
    return { success: false, error: 'Could not send the email right now. Please try again.' };
  }

  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'resend_temple_authority_invite',
    targetId: target.id,
    details: `Re-sent invite to ${target.email}`,
  });

  return { success: true };
}

/**
 * Permanently removes another temple authority account. You cannot remove
 * yourself here (use Account Management), and the last authority can never be
 * removed. Form field: `userId`.
 */
export async function removeTempleAuthority(formData) {
  const admin = await requireTempleAuthority();
  if (!admin) return { success: false, error: 'Not authorized.' };

  if (!checkRateLimit(admin.id, 'removeTempleAuthority', 5)) {
    return { success: false, error: 'Too many requests. Please wait a minute and try again.' };
  }

  const userId = cleanText(formData.get('userId'), MAX_ID_LENGTH);
  if (!userId) return { success: false, error: 'Temple authority not found.' };
  if (userId === admin.id) {
    return { success: false, error: 'You cannot remove your own account here. Use Account Management instead.' };
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true },
  });
  if (!target || target.role !== USER_ROLES.TEMPLE_ADMIN) {
    return { success: false, error: 'Temple authority not found.' };
  }

  const authorityCount = await prisma.user.count({ where: { role: USER_ROLES.TEMPLE_ADMIN } });
  if (authorityCount <= 1) {
    return { success: false, error: 'At least one temple authority must remain.' };
  }

  // Sessions, accounts, etc. cascade from User.
  await prisma.user.delete({ where: { id: target.id } });

  logAdminAction({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'remove_temple_authority',
    targetId: target.id,
    details: `Removed temple authority ${target.email}`,
  });

  revalidate();
  return { success: true };
}

/**
 * Lets a temple authority change their own display name. Form field: `name`.
 * (Email, password and mobile are changed in Account Management, as for everyone.)
 */
export async function updateTempleAuthorityName(formData) {
  const admin = await requireTempleAuthority();
  if (!admin) return { success: false, error: 'Not authorized.' };

  if (!checkRateLimit(admin.id, 'updateTempleAuthorityName', 10)) {
    return { success: false, error: 'Too many requests. Please wait a minute and try again.' };
  }

  const name = cleanText(formData.get('name'), MAX_NAME_LENGTH);
  if (name.length < 2) return { success: false, error: 'Enter your full name.' };

  await prisma.user.update({ where: { id: admin.id }, data: { name } });
  revalidatePath('/dashboard', 'layout');
  return { success: true };
}
