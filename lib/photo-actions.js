'use server';

import { auth } from './auth';
import { prisma } from './prisma';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { VERIFICATION_STATUSES } from './verification';

/**
 * Upload one or more profile photos (base64 encoded for demo).
 * First photo uploaded becomes primary automatically.
 */
export async function uploadPhotos(formData) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = session.user.id;

  try {
    const photoFiles = [];
    // formData can have multiple "photos" entries
    for (const [key, value] of formData.entries()) {
      if (key === 'photos' && value instanceof File && value.size > 0) {
        photoFiles.push(value);
      }
    }

    if (photoFiles.length === 0) {
      return { success: false, error: 'No valid image files provided.' };
    }

    const MAX_FILE_SIZE = 3 * 1024 * 1024; // 3 MB
    const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    const MAX_PHOTOS = 10;

    // Check count
    const existingCount = await prisma.profilePhoto.count({
      where: { userId },
    });

    if (existingCount + photoFiles.length > MAX_PHOTOS) {
      return { success: false, error: `You can have at most ${MAX_PHOTOS} photos.` };
    }

    // Once a profile is public, new photos stay hidden from other devotees until
    // a temple admin approves them (see lib/profile-revision-actions.js).
    const owner = await prisma.user.findUnique({
      where: { id: userId },
      select: { verificationStatus: true },
    });
    const needsReview = owner?.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED;

    // Check if user has any photos (to determine if first becomes primary)
    const hasExistingPhotos = existingCount > 0;

    const uploaded = [];

    for (const file of photoFiles) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        return { success: false, error: `Invalid file type: ${file.type}. Allowed: JPEG, PNG, GIF, WebP.` };
      }
      if (file.size > MAX_FILE_SIZE) {
        return { success: false, error: 'Each photo must be 3 MB or less.' };
      }

      const buffer = await file.arrayBuffer();
      const base64 = Buffer.from(buffer).toString('base64');
      const dataUrl = `data:${file.type};base64,${base64}`;

      // Get the next sort order
      const maxOrder = await prisma.profilePhoto.findFirst({
        where: { userId },
        orderBy: { order: 'desc' },
        select: { order: true },
      });

      const nextOrder = (maxOrder?.order ?? -1) + 1;
      const isPrimary = !needsReview && !hasExistingPhotos && uploaded.length === 0;

      const photo = await prisma.profilePhoto.create({
        data: {
          url: dataUrl,
          isPrimary,
          approved: !needsReview,
          order: nextOrder,
          userId,
        },
      });

      uploaded.push(photo);
    }

    // If first upload, also sync user.profilePhoto for backward compatibility
    if (!needsReview && !hasExistingPhotos && uploaded.length > 0) {
      await prisma.user.update({
        where: { id: userId },
        data: { profilePhoto: uploaded[0].url },
      });
    }

    revalidatePath('/dashboard/profile');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');
    revalidatePath('/');
    if (needsReview) revalidatePath('/dashboard/admin/changes');

    return { success: true, photos: uploaded, pendingReview: needsReview };
  } catch (err) {
    console.error('uploadPhotos error:', err?.message || err);
    return { success: false, error: 'Failed to upload photos.' };
  }
}

/**
 * Set a specific photo as the primary profile photo.
 */
export async function setPrimaryPhoto(photoId) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = session.user.id;

  if (typeof photoId !== 'string' || photoId.length < 10) {
    return { success: false, error: 'Invalid photo ID.' };
  }

  try {
    // Verify ownership
    const photo = await prisma.profilePhoto.findUnique({
      where: { id: photoId },
      select: { userId: true, url: true, approved: true },
    });

    if (!photo || photo.userId !== userId) {
      return { success: false, error: 'Photo not found.' };
    }

    if (!photo.approved) {
      return { success: false, error: 'This photo can be made primary once the temple approves it.' };
    }

    // Use a transaction to unset all and set one as primary
    await prisma.$transaction([
      prisma.profilePhoto.updateMany({
        where: { userId, isPrimary: true },
        data: { isPrimary: false },
      }),
      prisma.profilePhoto.update({
        where: { id: photoId },
        data: { isPrimary: true },
      }),
      // Sync the backward-compat field
      prisma.user.update({
        where: { id: userId },
        data: { profilePhoto: photo.url },
      }),
    ]);

    revalidatePath('/dashboard/profile');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');
    revalidatePath('/');

    return { success: true };
  } catch (err) {
    console.error('setPrimaryPhoto error:', err?.message || err);
    return { success: false, error: 'Failed to update primary photo.' };
  }
}

/**
 * Delete a specific profile photo.
 */
export async function deletePhoto(photoId) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = session.user.id;

  if (typeof photoId !== 'string' || photoId.length < 10) {
    return { success: false, error: 'Invalid photo ID.' };
  }

  try {
    const photo = await prisma.profilePhoto.findUnique({
      where: { id: photoId },
      select: { userId: true, isPrimary: true, approved: true },
    });

    if (!photo || photo.userId !== userId) {
      return { success: false, error: 'Photo not found.' };
    }

    await prisma.profilePhoto.delete({
      where: { id: photoId },
    });

    // If we deleted the primary, assign a new primary
    if (photo.isPrimary) {
      const nextPhoto = await prisma.profilePhoto.findFirst({
        where: { userId, approved: true },
        orderBy: { order: 'asc' },
        select: { id: true, url: true },
      });

      if (nextPhoto) {
        await prisma.profilePhoto.update({
          where: { id: nextPhoto.id },
          data: { isPrimary: true },
        });
        await prisma.user.update({
          where: { id: userId },
          data: { profilePhoto: nextPhoto.url },
        });
      } else {
        await prisma.user.update({
          where: { id: userId },
          data: { profilePhoto: null },
        });
      }
    }

    revalidatePath('/dashboard/profile');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');
    revalidatePath('/');
    if (!photo.approved) revalidatePath('/dashboard/admin/changes');

    return { success: true };
  } catch (err) {
    console.error('deletePhoto error:', err?.message || err);
    return { success: false, error: 'Failed to delete photo.' };
  }
}

/**
 * Reorder photos by providing an ordered array of photo IDs.
 */
export async function reorderPhotos(photoIds) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = session.user.id;

  if (!Array.isArray(photoIds) || photoIds.length === 0) {
    return { success: false, error: 'Invalid photo order.' };
  }

  try {
    // Verify all photos belong to user
    const userPhotos = await prisma.profilePhoto.findMany({
      where: { userId },
      select: { id: true },
    });

    const userPhotoIds = new Set(userPhotos.map((p) => p.id));
    for (const pid of photoIds) {
      if (!userPhotoIds.has(pid)) {
        return { success: false, error: 'Invalid photo in reorder list.' };
      }
    }

    // Update order in a transaction
    await prisma.$transaction(
      photoIds.map((pid, index) =>
        prisma.profilePhoto.update({
          where: { id: pid },
          data: { order: index },
        })
      )
    );

    revalidatePath('/dashboard/profile');
    revalidatePath('/dashboard/discover');
    revalidatePath('/dashboard/discover/[profileId]');

    return { success: true };
  } catch (err) {
    console.error('reorderPhotos error:', err?.message || err);
    return { success: false, error: 'Failed to reorder photos.' };
  }
}
