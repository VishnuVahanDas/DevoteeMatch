'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Eye, EyeOff } from 'lucide-react';
import LastSeenBadge from '@/components/LastSeenBadge';

function HiddenProfileCard({ entry, unhideProfileAction, onUnhidden }) {
  const { profile, age, compatibility } = entry;
  const [isPending, startTransition] = useTransition();

  const handleUnhide = () => {
    startTransition(async () => {
      const result = await unhideProfileAction(profile.id);
      if (result && result.success) {
        toast.success(`${profile.name} will appear in Discover again.`);
        onUnhidden(profile.id);
      } else {
        toast.error((result && result.error) || 'Could not unhide this profile.');
      }
    });
  };

  return (
    <div className="sacred-card p-6 rounded-2xl flex flex-col">
      <div className="flex items-start gap-4 mb-4">
        {profile.profilePhoto ? (
          <img
            src={profile.profilePhoto}
            alt={profile.name}
            className="w-16 h-16 rounded-full object-cover border border-[#E8DFD0] flex-shrink-0 opacity-70"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-[#E8DFD0] flex items-center justify-center text-2xl flex-shrink-0">🙏</div>
        )}
        <div className="flex-1 min-w-0">
          <div className="font-medium text-lg truncate">{profile.name}</div>
          <div className="text-sm text-[#6B5B4F]">{age} • {profile.city || profile.location || 'Location not set'}</div>
          {profile.temple && <div className="text-xs text-[#9B2335] mt-0.5">{profile.temple}</div>}
          <LastSeenBadge date={profile.lastSeen} className="text-xs text-[#6B5B4F]/70 mt-0.5 block" />
        </div>
        <div className="text-right">
          <div className="match-score text-3xl font-semibold tabular-nums tracking-[-1px]">{compatibility}</div>
          <div className="text-[10px] text-[#6B5B4F] -mt-1">compat</div>
        </div>
      </div>

      <div className="mt-auto flex gap-2">
        <Link
          href={`/dashboard/discover/${encodeURIComponent(profile.id)}`}
          className="flex-1 text-center text-sm border border-[#E8DFD0] hover:bg-[#FDF8F0] py-2 rounded-full"
        >
          View Profile
        </Link>
        <button
          type="button"
          onClick={handleUnhide}
          disabled={isPending}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#9B2335] py-2 text-sm font-medium text-[#9B2335] hover:bg-[#FFF0F1] disabled:opacity-60"
        >
          <Eye size={14} />
          {isPending ? 'Restoring...' : 'Unhide'}
        </button>
      </div>
    </div>
  );
}

export default function HiddenProfilesSection({ initialHiddenProfiles = [], unhideProfileAction }) {
  const [hiddenProfiles, setHiddenProfiles] = useState(initialHiddenProfiles);
  const router = useRouter();

  const handleUnhidden = (profileId) => {
    setHiddenProfiles((prev) => prev.filter((entry) => entry.profile.id !== profileId));
    // Refresh server data so the tab counts update.
    router.refresh();
  };

  if (hiddenProfiles.length === 0) {
    return (
      <div className="sacred-card p-8 rounded-2xl text-center flex flex-col items-center gap-2">
        <EyeOff size={20} className="text-[#9B2335]" />
        <p className="text-[#6B5B4F]">
          You haven&apos;t hidden any profiles. Use &ldquo;Not interested&rdquo; on a profile in Discover to hide it from your matches.
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-4 text-sm text-[#6B5B4F]">
        These profiles are hidden from your Discover list only. They are not notified. Unhide to see them again.
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-6">
        {hiddenProfiles.map((entry) => (
          <HiddenProfileCard
            key={entry.hiddenRecordId}
            entry={entry}
            unhideProfileAction={unhideProfileAction}
            onUnhidden={handleUnhidden}
          />
        ))}
      </div>
    </div>
  );
}
