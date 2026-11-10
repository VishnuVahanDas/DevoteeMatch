'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Bookmark, BookmarkCheck } from 'lucide-react';

export default function SaveProfileButton({
  profileId,
  initialSaved = false,
  saveProfileAction,
  unsaveProfileAction,
  variant = 'icon',
}) {
  const [isSaved, setIsSaved] = useState(initialSaved);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  if (!saveProfileAction || !unsaveProfileAction) return null;

  const handleToggle = () => {
    startTransition(async () => {
      const action = isSaved ? unsaveProfileAction : saveProfileAction;
      const result = await action(profileId);
      if (result && result.success) {
        setIsSaved(!isSaved);
        toast.success(isSaved ? 'Removed from saved profiles.' : 'Profile saved.');
        // Refresh server data so counts (e.g. Discover's Saved tab) stay accurate.
        router.refresh();
      } else {
        toast.error((result && result.error) || 'Could not update saved profiles.');
      }
    });
  };

  if (variant === 'full') {
    return (
      <button
        type="button"
        onClick={handleToggle}
        disabled={isPending}
        aria-pressed={isSaved}
        className={`inline-flex items-center gap-1.5 rounded-full border px-5 py-2.5 text-sm font-medium disabled:opacity-60 ${
          isSaved
            ? 'border-[#9B2335] bg-[#FFF0F1] text-[#9B2335]'
            : 'border-[#E8DFD0] hover:bg-[#FDF8F0]'
        }`}
      >
        {isSaved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
        {isPending ? 'Updating...' : isSaved ? 'Saved' : 'Save'}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      aria-pressed={isSaved}
      aria-label={isSaved ? 'Unsave profile' : 'Save profile'}
      title={isSaved ? 'Unsave profile' : 'Save profile'}
      className={`inline-flex items-center justify-center rounded-full border w-9 h-9 flex-shrink-0 disabled:opacity-60 ${
        isSaved
          ? 'border-[#9B2335] bg-[#FFF0F1] text-[#9B2335]'
          : 'border-[#E8DFD0] text-[#6B5B4F] hover:bg-[#FDF8F0]'
      }`}
    >
      {isSaved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
    </button>
  );
}
