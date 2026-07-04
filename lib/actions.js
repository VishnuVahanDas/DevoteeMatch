'use server';

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { emitNewMessage } from './socket';
import { sendProfileApprovedEmail } from '@/emails/send.js';
import { USER_ROLES, VERIFICATION_STATUSES, canAccessMatchmaking } from './verification.js';
import { buildDisplayName } from './name';

// Better Auth generates 32-character user IDs by default.
const MAX_ENTITY_ID_LENGTH = 128;

// Simple in-memory rate limiter (per user, for writes). Window 60s, default 8 ops.
const rateLimitStore = new Map();
function checkRateLimit(userId, key, max = 8, windowMs = 60000) {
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

function sanitizeString(val, maxLen = 500) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function getRawString(val) {
  if (typeof val !== 'string') return '';
  return val;
}

function safeParseInt(val, min = 0, max = 1000) {
  const n = parseInt(val, 10);
  if (Number.isNaN(n) || n < min || n > max) return null;
  return n;
}

function normalizeOption(val, allowed, fallback = '') {
  const cleaned = sanitizeString(val, 100);
  return allowed.includes(cleaned) ? cleaned : fallback;
}

function parseJsonArray(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function compactObject(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => compactObject(item))
      .filter((item) => {
        if (item === undefined || item === null) return false;
        if (typeof item === 'string') return item.trim() !== '';
        if (Array.isArray(item)) return item.length > 0;
        if (typeof item === 'object') return Object.keys(item).length > 0;
        return true;
      });
  }

  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      const cleaned = compactObject(item);
      if (cleaned === undefined || cleaned === null) continue;
      if (typeof cleaned === 'string' && cleaned.trim() === '') continue;
      if (Array.isArray(cleaned) && cleaned.length === 0) continue;
      if (typeof cleaned === 'object' && !Array.isArray(cleaned) && Object.keys(cleaned).length === 0) continue;
      out[key] = cleaned;
    }
    return out;
  }

  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') return value.trim();
  return value;
}

function isFailedResponse(result) {
  if (!result) return true;
  if (result === false) return true;
  if (result && typeof result === 'object') {
    if ('status' in result && result.status === false) return true;
    if ('success' in result && result.success === false) return true;
  }
  return false;
}

function normalizeRepeatableRows(rawRows, fields) {
  const rows = parseJsonArray(rawRows);

  return rows
    .map((row) => {
      if (!row || typeof row !== 'object') return null;

      const cleaned = {};
      let hasContent = false;

      fields.forEach((field) => {
        const rawValue = row[field.name];
        let nextValue = '';

        if (field.type === 'int') {
          const parsed = safeParseInt(rawValue, field.min ?? 0, field.max ?? 1000000000);
          if (parsed !== null) {
            nextValue = parsed;
            hasContent = true;
          }
        } else {
          const allowed = field.allowedValues || null;
          const rawText = sanitizeString(rawValue, field.maxLen || 200);
          if (allowed) {
            nextValue = allowed.includes(rawText) ? rawText : '';
          } else {
            nextValue = rawText;
          }
          if (String(nextValue || '').trim() !== '') {
            hasContent = true;
          }
        }

        if (nextValue !== '' && nextValue !== null && nextValue !== undefined) {
          cleaned[field.name] = nextValue;
        }
      });

      return hasContent ? cleaned : null;
    })
    .filter(Boolean);
}


async function getCurrentUserForSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) return null;

  return prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      emailVerified: true,
      verificationStatus: true,
      preferences: true,
    },
  });
}

function getMatchmakingAccessError(currentUser) {
  if (!currentUser) return 'Not authenticated';
  if (!currentUser.emailVerified) {
    return 'Please confirm your email address before using match features.';
  }
  if (!canAccessMatchmaking(currentUser)) {
    return 'Your profile is waiting for temple verification. You can complete your profile now, but discovery and messaging stay locked until approval.';
  }
  return null;
}

async function requireTempleAdminUser() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) return null;

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true },
  });

  if (!currentUser || currentUser.role !== USER_ROLES.TEMPLE_ADMIN) {
    return null;
  }

  return currentUser;
}

export async function expressInterest(receiverId) {
  const currentUser = await getCurrentUserForSession();
  const accessError = getMatchmakingAccessError(currentUser);
  if (accessError) {
    return { success: false, error: accessError };
  }

  const senderId = currentUser.id;

  // Server-side validation (untrusted input)
  if (typeof receiverId !== 'string' || receiverId.length < 10 || receiverId.length > MAX_ENTITY_ID_LENGTH) {
    return { success: false, error: 'Invalid profile' };
  }
  if (senderId === receiverId) {
    return { success: false, error: 'Cannot express interest in yourself' };
  }

  if (!checkRateLimit(senderId, 'expressInterest')) {
    return { success: false, error: 'Too many requests. Please wait a moment.' };
  }

  const receiver = await prisma.user.findUnique({
    where: { id: receiverId },
    select: { id: true, role: true, emailVerified: true, verificationStatus: true },
  });

  if (!receiver || !canAccessMatchmaking(receiver)) {
    return { success: false, error: 'That profile is not available for matching right now.' };
  }

  try {
    // Atomic check + create using transaction to avoid races
    await prisma.$transaction(async (tx) => {
      const existing = await tx.connection.findFirst({
        where: {
          OR: [
            { senderId, receiverId },
            { senderId: receiverId, receiverId: senderId },
          ],
        },
      });
      if (existing) {
        throw new Error('Interest already expressed or connection exists');
      }
      await tx.connection.create({
        data: {
          senderId,
          receiverId,
          status: 'PENDING',
        },
      });
    });

    revalidatePath('/dashboard');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/requests');

    return { success: true };
  } catch (err) {
    const msg = err && err.message === 'Interest already expressed or connection exists'
      ? err.message
      : 'Could not express interest at this time.';
    return { success: false, error: msg };
  }
}

export async function getConnectionStatus(receiverId) {
  const currentUser = await getCurrentUserForSession();
  const accessError = getMatchmakingAccessError(currentUser);
  if (accessError) {
    return { success: false, error: accessError };
  }

  const senderId = currentUser.id;

  if (typeof receiverId !== 'string' || receiverId.length < 10 || receiverId.length > MAX_ENTITY_ID_LENGTH) {
    return { success: false, error: 'Invalid profile' };
  }

  const connection = await prisma.connection.findFirst({
    where: {
      OR: [
        { senderId, receiverId },
        { senderId: receiverId, receiverId: senderId },
      ],
    },
    select: { id: true, status: true, senderId: true, receiverId: true, createdAt: true },
  });

  return { success: true, data: connection };
}

export async function updateProfile(formData) {
  const currentUser = await getCurrentUserForSession();

  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  if (currentUser.role === USER_ROLES.TEMPLE_ADMIN) {
    return { success: false, error: 'Temple admin accounts do not use the matrimonial profile questionnaire.' };
  }

  const userId = currentUser.id;

  if (!checkRateLimit(userId, 'updateProfile', 5)) {
    return { success: false, error: 'Too many updates. Please wait.' };
  }

  try {
    const firstName = sanitizeString(formData.get('name'), 120);
    const surname = sanitizeString(formData.get('surname'), 120);
    const spiritualName = sanitizeString(formData.get('spiritualName'), 120);
    const maritalStatus = sanitizeString(formData.get('maritalStatus'), 40);
    const motherTongue = sanitizeString(formData.get('motherTongue'), 80);
    const bio = sanitizeString(formData.get('bio'), 2000);
    const temple = sanitizeString(formData.get('temple'), 120);
    const chantingRounds = safeParseInt(formData.get('chantingRounds'), 0, 108);
    const isInitiated = formData.get('isInitiated') === 'on';
    const country = sanitizeString(formData.get('country'), 80);
    const city = sanitizeString(formData.get('city'), 80);
    const state = sanitizeString(formData.get('state'), 80);
    const pincode = sanitizeString(formData.get('pincode'), 20);
    const height = sanitizeString(formData.get('height'), 40);
    const weight = sanitizeString(formData.get('weight'), 40);
    const complexion = sanitizeString(formData.get('complexion'), 80);
    const disability = sanitizeString(formData.get('disability'), 120);
    const contactPersonName = sanitizeString(formData.get('contactPersonName'), 120);
    const contactPersonEmail = sanitizeString(formData.get('contactPersonEmail'), 160);
    const contactPersonPhone = sanitizeString(formData.get('contactPersonPhone'), 40);
    const contactVisibility = normalizeOption(formData.get('contactVisibility'), ['public', 'temple_admin'], 'temple_admin');

    const music = sanitizeString(formData.get('music'), 120);
    const dance = sanitizeString(formData.get('dance'), 120);
    const movie = sanitizeString(formData.get('movie'), 120);
    const interest = sanitizeString(formData.get('interest'), 200);
    const books = sanitizeString(formData.get('books'), 200);
    const tvShow = sanitizeString(formData.get('tvShow'), 200);
    const fitnessActivity = sanitizeString(formData.get('fitnessActivity'), 120);
    const dressStyle = sanitizeString(formData.get('dressStyle'), 120);
    const sports = sanitizeString(formData.get('sports'), 120);
    const drink = normalizeOption(formData.get('drink'), ['yes', 'no'], '');
    const smoke = normalizeOption(formData.get('smoke'), ['yes', 'no'], '');
    const diet = sanitizeString(formData.get('diet'), 120);

    const fatherName = sanitizeString(formData.get('fatherName'), 120);
    const fatherOccupation = sanitizeString(formData.get('fatherOccupation'), 120);
    const motherName = sanitizeString(formData.get('motherName'), 120);
    const motherOccupation = sanitizeString(formData.get('motherOccupation'), 120);
    const brothers = safeParseInt(formData.get('brothers'), 0, 20);
    const sisters = safeParseInt(formData.get('sisters'), 0, 20);

    const gotra = sanitizeString(formData.get('gotra'), 120);
    const caste = sanitizeString(formData.get('caste'), 120);
    const birthTime = sanitizeString(formData.get('birthTime'), 40);
    const birthCountry = sanitizeString(formData.get('birthCountry'), 80);
    const birthState = sanitizeString(formData.get('birthState'), 80);
    const birthCity = sanitizeString(formData.get('birthCity'), 80);
    const birthDate = sanitizeString(formData.get('birthDate'), 40);
    const manglikStatus = normalizeOption(formData.get('manglikStatus'), ['yes', 'no'], '');

    const counsellorName = sanitizeString(formData.get('counsellorName'), 120);
    const counsellorNumber = sanitizeString(formData.get('counsellorNumber'), 40);
    const fourPrinciples = normalizeOption(formData.get('fourPrinciples'), ['yes', 'no'], '');
    const chantingSince = sanitizeString(formData.get('chantingSince'), 40);
    const templeAttendance = normalizeOption(formData.get('templeAttendance'), ['regular', 'casual', 'occasional', 'rarely'], '');
    const spiritualMasterName = sanitizeString(formData.get('spiritualMasterName'), 120);
    const initiationStatus = normalizeOption(formData.get('initiationStatus'), ['aspiring', 'first', 'second', 'not_yet'], '');

    const partnerAgeMin = safeParseInt(formData.get('ageMin'), 18, 99);
    const partnerAgeMax = safeParseInt(formData.get('ageMax'), 18, 99);
    const partnerHeight = sanitizeString(formData.get('preferredHeight'), 40);
    const partnerWeight = sanitizeString(formData.get('preferredWeight'), 40);
    const partnerMaritalStatus = normalizeOption(formData.get('preferredMaritalStatus'), ['unmarried', 'married', 'divorced', 'widow_widower'], '');
    const partnerMotherTongue = sanitizeString(formData.get('preferredMotherTongue'), 80);
    const partnerAnnualIncome = sanitizeString(formData.get('preferredAnnualIncome'), 80);
    const partnerInitiationStatus = normalizeOption(formData.get('preferredInitiationStatus'), ['aspiring', 'first', 'second', 'not_yet', 'any'], '');
    const partnerDisabilityStatus = sanitizeString(formData.get('preferredDisabilityStatus'), 120);
    const partnerEducationLevel = sanitizeString(formData.get('preferredEducationLevel'), 120);
    const partnerProfessionArea = sanitizeString(formData.get('preferredProfessionArea'), 120);

    const education = normalizeRepeatableRows(formData.get('educationJson'), [
      { name: 'degree', maxLen: 120 },
      { name: 'institute', maxLen: 160 },
      { name: 'startYear', type: 'int', min: 1900, max: 2100 },
      { name: 'endYear', type: 'int', min: 1900, max: 2100 },
    ]);

    const career = normalizeRepeatableRows(formData.get('careerJson'), [
      { name: 'employmentType', maxLen: 80, allowedValues: ['salaried', 'self_employed', 'business', 'contract', 'student', 'other'] },
      { name: 'designation', maxLen: 120 },
      { name: 'startYear', type: 'int', min: 1900, max: 2100 },
      { name: 'endYear', type: 'int', min: 1900, max: 2100 },
      { name: 'workingCity', maxLen: 120 },
      { name: 'annualSalary', type: 'int', min: 0, max: 1000000000 },
    ]);

    const displayName = buildDisplayName(firstName, surname);
    const profilePhotoRaw = formData.get('profilePhoto') || '';
    const profilePhoto = (typeof profilePhotoRaw === 'string' && profilePhotoRaw.length > 10 && profilePhotoRaw.length < 200000 && profilePhotoRaw.startsWith('data:image/'))
      ? profilePhotoRaw
      : null;

    const profileQuestionnaire = compactObject({
      basic: {
        surname,
        motherTongue,
      },
      contactPerson: {
        name: contactPersonName,
        email: contactPersonEmail,
        phone: contactPersonPhone,
        visibility: contactVisibility,
      },
      location: {
        country,
        state,
        city,
        pincode,
      },
      physical: {
        height,
        weight,
        complexion,
        disability,
      },
      hobbies: {
        music,
        dance,
        movie,
        interest,
        books,
        tvShow,
        fitnessActivity,
        dressStyle,
        sports,
        drink,
        smoke,
        diet,
      },
      family: {
        fatherName,
        fatherOccupation,
        motherName,
        motherOccupation,
        brothers,
        sisters,
      },
      socialAstro: {
        gotra,
        caste,
        birthTime,
        birthCountry,
        birthState,
        birthCity,
        birthDate,
        manglikStatus,
      },
      spiritual: {
        temple,
        counsellorName,
        counsellorNumber,
        fourPrinciples,
        chantingSince,
        templeAttendance,
        spiritualMasterName,
        initiationStatus,
        chantingRounds,
        isInitiated,
      },
      education,
      career,
    });

    const partnerPreferences = compactObject({
      ageMin: partnerAgeMin,
      ageMax: partnerAgeMax,
      ageRange: (partnerAgeMin !== null && partnerAgeMax !== null && partnerAgeMin <= partnerAgeMax)
        ? { min: partnerAgeMin, max: partnerAgeMax }
        : undefined,
      height: partnerHeight,
      weight: partnerWeight,
      maritalStatus: partnerMaritalStatus,
      motherTongue: partnerMotherTongue,
      annualIncome: partnerAnnualIncome,
      initiationStatus: partnerInitiationStatus,
      disabilityStatus: partnerDisabilityStatus,
      educationLevel: partnerEducationLevel,
      professionArea: partnerProfessionArea,
    });

    const existingPreferences = (currentUser.preferences && typeof currentUser.preferences === 'object') ? currentUser.preferences : {};
    const preferences = compactObject({
      ...existingPreferences,
      ageRange: (partnerAgeMin !== null && partnerAgeMax !== null && partnerAgeMin <= partnerAgeMax)
        ? { min: partnerAgeMin, max: partnerAgeMax }
        : existingPreferences.ageRange,
      partnerPreferences,
      profileQuestionnaire,
    });

    await prisma.user.update({
      where: { id: userId },
      data: {
        name: displayName || undefined,
        bio: bio || undefined,
        spiritualName: spiritualName || undefined,
        maritalStatus: maritalStatus || undefined,
        temple: temple || undefined,
        chantingRounds,
        isInitiated,
        country: country || undefined,
        city: city || undefined,
        location: city || undefined,
        height: height || undefined,
        profilePhoto: profilePhoto || undefined,
        preferences: Object.keys(preferences).length > 0 ? preferences : undefined,
      },
    });

    revalidatePath('/dashboard');
    revalidatePath('/dashboard/profile');
    revalidatePath('/dashboard/discover');

    return { success: true };
  } catch (err) {
    console.error('updateProfile error', err);
    return { success: false, error: 'Unable to save profile. Please try again.' };
  }
}

export async function changePassword(formData) {
  const currentUser = await getCurrentUserForSession();

  if (!currentUser) {
    redirect('/login');
  }

  const userId = currentUser.id;

  if (!checkRateLimit(userId, 'changePassword', 5)) {
    redirect(`/dashboard/account-management?passwordError=${encodeURIComponent('Too many password updates. Please wait a moment.')}`);
  }

  const currentPassword = getRawString(formData.get('currentPassword'));
  const newPassword = getRawString(formData.get('newPassword'));
  const confirmPassword = getRawString(formData.get('confirmPassword'));

  if (!currentPassword || !newPassword || !confirmPassword) {
    redirect(`/dashboard/account-management?passwordError=${encodeURIComponent('Fill in the current password, new password, and confirmation.')}`);
  }

  if (newPassword.length < 8 || newPassword.length > 128) {
    redirect(`/dashboard/account-management?passwordError=${encodeURIComponent('The new password must be between 8 and 128 characters.')}`);
  }

  if (newPassword === currentPassword) {
    redirect(`/dashboard/account-management?passwordError=${encodeURIComponent('The new password must be different from the current password.')}`);
  }

  if (newPassword !== confirmPassword) {
    redirect(`/dashboard/account-management?passwordError=${encodeURIComponent('The new password confirmation does not match.')}`);
  }

  let result;
  try {
    result = await auth.api.changePassword({
      headers: await headers(),
      body: {
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      },
    });
  } catch (err) {
    console.error('changePassword error', err);
    redirect(`/dashboard/account-management?passwordError=${encodeURIComponent('Unable to update your password right now.')}`);
  }

  if (isFailedResponse(result)) {
    redirect(`/dashboard/account-management?passwordError=${encodeURIComponent('Current password was not accepted. Please try again.')}`);
  }

  redirect('/dashboard/account-management?passwordChanged=1');
}

export async function deleteAccount(formData) {
  const currentUser = await getCurrentUserForSession();

  if (!currentUser) {
    redirect('/login');
  }

  const userId = currentUser.id;

  if (!checkRateLimit(userId, 'deleteAccount', 3)) {
    redirect(`/dashboard/account-management?deleteError=${encodeURIComponent('Too many deletion attempts. Please wait a moment.')}`);
  }

  const confirmEmail = sanitizeString(formData.get('confirmEmail'), 160).toLowerCase();
  const currentPassword = getRawString(formData.get('currentPassword'));
  const confirmDelete = formData.get('confirmDelete') === 'on';

  if (!confirmDelete) {
    redirect(`/dashboard/account-management?deleteError=${encodeURIComponent('Please confirm that you understand this deletion is permanent.')}`);
  }

  if (!confirmEmail || confirmEmail !== String(currentUser.email || '').toLowerCase()) {
    redirect(`/dashboard/account-management?deleteError=${encodeURIComponent('Type your email address exactly to confirm deletion.')}`);
  }

  if (!currentPassword) {
    redirect(`/dashboard/account-management?deleteError=${encodeURIComponent('Enter your current password to confirm deletion.')}`);
  }

  let result;
  try {
    result = await auth.api.deleteUser({
      headers: await headers(),
      body: { password: currentPassword },
    });
  } catch (err) {
    console.error('deleteAccount error', err);
    redirect(`/dashboard/account-management?deleteError=${encodeURIComponent('Unable to delete the account right now.')}`);
  }

  if (!result || result.success !== true) {
    const message = result?.message === 'Verification email sent'
      ? 'Account deletion verification is not enabled for this flow.'
      : 'Unable to delete the account right now.';
    redirect(`/dashboard/account-management?deleteError=${encodeURIComponent(message)}`);
  }

  redirect('/login?deleted=1');
}

export async function approveTempleProfile(formData) {
  let redirectTarget = '/dashboard/admin?approveError=approval_failed';

  try {
    const adminUser = await requireTempleAdminUser();
    if (!adminUser) {
      redirectTarget = '/dashboard/admin?approveError=not_authorized';
    } else {
      const profileId = sanitizeString(formData.get('profileId'), MAX_ENTITY_ID_LENGTH);
      if (!profileId) {
        redirectTarget = '/dashboard/admin?approveError=invalid_profile';
      } else if (!checkRateLimit(adminUser.id, 'approveTempleProfile', 20)) {
        redirectTarget = '/dashboard/admin?approveError=rate_limited';
      } else {
        const profile = await prisma.user.findUnique({
          where: { id: profileId },
          select: { id: true, name: true, email: true, emailVerified: true, verificationStatus: true, role: true },
        });

        if (!profile || profile.role === USER_ROLES.TEMPLE_ADMIN) {
          redirectTarget = '/dashboard/admin?approveError=invalid_profile';
        } else if (profile.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED) {
          revalidatePath('/dashboard/admin');
          redirectTarget = '/dashboard/admin?approved=1&alreadyApproved=1';
        } else if (!profile.emailVerified) {
          redirectTarget = '/dashboard/admin?approveError=email_not_verified';
        } else {
          await prisma.user.update({
            where: { id: profileId },
            data: { verificationStatus: VERIFICATION_STATUSES.TEMPLE_VERIFIED },
          });

          try {
            const baseURL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
            const loginUrl = new URL('/login', baseURL).toString();
            await sendProfileApprovedEmail({
              to: profile.email,
              name: profile.name,
              url: loginUrl,
            });
          } catch (emailErr) {
            console.error('approveTempleProfile email error', emailErr);
          }

          revalidatePath('/dashboard/admin');
          revalidatePath('/dashboard');
          revalidatePath('/dashboard/discover');
          revalidatePath('/dashboard/profile');
          redirectTarget = '/dashboard/admin?approved=1';
        }
      }
    }
  } catch (err) {
    console.error('approveTempleProfile error', err);
    redirectTarget = err?.code === 'P2025'
      ? '/dashboard/admin?approveError=invalid_profile'
      : '/dashboard/admin?approveError=approval_failed';
  }

  redirect(redirectTarget);
}
export async function acceptConnection(connectionId) {
  const currentUser = await getCurrentUserForSession();
  const accessError = getMatchmakingAccessError(currentUser);
  if (accessError) return { success: false, error: accessError };

  const userId = currentUser.id;

  if (typeof connectionId !== 'string' || connectionId.length < 10 || connectionId.length > MAX_ENTITY_ID_LENGTH) {
    return { success: false, error: 'Invalid request' };
  }

  if (!checkRateLimit(userId, 'acceptConnection')) {
    return { success: false, error: 'Too many requests. Please wait.' };
  }

  try {
    const updated = await prisma.connection.updateMany({
      where: {
        id: connectionId,
        receiverId: userId,
        status: 'PENDING',
      },
      data: { status: 'ACCEPTED' },
    });

    if (updated.count === 0) {
      return { success: false, error: 'Invalid connection' };
    }

    revalidatePath('/dashboard');
    revalidatePath('/dashboard/requests');
    revalidatePath('/dashboard/messages');

    return { success: true };
  } catch (err) {
    console.error('acceptConnection error', err);
    return { success: false, error: 'Could not accept at this time.' };
  }
}

export async function declineConnection(connectionId) {
  const currentUser = await getCurrentUserForSession();
  const accessError = getMatchmakingAccessError(currentUser);
  if (accessError) return { success: false, error: accessError };

  const userId = currentUser.id;

  if (typeof connectionId !== 'string' || connectionId.length < 10 || connectionId.length > MAX_ENTITY_ID_LENGTH) {
    return { success: false, error: 'Invalid request' };
  }

  if (!checkRateLimit(userId, 'declineConnection')) {
    return { success: false, error: 'Too many requests. Please wait.' };
  }

  try {
    const updated = await prisma.connection.updateMany({
      where: {
        id: connectionId,
        receiverId: userId,
        status: 'PENDING',
      },
      data: { status: 'DECLINED' },
    });

    if (updated.count === 0) {
      return { success: false, error: 'Invalid connection' };
    }

    revalidatePath('/dashboard');
    revalidatePath('/dashboard/requests');

    return { success: true };
  } catch (err) {
    console.error('declineConnection error', err);
    return { success: false, error: 'Could not decline at this time.' };
  }
}

export async function sendMessage(connectionId, content) {
  const currentUser = await getCurrentUserForSession();
  const accessError = getMatchmakingAccessError(currentUser);
  if (accessError) return { success: false, error: accessError };

  const userId = currentUser.id;

  if (typeof connectionId !== 'string' || connectionId.length < 10 || connectionId.length > MAX_ENTITY_ID_LENGTH) {
    return { success: false, error: 'Invalid conversation' };
  }

  const safeContent = sanitizeString(content, 2000);
  if (!safeContent || safeContent.length === 0) {
    return { success: false, error: 'Message cannot be empty' };
  }

  if (!checkRateLimit(userId, 'sendMessage', 20, 30000)) {
    return { success: false, error: 'Sending too fast. Please wait a moment.' };
  }

  try {
    const conn = await prisma.connection.findFirst({
      where: {
        id: connectionId,
        status: 'ACCEPTED',
        OR: [
          { senderId: userId },
          { receiverId: userId },
        ],
      },
    });

    if (!conn) return { success: false, error: 'Not allowed to message this connection' };

    const newMessage = await prisma.message.create({
      data: {
        connectionId,
        senderId: userId,
        content: safeContent,
      },
      include: {
        sender: true,
      },
    });

    emitNewMessage(connectionId, newMessage);

    revalidatePath('/dashboard/messages');

    return { success: true };
  } catch (err) {
    console.error('sendMessage error', err);
    return { success: false, error: 'Unable to send message right now.' };
  }
}
