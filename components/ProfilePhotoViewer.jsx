'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Full-screen viewer for another devotee's approved photos.
 * Callers must only pass photos that the viewer is allowed to see
 * (PUBLIC_PROFILE_SELECT already filters on `approved: true`).
 */
function PhotoLightbox({ photos, startIndex, name, onClose }) {
  const [index, setIndex] = useState(startIndex);
  const touchStartX = useRef(null);
  const count = photos.length;

  const prev = useCallback(() => setIndex((i) => (i - 1 + count) % count), [count]);
  const next = useCallback(() => setIndex((i) => (i + 1) % count), [count]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, prev, next]);

  const photo = photos[index];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${name}'s photos`}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90"
      onClick={onClose}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || count < 2) return;
        const dx = e.changedTouches[0].clientX - touchStartX.current;
        touchStartX.current = null;
        if (dx > 50) prev();
        else if (dx < -50) next();
      }}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white text-2xl leading-none flex items-center justify-center hover:bg-white/25"
      >
        ×
      </button>

      {count > 1 && (
        <div className="absolute top-5 left-1/2 -translate-x-1/2 text-white/80 text-sm">
          {index + 1} / {count}
        </div>
      )}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo.url}
        alt={`${name}'s photo ${index + 1}`}
        onClick={(e) => e.stopPropagation()}
        className="max-w-[92vw] max-h-[85vh] object-contain rounded-lg select-none"
        draggable={false}
      />

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              prev();
            }}
            aria-label="Previous photo"
            className="absolute left-2 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 text-white text-2xl flex items-center justify-center hover:bg-white/25"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            aria-label="Next photo"
            className="absolute right-2 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 text-white text-2xl flex items-center justify-center hover:bg-white/25"
          >
            ›
          </button>
        </>
      )}
    </div>
  );
}

/** The large photo at the top of a profile; opens the viewer on click. */
export function ProfileMainPhoto({ src, photos = [], name }) {
  const [open, setOpen] = useState(false);
  const all = photos.length > 0 ? photos : [{ id: 'main', url: src }];
  const found = all.findIndex((p) => p.isPrimary || p.url === src);
  const startIndex = found >= 0 ? found : 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex-shrink-0 rounded-3xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9B2335]"
        aria-label={`View ${name}'s photos`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={name}
          className="w-36 h-36 rounded-3xl object-cover border border-[#E8DFD0] cursor-zoom-in"
        />
      </button>
      {open && (
        <PhotoLightbox photos={all} startIndex={startIndex} name={name} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

/** Gallery grid of a profile's photos; each one opens the viewer. */
export function ProfilePhotoGrid({ photos, name }) {
  const [openIndex, setOpenIndex] = useState(null);

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {photos.map((photo, idx) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => setOpenIndex(idx)}
            aria-label={`Open ${name}'s photo ${idx + 1}`}
            className={`group relative rounded-2xl overflow-hidden border-2 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9B2335] ${
              photo.isPrimary ? 'border-[#9B2335] ring-1 ring-[#9B2335]/20' : 'border-[#E8DFD0]'
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo.url}
              alt={`${name}'s photo ${idx + 1}`}
              className="w-full aspect-[3/4] object-cover transition-transform group-hover:scale-[1.03]"
            />
            {photo.isPrimary && (
              <div className="absolute bottom-2 left-2 bg-[#9B2335]/85 text-white text-[10px] font-medium px-2 py-0.5 rounded-full">
                Primary
              </div>
            )}
          </button>
        ))}
      </div>
      {openIndex !== null && (
        <PhotoLightbox
          photos={photos}
          startIndex={openIndex}
          name={name}
          onClose={() => setOpenIndex(null)}
        />
      )}
    </>
  );
}
