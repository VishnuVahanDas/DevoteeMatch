'use server';

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';

const MAX_ENTITY_ID_LENGTH = 128;

// Simple in-memory rate limiter (per user, for writes), mirroring lib/actions.js.
const rateLimitStore = new Map();
function checkRateLimit(userId, key, max = 30, windowMs = 60000) {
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

function isValidEntityId(id) {
  return typeof id === 'string' && id.length >= 10 && id.length <= MAX_ENTITY_ID_LENGTH;
}

async function getCurrentUserForSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) return null;

  return prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true },
  });
}

export async function getMyNotifications() {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: currentUser.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return { success: true, data: notifications };
  } catch (err) {
    console.error('getMyNotifications error', err);
    return { success: false, error: 'Unable to load your notifications right now.' };
  }
}

/**
 * Unread notification count for the nav bell. Returns 0 for guests so it's
 * safe to call unconditionally from the dashboard layout.
 */
export async function getUnreadNotificationCount() {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) return 0;

  try {
    return await prisma.notification.count({
      where: { userId: currentUser.id, isRead: false },
    });
  } catch (err) {
    console.error('getUnreadNotificationCount error', err);
    return 0;
  }
}

export async function markNotificationRead(notificationId) {
  const currentUser = await getCurrentUserForSession();
  if (!currentUser) {
    return { success: false, error: 'Not authenticated' };
  }

  if (!isValidEntityId(notificationId)) {
    return { success: false, error: 'Invalid request' };
  }

  if (!checkRateLimit(currentUser.id, 'markNotificationRead', 60)) {
    return { success: false, error: 'Too many requests. Please wait a moment.' };
  }

  try {
    const updated = await prisma.notification.updateMany({
      where: { id: notificationId, userId: currentUser.id },
      data: { isRead: true },
    });

    if (updated.count === 0) {
      return { success: false, error: 'That notification is not available.' };
    }

    revalidatePath('/dashboard/notifications');
    revalidatePath('/dashboard');

    return { success: true };
  } catch (err) {
    console.error('markNotificationRead error', err);
    return { success: false, error: 'Unable to update this notification right now.' };
  }
}
