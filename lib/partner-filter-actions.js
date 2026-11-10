'use server';

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { canAccessMatchmaking, USER_ROLES } from './verification';
import { parsePartnerFiltersFromFormData, mergePartnerFiltersIntoPreferences } from './partner-filters';

// Simple in-memory rate limiter (per user), mirroring lib/actions.js.
const rateLimitStore = new Map();
function checkRateLimit(userId, key, max = 20, windowMs = 60000) {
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

// Only these Discover quick-filter params are carried back after saving.
const QUICK_FILTER_PARAMS = ['location', 'initiated', 'minComp'];

function buildDiscoverUrl(formData, extra) {
  const params = new URLSearchParams();
  for (const key of QUICK_FILTER_PARAMS) {
    const value = formData.get(`return_${key}`);
    if (typeof value === 'string' && value && value.length <= 100) params.set(key, value);
  }
  for (const [key, value] of Object.entries(extra)) params.set(key, value);
  return `/dashboard/discover?${params.toString()}`;
}

export async function savePartnerFilters(formData) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, emailVerified: true, verificationStatus: true, preferences: true },
  });

  if (!user || user.role === USER_ROLES.TEMPLE_ADMIN || !canAccessMatchmaking(user)) {
    redirect('/dashboard/discover');
  }

  if (!checkRateLimit(user.id, 'savePartnerFilters')) {
    redirect(buildDiscoverUrl(formData, { filters: 'rate_limited' }));
  }

  const filters = parsePartnerFiltersFromFormData(formData);
  const preferences = mergePartnerFiltersIntoPreferences(user.preferences, filters);

  await prisma.user.update({
    where: { id: user.id },
    data: { preferences },
  });

  revalidatePath('/dashboard/discover');
  revalidatePath('/dashboard/profile');
  redirect(buildDiscoverUrl(formData, { filters: 'saved' }));
}
