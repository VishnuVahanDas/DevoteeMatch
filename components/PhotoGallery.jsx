'use client';

import { useState, useRef, useEffect } from 'react';
import { toast } from 'sonner';

/**
 * PhotoGallery Component
 * Manages multi-photo upload, display, set-as-primary, delete, and drag-to-reorder.
 *
 * Props:
 *   photos        - Array of { id, url, isPrimary, order, approved }
 *                   (approved === false: awaiting temple review, hidden from others)
 *   uploadAction  - Server action for upload (receives FormData)
 *   setPrimaryAction - Server action (receives photoId string)
 *   deleteAction  - Server action (receives photoId string)
 *   reorderAction - Server action (receives photoIds array)
 *   maxPhotos     - Number (default 10)
 */
export default function PhotoGallery({
  photos = [],
  uploadAction,
  setPrimaryAction,
  deleteAction,
  reorderAction,
  maxPhotos = 10,
}) {
  const [photoList, setPhotoList] = useState(photos);
  const [uploading, setUploading] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    setPhotoList(photos);
  }, [photos]);

  const sortedPhotos = [...photoList].sort((a, b) => a.order - b.order);
  const primaryPhoto = sortedPhotos.find((p) => p.isPrimary);
  const others = sortedPhotos.filter((p) => !p.isPrimary);
  const galleryPhotos = primaryPhoto ? [primaryPhoto, ...others] : sortedPhotos;

  const handleUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const remaining = maxPhotos - photoList.length;
    const selected = Array.from(files).slice(0, remaining);

    if (selected.length === 0) {
      toast.error(`You can only add up to ${maxPhotos} photos.`);
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      selected.forEach((file) => fd.append('photos', file));

      const result = await uploadAction(fd);
      if (result.success) {
        toast.success(result.pendingReview
          ? `${selected.length} photo(s) uploaded. They will be visible to others after temple approval.`
          : `${selected.length} photo(s) uploaded.`);
        // Refresh is handled by revalidatePath in the action
      } else {
        toast.error(result.error || 'Upload failed.');
      }
    } catch (err) {
      toast.error('Upload failed. Please try again.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSetPrimary = async (photoId) => {
    try {
      const result = await setPrimaryAction(photoId);
      if (result.success) {
        toast.success('Primary photo updated.');
      } else {
        toast.error(result.error || 'Failed to update.');
      }
    } catch {
      toast.error('Failed to update primary photo.');
    }
  };

  const handleDelete = async (photoId) => {
    try {
      const result = await deleteAction(photoId);
      if (result.success) {
        toast.success('Photo deleted.');
      } else {
        toast.error(result.error || 'Failed to delete.');
      }
    } catch {
      toast.error('Failed to delete photo.');
    }
  };

  // Drag-to-reorder handlers
  const handleDragStart = (index) => {
    setDragIndex(index);
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    if (dragIndex === null || dragIndex === index) return;

    const reordered = [...galleryPhotos];
    const [moved] = reordered.splice(dragIndex, 1);
    reordered.splice(index, 0, moved);
    setPhotoList(reordered);
    setDragIndex(index);
  };

  const handleDragEnd = async () => {
    setDragIndex(null);
    // Recalculate order based on current display
    const currentList = photoList;
    const newOrder = currentList.map((p) => p.id);
    try {
      const result = await reorderAction(newOrder);
      if (!result.success) {
        toast.error('Failed to save order.');
      }
    } catch {
      toast.error('Failed to save order.');
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-sm font-medium">{photoList.length} / {maxPhotos} photos</p>
          <p className="text-xs text-[#6B5B4F] mt-0.5">Drag to reorder. First photo is your primary.</p>
        </div>
        <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium bg-[#9B2335] text-white hover:bg-[#8A1F2E] transition-colors">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M8 3v10M3 8h10" />
          </svg>
          Add Photos
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            multiple
            onChange={handleUpload}
            className="hidden"
            disabled={uploading || photoList.length >= maxPhotos}
          />
        </label>
      </div>

      {uploading && (
        <div className="mb-4 rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] px-4 py-3 text-sm text-[#6B5B4F] flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-[#9B2335] border-t-transparent rounded-full animate-spin" />
          Uploading...
        </div>
      )}

      {galleryPhotos.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#E8DFD0] p-12 text-center">
          <div className="text-4xl mb-3">🖼️</div>
          <p className="text-sm text-[#6B5B4F]">No photos yet. Click "Add Photos" to upload.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {galleryPhotos.map((photo, index) => (
            <div
              key={photo.id}
              draggable
              onDragStart={() => handleDragStart(index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragEnd={handleDragEnd}
              className={`group relative rounded-2xl overflow-hidden border-2 transition-all cursor-grab active:cursor-grabbing ${
                photo.isPrimary
                  ? 'border-[#9B2335] ring-2 ring-[#9B2335]/20'
                  : 'border-[#E8DFD0] hover:border-[#C4A97D]'
              } ${dragIndex === index ? 'opacity-50 scale-95' : ''}`}
            >
              <img
                src={photo.url}
                alt={`Photo ${index + 1}`}
                className="w-full aspect-[3/4] object-cover"
              />

              {/* Awaiting temple review */}
              {photo.approved === false && (
                <div className="absolute bottom-2 left-2 right-2 bg-[#FFF7E6]/95 text-[#9B5B17] text-[10px] font-medium px-2 py-1 rounded-full text-center">
                  Pending temple review
                </div>
              )}

              {/* Primary badge */}
              {photo.isPrimary && (
                <div className="absolute top-2 left-2 bg-[#9B2335] text-white text-[10px] font-medium px-2 py-0.5 rounded-full">
                  Primary
                </div>
              )}

              {/* Order number */}
              <div className="absolute top-2 right-2 bg-black/50 text-white text-[10px] w-5 h-5 rounded-full flex items-center justify-center">
                {index + 1}
              </div>

              {/* Hover actions (always visible on touch/mobile since there's no hover state) */}
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 max-md:opacity-100 transition-opacity flex items-center justify-center gap-2">
                {!photo.isPrimary && photo.approved !== false && (
                  <button
                    onClick={() => handleSetPrimary(photo.id)}
                    className="bg-white text-[#3E2C22] text-xs font-medium px-3 py-1.5 rounded-full hover:bg-[#FDF8F0] transition-colors"
                    title="Set as primary"
                  >
                    Set Primary
                  </button>
                )}
                <button
                  onClick={() => handleDelete(photo.id)}
                  className="bg-[#9B2335] text-white text-xs font-medium px-3 py-1.5 rounded-full hover:bg-[#8A1F2E] transition-colors"
                  title="Delete photo"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {photoList.length > 0 && (
        <p className="text-xs text-[#6B5B4F] mt-3">
          Drag photos to reorder. The first position will be your primary display photo.
        </p>
      )}
    </div>
  );
}
