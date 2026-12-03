'use server';

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { emitNewMessage, emitMessageUpdated } from './socket';
import { canEditMessage, toClientMessage } from './message-format.js';
import { sendProfileApprovedEmail } from '@/emails/send.js';
import { USER_ROLES, VERIFICATION_STATUSES, canAccessMatchmaking } from './verification.js';
import { canViewProfile } from './profile-visibility.js';
import { buildDisplayName } from './name';
import { parsePartnerFiltersFromFormData, getPartnerFilters, mergePartnerFiltersIntoPreferences } from './partner-filters';
import { normalizeIndianMobile, isValidIndianMobile } from './mobile';
import { logAdminProfileApproval, logAdminProfileUnverify, logAdminProfileDeletion, logAdminMessagingToggle, logAdminProfileView } from './admin-audit';
import { isBlockedBetween } from './report-actions';
import { calculateMatchScore } from './matching';
import { buildComparableProfile, COMPARE_PROFILE_SELECT } from './profile-comparison';
import { dismissSuggestionsBetween } from './suggestion-actions';
import { buildRevisionChanges } from './profile-revision';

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

/**
 * Sanitize a string: strip HTML tags, trim whitespace, and cap length.
 * This prevents stored XSS by removing any HTML/script content before storage.
 */
function sanitizeString(val, maxLen = 500) {
  if (typeof val !== 'string') return '';
  // Strip all HTML tags to prevent stored XSS
  const noHtml = val.replace(/<[^>]*>/g, '');
  // Decode common HTML entities to prevent double-encoding issues
  const decoded = noHtml
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/');
  return decoded.trim().slice(0, maxLen);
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
      mobile: true,
      role: true,
      emailVerified: true,
      verificationStatus: true,
      preferences: true,
      messagingDisabled: true,
      profileVisibility: true,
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

export async function searchUsersByContact(query) {
  const adminUser = await requireTempleAdminUser();
  if (!adminUser) {
    return { success: false, error: 'You do not have permission to search profiles.' };
  }

  if (!checkRateLimit(adminUser.id, 'searchUsersByContact', 30, 60000)) {
    return { success: false, error: 'Too many search requests. Please wait a moment and try again.' };
  }

  const trimmed = sanitizeString(query, 200);
  if (!trimmed) {
    return { success: true, data: [] };
  }

  // Mobile numbers are stored normalized (digits only, no +91/91 prefix) by updateMobileNumber,
  // so the search input needs the same normalization to match on a partial number.
  const normalizedMobile = normalizeIndianMobile(trimmed);
  const hasMobileDigits = /\d/.test(normalizedMobile);

  const results = await prisma.user.findMany({
    where: {
      role: { not: USER_ROLES.TEMPLE_ADMIN },
      OR: [
        ...(hasMobileDigits ? [{ mobile: { contains: normalizedMobile } }] : []),
        { email: { contains: trimmed, mode: 'insensitive' } },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 25,
    select: {
      id: true,
      name: true,
      email: true,
      mobile: true,
      profilePhoto: true,
      verificationStatus: true,
      city: true,
      location: true,
      createdAt: true,
    },
  });

  return { success: true, data: results };
}

const INTERACTION_PAGE_SIZE = 20;
const CONNECTION_STATUSES = ['PENDING', 'ACCEPTED', 'DECLINED'];

const CONNECTION_PARTICIPANT_SELECT = {
  id: true,
  name: true,
  email: true,
  mobile: true,
  profilePhoto: true,
  verificationStatus: true,
};

function buildInteractionWhere(filters = {}) {
  const where = {};

  const status = normalizeOption(filters.status, CONNECTION_STATUSES, '');
  if (status) where.status = status;

  const from = filters.dateFrom ? new Date(filters.dateFrom) : null;
  const to = filters.dateTo ? new Date(filters.dateTo) : null;
  const hasValidFrom = from && !Number.isNaN(from.getTime());
  const hasValidTo = to && !Number.isNaN(to.getTime());
  if (hasValidFrom || hasValidTo) {
    where.createdAt = {};
    if (hasValidFrom) where.createdAt.gte = from;
    if (hasValidTo) {
      // Treat the "to" date as inclusive of the whole day.
      const endOfDay = new Date(to);
      endOfDay.setHours(23, 59, 59, 999);
      where.createdAt.lte = endOfDay;
    }
  }

  const trimmedSearch = sanitizeString(filters.search, 200);
  if (trimmedSearch) {
    // Mobile numbers are stored normalized (see searchUsersByContact), so the
    // search input needs the same normalization to match on a partial number.
    const normalizedMobile = normalizeIndianMobile(trimmedSearch);
    const hasMobileDigits = /\d/.test(normalizedMobile);
    const participantFilter = {
      OR: [
        { name: { contains: trimmedSearch, mode: 'insensitive' } },
        { email: { contains: trimmedSearch, mode: 'insensitive' } },
        ...(hasMobileDigits ? [{ mobile: { contains: normalizedMobile } }] : []),
      ],
    };
    where.OR = [
      { sender: participantFilter },
      { receiver: participantFilter },
    ];
  }

  return where;
}

/**
 * Read-only reporting view for temple admins: paginated list of Connections
 * (interest expressed between two profiles), with optional status/date/search filters.
 */
export async function getInteractionOverview(filters = {}) {
  const adminUser = await requireTempleAdminUser();
  if (!adminUser) {
    return { success: false, error: 'You do not have permission to view interactions.' };
  }

  if (!checkRateLimit(adminUser.id, 'getInteractionOverview', 60, 60000)) {
    return { success: false, error: 'Too many requests. Please wait a moment and try again.' };
  }

  const page = Math.max(1, safeParseInt(filters.page, 1, 100000) || 1);
  const pageSize = INTERACTION_PAGE_SIZE;
  const where = buildInteractionWhere(filters);

  const [connections, totalCount] = await Promise.all([
    prisma.connection.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        sender: { select: CONNECTION_PARTICIPANT_SELECT },
        receiver: { select: CONNECTION_PARTICIPANT_SELECT },
      },
    }),
    prisma.connection.count({ where }),
  ]);

  return {
    success: true,
    data: connections,
    pagination: {
      page,
      pageSize,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    },
  };
}

/**
 * Same shape as getInteractionOverview, restricted to mutual matches (ACCEPTED),
 * since that's the view admins reach for when they want to see successful matches.
 */
export async function getMatchedProfiles(filters = {}) {
  return getInteractionOverview({ ...filters, status: 'ACCEPTED' });
}

export async function getInteractionStats() {
  const adminUser = await requireTempleAdminUser();
  if (!adminUser) {
    return { success: false, error: 'You do not have permission to view interaction statistics.' };
  }

  if (!checkRateLimit(adminUser.id, 'getInteractionStats', 60, 60000)) {
    return { success: false, error: 'Too many requests. Please wait a moment and try again.' };
  }

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [total, pending, accepted, declined, last7Days, last30Days] = await Promise.all([
    prisma.connection.count(),
    prisma.connection.count({ where: { status: 'PENDING' } }),
    prisma.connection.count({ where: { status: 'ACCEPTED' } }),
    prisma.connection.count({ where: { status: 'DECLINED' } }),
    prisma.connection.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
    prisma.connection.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
  ]);

  return {
    success: true,
    data: { total, pending, accepted, declined, last7Days, last30Days },
  };
}

const MAX_COMPARE_PROFILES = 4;

/**
 * Read-only: temple admins select 2-4 profiles and get a consistent,
 * category-grouped shape for each plus pairwise compatibility scores between
 * them (via lib/matching.js, so it stays in sync with Discover's scoring).
 * No Connection or profile data is created/modified here.
 */
export async function compareProfiles(userIds) {
  const adminUser = await requireTempleAdminUser();
  if (!adminUser) {
    return { success: false, error: 'You do not have permission to compare profiles.' };
  }

  if (!checkRateLimit(adminUser.id, 'compareProfiles', 30, 60000)) {
    return { success: false, error: 'Too many requests. Please wait a moment and try again.' };
  }

  if (!Array.isArray(userIds)) {
    return { success: false, error: 'Select at least 2 profiles to compare.' };
  }

  const ids = [...new Set(userIds)].filter(
    (id) => typeof id === 'string' && id.length >= 10 && id.length <= MAX_ENTITY_ID_LENGTH
  );

  if (ids.length < 2) {
    return { success: false, error: 'Select at least 2 profiles to compare.' };
  }
  if (ids.length > MAX_COMPARE_PROFILES) {
    return { success: false, error: `You can compare up to ${MAX_COMPARE_PROFILES} profiles at a time.` };
  }

  const users = await prisma.user.findMany({
    where: { id: { in: ids }, role: { not: USER_ROLES.TEMPLE_ADMIN } },
    select: COMPARE_PROFILE_SELECT,
  });

  if (users.length < 2) {
    return { success: false, error: 'Not enough valid profiles were found to compare.' };
  }

  // Preserve the order the admin selected them in.
  const orderedUsers = ids.map((id) => users.find((u) => u.id === id)).filter(Boolean);

  orderedUsers.forEach((user) => logAdminProfileView(adminUser, user.id));

  const profiles = orderedUsers.map(buildComparableProfile);

  const matchScores = [];
  for (let i = 0; i < orderedUsers.length; i++) {
    for (let j = i + 1; j < orderedUsers.length; j++) {
      const { score, breakdown } = calculateMatchScore(orderedUsers[i], orderedUsers[j]);
      matchScores.push({ userIds: [orderedUsers[i].id, orderedUsers[j].id], score, breakdown });
    }
  }

  return { success: true, data: { profiles, matchScores } };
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
    select: { id: true, role: true, emailVerified: true, verificationStatus: true, profileVisibility: true },
  });

  if (!receiver || !canAccessMatchmaking(receiver)) {
    return { success: false, error: 'That profile is not available for matching right now.' };
  }

  // Profile visibility: private profiles, and private senders, can only reach
  // temple-suggested profiles (existing connections are caught below anyway).
  if (!(await canViewProfile(currentUser, receiver))) {
    return { success: false, error: 'That profile is not available for matching right now.' };
  }

  if (await isBlockedBetween(senderId, receiverId)) {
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
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect('/login');
  }

  const userId = session.user.id;

  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user || user.role === USER_ROLES.TEMPLE_ADMIN) {
    redirect('/dashboard/profile');
  }

  if (!checkRateLimit(userId, 'updateProfile', 5)) {
    redirect('/dashboard/profile?error=rate_limited');
  }

  try {
    // --- Basic fields (stored directly on User model) ---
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
    const location = sanitizeString(formData.get('location'), 80);
    const height = sanitizeString(formData.get('height'), 40);
    const education = sanitizeString(formData.get('education'), 200);
    const profession = sanitizeString(formData.get('profession'), 200);
    const yearsPractice = safeParseInt(formData.get('yearsPractice'), 0, 100);
    const sadhanaDetails = sanitizeString(formData.get('sadhanaDetails'), 2000);
    // Diksha year only applies to initiated devotees; force null otherwise even if a stray value is posted.
    const dikshaYear = isInitiated ? safeParseInt(formData.get('dikshaYear'), 1900, new Date().getFullYear()) : null;

    // --- Load existing preferences to preserve anything not being updated ---
    const existingPrefs = user.preferences && typeof user.preferences === 'object'
      ? JSON.parse(JSON.stringify(user.preferences))
      : {};

    // --- Build profileQuestionnaire ---
    const existingQuestionnaire = existingPrefs.profileQuestionnaire || {};

    // Basic
    existingQuestionnaire.basic = {
      ...(existingQuestionnaire.basic || {}),
      motherTongue: motherTongue || existingQuestionnaire.basic?.motherTongue || '',
      surname: surname || existingQuestionnaire.basic?.surname || '',
    };

    // Contact Person
    existingQuestionnaire.contactPerson = {
      name: sanitizeString(formData.get('contactPersonName'), 120) || existingQuestionnaire.contactPerson?.name || '',
      email: sanitizeString(formData.get('contactPersonEmail'), 160) || existingQuestionnaire.contactPerson?.email || '',
      phone: sanitizeString(formData.get('contactPersonPhone'), 40) || existingQuestionnaire.contactPerson?.phone || '',
      visibility: normalizeOption(formData.get('contactVisibility'), ['public', 'temple_admin'], 'temple_admin') || existingQuestionnaire.contactPerson?.visibility || 'temple_admin',
    };

    // Location
    existingQuestionnaire.location = {
      country: country || existingQuestionnaire.location?.country || '',
      city: city || existingQuestionnaire.location?.city || '',
      state: sanitizeString(formData.get('state'), 80) || existingQuestionnaire.location?.state || '',
      pincode: sanitizeString(formData.get('pincode'), 20) || existingQuestionnaire.location?.pincode || '',
    };

    // Education (from RepeatableTable JSON string)
    const educationJson = formData.get('educationJson');
    const educationRows = educationJson ? normalizeRepeatableRows(String(educationJson), [
      { name: 'degree', maxLen: 200 },
      { name: 'institute', maxLen: 200 },
      { name: 'startYear', type: 'int', min: 1900, max: 2100 },
      { name: 'endYear', type: 'int', min: 1900, max: 2100 },
    ]) : (existingQuestionnaire.education || []);
    existingQuestionnaire.education = educationRows;

    // Career (from RepeatableTable JSON string)
    const careerJson = formData.get('careerJson');
    const careerRows = careerJson ? normalizeRepeatableRows(String(careerJson), [
      { name: 'employmentType', maxLen: 80 },
      { name: 'designation', maxLen: 200 },
      { name: 'startYear', type: 'int', min: 1900, max: 2100 },
      { name: 'endYear', type: 'int', min: 1900, max: 2100 },
      { name: 'workingCity', maxLen: 120 },
      { name: 'annualSalary', type: 'int', min: 0, max: 1000000000 },
    ]) : (existingQuestionnaire.career || []);
    existingQuestionnaire.career = careerRows;

    // Physical
    existingQuestionnaire.physical = {
      height: height || existingQuestionnaire.physical?.height || '',
      weight: sanitizeString(formData.get('weight'), 40) || existingQuestionnaire.physical?.weight || '',
      complexion: sanitizeString(formData.get('complexion'), 60) || existingQuestionnaire.physical?.complexion || '',
      disability: sanitizeString(formData.get('disability'), 200) || existingQuestionnaire.physical?.disability || '',
    };

    // Hobbies
    existingQuestionnaire.hobbies = {
      music: sanitizeString(formData.get('music'), 200) || existingQuestionnaire.hobbies?.music || '',
      dance: sanitizeString(formData.get('dance'), 200) || existingQuestionnaire.hobbies?.dance || '',
      movie: sanitizeString(formData.get('movie'), 200) || existingQuestionnaire.hobbies?.movie || '',
      interest: sanitizeString(formData.get('interest'), 200) || existingQuestionnaire.hobbies?.interest || '',
      books: sanitizeString(formData.get('books'), 200) || existingQuestionnaire.hobbies?.books || '',
      tvShow: sanitizeString(formData.get('tvShow'), 200) || existingQuestionnaire.hobbies?.tvShow || '',
      fitnessActivity: sanitizeString(formData.get('fitnessActivity'), 200) || existingQuestionnaire.hobbies?.fitnessActivity || '',
      dressStyle: sanitizeString(formData.get('dressStyle'), 200) || existingQuestionnaire.hobbies?.dressStyle || '',
      sports: sanitizeString(formData.get('sports'), 200) || existingQuestionnaire.hobbies?.sports || '',
      drink: sanitizeString(formData.get('drink'), 60) || existingQuestionnaire.hobbies?.drink || '',
      smoke: sanitizeString(formData.get('smoke'), 60) || existingQuestionnaire.hobbies?.smoke || '',
      diet: sanitizeString(formData.get('diet'), 200) || existingQuestionnaire.hobbies?.diet || '',
    };

    // Family
    existingQuestionnaire.family = {
      fatherName: sanitizeString(formData.get('fatherName'), 120) || existingQuestionnaire.family?.fatherName || '',
      fatherOccupation: sanitizeString(formData.get('fatherOccupation'), 120) || existingQuestionnaire.family?.fatherOccupation || '',
      motherName: sanitizeString(formData.get('motherName'), 120) || existingQuestionnaire.family?.motherName || '',
      motherOccupation: sanitizeString(formData.get('motherOccupation'), 120) || existingQuestionnaire.family?.motherOccupation || '',
      brothers: safeParseInt(formData.get('brothers'), 0, 50) ?? existingQuestionnaire.family?.brothers ?? null,
      sisters: safeParseInt(formData.get('sisters'), 0, 50) ?? existingQuestionnaire.family?.sisters ?? null,
    };

    // Social & Astrological
    existingQuestionnaire.socialAstro = {
      gotra: sanitizeString(formData.get('gotra'), 100) || existingQuestionnaire.socialAstro?.gotra || '',
      caste: sanitizeString(formData.get('caste'), 100) || existingQuestionnaire.socialAstro?.caste || '',
      birthTime: sanitizeString(formData.get('birthTime'), 20) || existingQuestionnaire.socialAstro?.birthTime || '',
      birthCountry: sanitizeString(formData.get('birthCountry'), 100) || existingQuestionnaire.socialAstro?.birthCountry || '',
      birthState: sanitizeString(formData.get('birthState'), 100) || existingQuestionnaire.socialAstro?.birthState || '',
      birthCity: sanitizeString(formData.get('birthCity'), 100) || existingQuestionnaire.socialAstro?.birthCity || '',
      birthDate: sanitizeString(formData.get('birthDate'), 20) || existingQuestionnaire.socialAstro?.birthDate || '',
      manglikStatus: normalizeOption(formData.get('manglikStatus'), ['yes', 'no'], '') || existingQuestionnaire.socialAstro?.manglikStatus || '',
    };

    // Spiritual
    existingQuestionnaire.spiritual = {
      temple: temple || existingQuestionnaire.spiritual?.temple || '',
      counsellorName: sanitizeString(formData.get('counsellorName'), 120) || existingQuestionnaire.spiritual?.counsellorName || '',
      counsellorNumber: sanitizeString(formData.get('counsellorNumber'), 40) || existingQuestionnaire.spiritual?.counsellorNumber || '',
      fourPrinciples: normalizeOption(formData.get('fourPrinciples'), ['yes', 'no'], '') || existingQuestionnaire.spiritual?.fourPrinciples || '',
      chantingRounds: chantingRounds ?? existingQuestionnaire.spiritual?.chantingRounds ?? null,
      chantingSince: sanitizeString(formData.get('chantingSince'), 100) || existingQuestionnaire.spiritual?.chantingSince || '',
      templeAttendance: normalizeOption(formData.get('templeAttendance'), ['regular', 'casual', 'occasional', 'rarely'], '') || existingQuestionnaire.spiritual?.templeAttendance || '',
      spiritualMasterName: sanitizeString(formData.get('spiritualMasterName'), 120) || existingQuestionnaire.spiritual?.spiritualMasterName || '',
      initiationStatus: normalizeOption(formData.get('initiationStatus'), ['not_yet', 'aspiring', 'first', 'second'], '') || existingQuestionnaire.spiritual?.initiationStatus || '',
      isInitiated: isInitiated ?? existingQuestionnaire.spiritual?.isInitiated ?? false,
    };

    // --- Build partnerPreferences ---
    // Age, height, marital status, mother tongue, education, community and
    // gotra come from the shared Must match / Preferred filter fields.
    const existingPartnerPrefs = existingPrefs.partnerPreferences || {};

    const prefsWithOtherFields = {
      ...existingPrefs,
      profileQuestionnaire: existingQuestionnaire,
      partnerPreferences: {
        ...existingPartnerPrefs,
        weight: sanitizeString(formData.get('preferredWeight'), 60) || existingPartnerPrefs.weight || '',
        annualIncome: sanitizeString(formData.get('preferredAnnualIncome'), 100) || existingPartnerPrefs.annualIncome || '',
        disabilityStatus: sanitizeString(formData.get('preferredDisabilityStatus'), 100) || existingPartnerPrefs.disabilityStatus || '',
        professionArea: sanitizeString(formData.get('preferredProfessionArea'), 200) || existingPartnerPrefs.professionArea || '',
      },
    };

    const filtersSubmitted = formData.has('pf_age_priority');
    const partnerFilters = filtersSubmitted
      ? parsePartnerFiltersFromFormData(formData)
      : getPartnerFilters(existingPrefs);
    const updatedPreferences = mergePartnerFiltersIntoPreferences(prefsWithOtherFields, partnerFilters);

    // Clean up empty values
    const cleanedPreferences = compactObject(updatedPreferences);

    // --- Handle legacy profile photo upload (single file) ---
    let profilePhotoValue = undefined;
    const photoFile = formData.get('profilePhoto');
    if (photoFile && typeof photoFile === 'object' && photoFile instanceof File && photoFile.size > 0) {
      if (photoFile.size <= 3 * 1024 * 1024 && photoFile.type.startsWith('image/')) {
        const buffer = await photoFile.arrayBuffer();
        const base64 = Buffer.from(buffer).toString('base64');
        profilePhotoValue = `data:${photoFile.type};base64,${base64}`;
      }
    }

    const profileFields = {
      name: buildDisplayName(firstName, surname) || undefined,
      bio: bio || undefined,
      spiritualName: spiritualName || undefined,
      maritalStatus: maritalStatus || undefined,
      temple: temple || undefined,
      chantingRounds: chantingRounds ?? undefined,
      isInitiated,
      country: country || undefined,
      city: city || undefined,
      location: location || city || undefined,
      height: height || undefined,
      education: education || undefined,
      profession: profession || undefined,
      sadhanaDetails: sadhanaDetails || undefined,
      yearsPractice,
      dikshaYear,
    };

    let savedState = 'saved=1';

    if (user.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED) {
      // Public profile: keep showing the temple-approved values. Reviewed edits
      // wait in a ProfileRevision; partner preferences (private search settings)
      // still apply immediately.
      const changes = buildRevisionChanges(user, profileFields, cleanedPreferences.profileQuestionnaire);

      const livePreferences = { ...cleanedPreferences };
      const approvedQuestionnaire = user.preferences?.profileQuestionnaire;
      if (approvedQuestionnaire === undefined) {
        delete livePreferences.profileQuestionnaire;
      } else {
        livePreferences.profileQuestionnaire = approvedQuestionnaire;
      }

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: userId },
          data: { preferences: livePreferences },
        });

        const pending = await tx.profileRevision.findFirst({
          where: { userId, status: 'PENDING' },
          select: { id: true },
        });

        if (changes && pending) {
          await tx.profileRevision.update({ where: { id: pending.id }, data: { changes } });
        } else if (changes) {
          await tx.profileRevision.create({ data: { userId, changes } });
        } else if (pending) {
          // The user edited their way back to the approved profile.
          await tx.profileRevision.delete({ where: { id: pending.id } });
        }
      });

      if (changes) savedState = 'saved=pending';
    } else {
      // Not public yet — the whole profile is reviewed at temple approval, so
      // write straight through (and drop any stale revision from before an unverify).
      await prisma.$transaction([
        prisma.user.update({
          where: { id: userId },
          data: {
            ...profileFields,
            preferences: cleanedPreferences,
            ...(profilePhotoValue !== undefined ? { profilePhoto: profilePhotoValue } : {}),
          },
        }),
        prisma.profileRevision.deleteMany({ where: { userId, status: 'PENDING' } }),
      ]);
    }

    // Revalidate ALL paths that could display user data
    revalidatePath('/dashboard');
    revalidatePath('/dashboard/profile');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');
    revalidatePath('/dashboard/admin');
    revalidatePath('/dashboard/admin/changes');
    revalidatePath('/');
    redirect(`/dashboard/profile?${savedState}`);
  } catch (err) {
    console.error('updateProfile error:', err?.message || err);
    if (err && typeof err === 'object' && 'digest' in err) {
      throw err;
    }
    redirect('/dashboard/profile?error=save_failed');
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

export async function updateMobileNumber(formData) {
  const currentUser = await getCurrentUserForSession();

  if (!currentUser) {
    redirect('/login');
  }

  const userId = currentUser.id;

  if (!checkRateLimit(userId, 'updateMobileNumber', 5)) {
    redirect(`/dashboard/account-management?mobileError=${encodeURIComponent('Too many attempts. Please wait a moment.')}`);
  }

  const mobile = normalizeIndianMobile(getRawString(formData.get('mobile')));

  if (!isValidIndianMobile(mobile)) {
    redirect(`/dashboard/account-management?mobileError=${encodeURIComponent('Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.')}`);
  }

  const existing = await prisma.user.findFirst({
    where: { mobile, NOT: { id: userId } },
    select: { id: true },
  });

  if (existing) {
    redirect(`/dashboard/account-management?mobileError=${encodeURIComponent('This mobile number is already in use by another account.')}`);
  }

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { mobile },
    });

    revalidatePath('/dashboard/account-management');
    redirect('/dashboard/account-management?mobileUpdated=1');
  } catch (err) {
    if (err && typeof err === 'object' && 'digest' in err) {
      throw err;
    }
    if (err?.code === 'P2002') {
      redirect(`/dashboard/account-management?mobileError=${encodeURIComponent('This mobile number is already in use by another account.')}`);
    }
    console.error('updateMobileNumber error', err);
    redirect(`/dashboard/account-management?mobileError=${encodeURIComponent('Unable to update your mobile number right now.')}`);
  }
}

export async function requestEmailChange(formData) {
  const currentUser = await getCurrentUserForSession();

  if (!currentUser) {
    redirect('/login');
  }

  const userId = currentUser.id;

  if (!checkRateLimit(userId, 'requestEmailChange', 5)) {
    redirect(`/dashboard/account-management?emailChangeError=${encodeURIComponent('Too many attempts. Please wait a moment.')}`);
  }

  const newEmail = sanitizeString(formData.get('newEmail'), 160).toLowerCase();

  if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
    redirect(`/dashboard/account-management?emailChangeError=${encodeURIComponent('Enter a valid email address.')}`);
  }

  if (newEmail === String(currentUser.email || '').toLowerCase()) {
    redirect(`/dashboard/account-management?emailChangeError=${encodeURIComponent('This is already your current email address.')}`);
  }

  try {
    await auth.api.changeEmail({
      headers: await headers(),
      body: {
        newEmail,
        callbackURL: '/dashboard/account-management?emailChanged=1',
      },
    });

    redirect('/dashboard/account-management?emailChangeRequested=1');
  } catch (err) {
    if (err && typeof err === 'object' && 'digest' in err) {
      throw err;
    }
    console.error('requestEmailChange error', err);
    const message = err?.body?.message || 'Unable to request an email change right now.';
    redirect(`/dashboard/account-management?emailChangeError=${encodeURIComponent(message)}`);
  }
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

  if (currentUser.role === USER_ROLES.TEMPLE_ADMIN) {
    const authorityCount = await prisma.user.count({ where: { role: USER_ROLES.TEMPLE_ADMIN } });
    if (authorityCount <= 1) {
      redirect(`/dashboard/account-management?deleteError=${encodeURIComponent('You are the only temple authority. Add another temple authority before deleting this account.')}`);
    }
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
          // A full temple review covers every photo on the profile, including
          // any held back from an earlier period of being public.
          await prisma.$transaction([
            prisma.user.update({
              where: { id: profileId },
              data: { verificationStatus: VERIFICATION_STATUSES.TEMPLE_VERIFIED },
            }),
            prisma.profilePhoto.updateMany({
              where: { userId: profileId, approved: false },
              data: { approved: true },
            }),
          ]);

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

          // Audit log the approval
          logAdminProfileApproval(adminUser, profile.id, profile.email);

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

export async function unverifyTempleProfile(formData) {
  let redirectTarget = '/dashboard/admin?unverifyError=unverify_failed';

  try {
    const adminUser = await requireTempleAdminUser();
    if (!adminUser) {
      redirectTarget = '/dashboard/admin?unverifyError=not_authorized';
    } else {
      const profileId = sanitizeString(formData.get('profileId'), MAX_ENTITY_ID_LENGTH);

      if (!profileId || profileId === adminUser.id) {
        // Reject missing ids and block an admin from unverifying their own logged-in account here.
        redirectTarget = '/dashboard/admin?unverifyError=invalid_profile';
      } else if (!checkRateLimit(adminUser.id, 'unverifyTempleProfile', 20)) {
        redirectTarget = '/dashboard/admin?unverifyError=rate_limited';
      } else {
        const profile = await prisma.user.findUnique({
          where: { id: profileId },
          select: { id: true, email: true, verificationStatus: true, role: true },
        });

        if (!profile || profile.role === USER_ROLES.TEMPLE_ADMIN) {
          redirectTarget = '/dashboard/admin?unverifyError=invalid_profile';
        } else if (profile.verificationStatus !== VERIFICATION_STATUSES.TEMPLE_VERIFIED) {
          redirectTarget = '/dashboard/admin?unverifyError=not_verified';
        } else {
          await prisma.user.update({
            where: { id: profileId },
            data: { verificationStatus: VERIFICATION_STATUSES.VERIFIED },
          });

          logAdminProfileUnverify(adminUser, profile.id, profile.email);

          revalidatePath('/dashboard/admin');
          revalidatePath('/dashboard');
          revalidatePath('/dashboard/discover');
          revalidatePath('/dashboard/profile');
          redirectTarget = '/dashboard/admin?unverified=1';
        }
      }
    }
  } catch (err) {
    console.error('unverifyTempleProfile error', err);
    redirectTarget = err?.code === 'P2025'
      ? '/dashboard/admin?unverifyError=invalid_profile'
      : '/dashboard/admin?unverifyError=unverify_failed';
  }

  redirect(redirectTarget);
}

export async function permanentlyDeleteTempleProfile(formData) {
  let redirectTarget = '/dashboard/admin?deleteError=delete_failed';

  try {
    const adminUser = await requireTempleAdminUser();
    if (!adminUser) {
      redirectTarget = '/dashboard/admin?deleteError=not_authorized';
    } else {
      const profileId = sanitizeString(formData.get('profileId'), MAX_ENTITY_ID_LENGTH);

      if (!profileId || profileId === adminUser.id) {
        // Reject missing ids and block an admin from deleting their own logged-in account here.
        redirectTarget = '/dashboard/admin?deleteError=invalid_profile';
      } else if (!checkRateLimit(adminUser.id, 'permanentlyDeleteTempleProfile', 10)) {
        redirectTarget = '/dashboard/admin?deleteError=rate_limited';
      } else {
        const profile = await prisma.user.findUnique({
          where: { id: profileId },
          select: { id: true, email: true, role: true },
        });

        if (!profile || profile.role === USER_ROLES.TEMPLE_ADMIN) {
          redirectTarget = '/dashboard/admin?deleteError=invalid_profile';
        } else {
          await prisma.$transaction(async (tx) => {
            // Mirrors the cleanup Better Auth runs in lib/auth.js's deleteUser afterDelete hook,
            // since this admin-initiated path doesn't go through that flow.
            await tx.verification.deleteMany({ where: { value: profile.id } });
            // ProfilePhoto, Connection, Message, Session, and Account rows all cascade
            // via onDelete: Cascade in prisma/schema.prisma.
            await tx.user.delete({ where: { id: profile.id } });
          });

          logAdminProfileDeletion(adminUser, profile.id, profile.email);

          revalidatePath('/dashboard/admin');
          revalidatePath('/dashboard');
          revalidatePath('/dashboard/discover');
          redirectTarget = '/dashboard/admin?deleted=1';
        }
      }
    }
  } catch (err) {
    console.error('permanentlyDeleteTempleProfile error', err);
    redirectTarget = err?.code === 'P2025'
      ? '/dashboard/admin?deleteError=invalid_profile'
      : '/dashboard/admin?deleteError=delete_failed';
  }

  redirect(redirectTarget);
}

/**
 * Admin-only: enable or disable messaging access for a specific user.
 * Independent of verification status, blocks, and connections — only affects
 * the messaging enforcement points in sendMessage() and lib/socket.js.
 */
export async function setMessagingEnabled(userId, enabled, reason) {
  const adminUser = await requireTempleAdminUser();
  if (!adminUser) {
    return { success: false, error: 'You do not have permission to change messaging access.' };
  }

  if (typeof userId !== 'string' || userId.length < 10 || userId.length > MAX_ENTITY_ID_LENGTH) {
    return { success: false, error: 'Invalid profile' };
  }

  if (typeof enabled !== 'boolean') {
    return { success: false, error: 'Invalid request' };
  }

  if (!checkRateLimit(adminUser.id, 'setMessagingEnabled', 20)) {
    return { success: false, error: 'Too many attempts. Please wait a moment and try again.' };
  }

  const safeReason = enabled ? null : (sanitizeString(reason, 500) || null);

  try {
    const profile = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true },
    });

    if (!profile || profile.role === USER_ROLES.TEMPLE_ADMIN) {
      return { success: false, error: 'This profile is not available to update.' };
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        messagingDisabled: !enabled,
        messagingDisabledReason: safeReason,
        messagingDisabledAt: enabled ? null : new Date(),
      },
    });

    logAdminMessagingToggle(adminUser, profile.id, profile.email, enabled, safeReason);

    revalidatePath('/dashboard/admin');

    return { success: true };
  } catch (err) {
    console.error('setMessagingEnabled error', err);
    return { success: false, error: 'Unable to update messaging access right now.' };
  }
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
    const pending = await prisma.connection.findFirst({
      where: { id: connectionId, receiverId: userId, status: 'PENDING' },
      select: { senderId: true },
    });

    if (!pending) {
      return { success: false, error: 'Invalid connection' };
    }

    if (await isBlockedBetween(userId, pending.senderId)) {
      return { success: false, error: 'Invalid connection' };
    }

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

    // A mutual match just formed, so any "Recommended by Temple" badge
    // between these two is now redundant. Best-effort: never fails accept.
    await dismissSuggestionsBetween(userId, pending.senderId);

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

// Loads a message the current user sent, inside an ACCEPTED connection they belong to.
// Returns null for anything else so callers can't probe other people's messages.
async function findOwnMessage(messageId, userId) {
  if (typeof messageId !== 'string' || messageId.length < 10 || messageId.length > MAX_ENTITY_ID_LENGTH) {
    return null;
  }
  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      senderId: userId,
      connection: {
        status: 'ACCEPTED',
        OR: [{ senderId: userId }, { receiverId: userId }],
      },
    },
    include: { connection: { select: { senderId: true, receiverId: true } } },
  });
  return message;
}

export async function editMessage(messageId, content) {
  const currentUser = await getCurrentUserForSession();
  const accessError = getMatchmakingAccessError(currentUser);
  if (accessError) return { success: false, error: accessError };

  if (currentUser.messagingDisabled) {
    return { success: false, error: 'Messaging is currently disabled for your account' };
  }

  const userId = currentUser.id;
  const safeContent = sanitizeString(content, 2000);
  if (!safeContent || safeContent.length === 0) {
    return { success: false, error: 'Message cannot be empty' };
  }

  if (!checkRateLimit(userId, 'editMessage', 20, 30000)) {
    return { success: false, error: 'Too many edits. Please wait a moment.' };
  }

  try {
    const message = await findOwnMessage(messageId, userId);
    if (!message) return { success: false, error: 'Message not found' };
    if (!canEditMessage(message)) {
      return { success: false, error: 'This message can no longer be edited' };
    }

    const otherUserId = message.connection.senderId === userId
      ? message.connection.receiverId
      : message.connection.senderId;
    if (await isBlockedBetween(userId, otherUserId)) {
      return { success: false, error: 'Not allowed to message this connection' };
    }

    if (safeContent === message.content) return { success: true };

    const updated = await prisma.message.update({
      where: { id: message.id },
      data: { content: safeContent, editedAt: new Date() },
    });

    emitMessageUpdated(updated.connectionId, toClientMessage(updated));
    revalidatePath('/dashboard/messages');

    return { success: true, message: toClientMessage(updated) };
  } catch (err) {
    console.error('editMessage error', err);
    return { success: false, error: 'Unable to edit message right now.' };
  }
}

// Soft delete: the text stays in the database (so reported abuse can still be reviewed)
// but toClientMessage() never sends it to either participant again. Deliberately allowed
// even when messaging is disabled or the users are blocked — removing your own words
// should always be possible.
export async function deleteMessage(messageId) {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) return { success: false, error: 'Please log in again.' };

  const userId = currentUser.id;

  if (!checkRateLimit(userId, 'deleteMessage', 20, 30000)) {
    return { success: false, error: 'Too many requests. Please wait a moment.' };
  }

  try {
    const message = await findOwnMessage(messageId, userId);
    if (!message) return { success: false, error: 'Message not found' };
    if (message.deletedAt) return { success: true };

    const updated = await prisma.message.update({
      where: { id: message.id },
      data: { deletedAt: new Date() },
    });

    emitMessageUpdated(updated.connectionId, toClientMessage(updated));
    revalidatePath('/dashboard/messages');

    return { success: true, message: toClientMessage(updated) };
  } catch (err) {
    console.error('deleteMessage error', err);
    return { success: false, error: 'Unable to delete message right now.' };
  }
}

export async function sendMessage(connectionId, content) {
  const currentUser = await getCurrentUserForSession();
  const accessError = getMatchmakingAccessError(currentUser);
  if (accessError) return { success: false, error: accessError };

  // Independent of matchmaking access: an admin can disable messaging for a
  // specific account without touching verification status.
  if (currentUser.messagingDisabled) {
    return { success: false, error: 'Messaging is currently disabled for your account' };
  }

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

    const otherUserId = conn.senderId === userId ? conn.receiverId : conn.senderId;
    if (await isBlockedBetween(userId, otherUserId)) {
      return { success: false, error: 'Not allowed to message this connection' };
    }

    const newMessage = await prisma.message.create({
      data: {
        connectionId,
        senderId: userId,
        content: safeContent,
      },
    });

    emitNewMessage(connectionId, toClientMessage(newMessage));

    revalidatePath('/dashboard/messages');

    return { success: true };
  } catch (err) {
    console.error('sendMessage error', err);
    return { success: false, error: 'Unable to send message right now.' };
  }
}
