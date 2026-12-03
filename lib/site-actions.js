'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { auth } from './auth';
import { prisma } from './prisma';
import { USER_ROLES } from './verification.js';
import { SITE_SETTING_ID, invalidateSiteStatusCache, readSiteStatus } from './site-status.js';
import { logAdminSiteStatusChange } from './admin-audit';

const MAX_MAINTENANCE_MESSAGE_LENGTH = 500;

async function requireTempleAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true },
  });

  return user?.role === USER_ROLES.TEMPLE_ADMIN ? user : null;
}

/**
 * Opens DevoteeMatch to the public. One-way: afterwards only maintenance mode
 * can close the site again.
 */
export async function launchSite() {
  const admin = await requireTempleAdmin();
  if (!admin) {
    return { success: false, error: 'Only a temple admin can launch the site.' };
  }

  const current = await readSiteStatus();
  if (current.launched) {
    return { success: true, alreadyLaunched: true, launchedAt: current.launchedAt?.toISOString() ?? null };
  }

  const now = new Date();
  const row = await prisma.siteSetting.upsert({
    where: { id: SITE_SETTING_ID },
    create: { id: SITE_SETTING_ID, launched: true, launchedAt: now, launchedById: admin.id },
    update: { launched: true, launchedAt: now, launchedById: admin.id, maintenanceMode: false },
  });

  invalidateSiteStatusCache();
  logAdminSiteStatusChange(admin, 'launch_site', 'DevoteeMatch launched to the public');
  revalidatePath('/', 'layout');

  return { success: true, alreadyLaunched: false, launchedAt: row.launchedAt?.toISOString() ?? null };
}

/**
 * Turns maintenance mode on or off (only after launch). Form fields:
 * `enabled` ("1" | "0") and an optional `message` shown to visitors.
 */
export async function setMaintenanceMode(formData) {
  const admin = await requireTempleAdmin();
  if (!admin) {
    return { success: false, error: 'Only a temple admin can change maintenance mode.' };
  }

  const current = await readSiteStatus();
  if (!current.launched) {
    return { success: false, error: 'The site has not been launched yet.' };
  }

  const enabled = formData.get('enabled') === '1';
  const rawMessage = formData.get('message');
  const message = typeof rawMessage === 'string'
    ? rawMessage.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, MAX_MAINTENANCE_MESSAGE_LENGTH)
    : '';

  await prisma.siteSetting.update({
    where: { id: SITE_SETTING_ID },
    data: {
      maintenanceMode: enabled,
      maintenanceMessage: enabled ? (message || null) : null,
    },
  });

  invalidateSiteStatusCache();
  logAdminSiteStatusChange(
    admin,
    enabled ? 'enable_maintenance' : 'disable_maintenance',
    enabled ? `Maintenance mode on${message ? ` (message: ${message})` : ''}` : 'Maintenance mode off'
  );
  revalidatePath('/', 'layout');

  return { success: true, maintenanceMode: enabled };
}
