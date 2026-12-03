'use server';

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { USER_ROLES } from './verification';
import { PROFILE_VISIBILITY } from './profile-visibility';

// Simple in-memory rate limiter (per user, for writes), mirroring lib/actions.js.
const rateLimitStore = new Map();
function checkRateLimit(userId, key, max = 10, windowMs = 60000) {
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
 * Form action: switch the signed-in devotee's profile between public and private.
 * Expects a `visibility` field of "public" or "private".
 */
export async function setProfileVisibility(formData) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');

  const requested = String(formData.get('visibility') || '');
  if (requested !== PROFILE_VISIBILITY.PUBLIC && requested !== PROFILE_VISIBILITY.PRIVATE) {
    redirect('/dashboard/profile?visibility=invalid');
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });
  // Temple authority accounts are staff accounts, never matrimonial profiles.
  if (!user || user.role === USER_ROLES.TEMPLE_ADMIN) redirect('/dashboard/profile');

  if (!checkRateLimit(user.id, 'setProfileVisibility')) {
    redirect('/dashboard/profile?error=rate_limited');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { profileVisibility: requested },
  });

  revalidatePath('/dashboard', 'layout');
  redirect(`/dashboard/profile?visibility=${requested}`);
}
