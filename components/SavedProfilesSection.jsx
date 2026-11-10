'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Bookmark, BookmarkX } from 'lucide-react';
import LastSeenBadge from '@/components/LastSeenBadge';
import TempleRecommendationBadge from '@/components/TempleRecommendationBadge';

const STATUS_LABELS = {
  sent: 'Interest Sent',
  received: 'Interest Received',
  connected: 'Connected',
};

function SavedProfileCard({ entry, isTempleAdmin, unsaveProfileAction, expressInterestAction, onUnsaved }) {
  const { profile, age, compatibility, interestState, isSuggested } = entry;
  const [isPending, startTransition] = useTransition();
  const [isExpressing, setIsExpressing] = useState(false);
  const [currentInterestState, setCurrentInterestState] = useState(interestState);

  const handleUnsave = () => {
    startTransition(async () => {
      const result = await unsaveProfileAction(profile.id);
      if (result && result.success) {
        toast.success('Removed from saved profiles.');
        onUnsaved(profile.id);
      } else {
        toast.error((result && result.error) || 'Could not remove this profile.');
      }
    });
  };

  const handleExpressInterest = async () => {
    if (!expressInterestAction || currentInterestState !== 'available') return;
    setIsExpressing(true);
    try {
      const result = await expressInterestAction(profile.id);
      if (result && result.success) {
        setCurrentInterestState('sent');
        toast.success('Your interest has been offered with humility. They will be notified respectfully.');
      } else {
        toast.error((result && result.error) || 'Could not express interest.');
      }
    } catch (err) {
      toast.error('Something went wrong. Please try again.');
    } finally {
      setIsExpressing(false);
    }
  };

  return (
    <div className="sacred-card p-6 rounded-2xl flex flex-col">
      <div className="flex items-start gap-4 mb-4">
        {profile.profilePhoto ? (
          <img
            src={profile.profilePhoto}
            alt={profile.name}
            className="w-16 h-16 rounded-full object-cover border border-[#E8DFD0] flex-shrink-0"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-[#E8DFD0] flex items-center justify-center text-2xl flex-shrink-0">🙏</div>
        )}
        <div className="flex-1 min-w-0">
          {isSuggested && <TempleRecommendationBadge className="inline-flex items-center gap-1 rounded-full border border-[#C9A961]/40 bg-[#FFF7E6] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[1.2px] text-[#9B2335] mb-1" />}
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

      {profile.isInitiated || profile.chantingRounds ? (
        <div className="flex flex-wrap gap-1 mb-4">
          {profile.isInitiated && (
            <span className="text-xs px-2 py-0.5 bg-[#FDF8F0] border border-[#E8DFD0] rounded-full text-[#6B5B4F]">Initiated</span>
          )}
          {profile.chantingRounds && (
            <span className="text-xs px-2 py-0.5 bg-[#FDF8F0] border border-[#E8DFD0] rounded-full text-[#6B5B4F]">{profile.chantingRounds} rounds</span>
          )}
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap gap-2">
        <Link
          href={`/dashboard/discover/${encodeURIComponent(profile.id)}`}
          className="flex-1 text-center text-sm border border-[#E8DFD0] hover:bg-[#FDF8F0] py-2 rounded-full"
        >
          View Profile
        </Link>

        {!isTempleAdmin ? (
          currentInterestState !== 'available' ? (
            <div className="flex-1 text-center text-sm bg-[#E8DFD0] text-[#6B5B4F] py-2 rounded-full">
              {STATUS_LABELS[currentInterestState] || 'Connected'}
            </div>
          ) : (
            <button
              onClick={handleExpressInterest}
              disabled={isExpressing}
              className="flex-1 text-sm sacred-button sacred-button-primary py-2 rounded-full disabled:opacity-60"
            >
              {isExpressing ? 'Sending...' : 'Express Interest'}
            </button>
          )
        ) : null}

        <button
          type="button"
          onClick={handleUnsave}
          disabled={isPending}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#9B2335] px-4 py-2 text-xs font-medium text-[#9B2335] hover:bg-[#FFF0F1] disabled:opacity-60"
        >
          <BookmarkX size={13} />
          {isPending ? 'Removing...' : 'Unsave'}
        </button>
      </div>
    </div>
  );
}

export default function SavedProfilesSection({
  initialSavedProfiles = [],
  isTempleAdmin = false,
  unsaveProfileAction,
  expressInterestAction,
}) {
  const [savedProfiles, setSavedProfiles] = useState(initialSavedProfiles);
  const router = useRouter();

  const handleUnsaved = (profileId) => {
    setSavedProfiles((prev) => prev.filter((entry) => entry.profile.id !== profileId));
    // Refresh server data so tab counts (e.g. on Discover) stay accurate.
    router.refresh();
  };

  if (savedProfiles.length === 0) {
    return (
      <div className="sacred-card p-8 rounded-2xl text-center flex flex-col items-center gap-2">
        <Bookmark size={20} className="text-[#9B2335]" />
        <p className="text-[#6B5B4F]">You haven&apos;t saved any profiles yet. Save profiles from Discover to review them later.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-6">
      {savedProfiles.map((entry) => (
        <SavedProfileCard
          key={entry.savedRecordId}
          entry={entry}
          isTempleAdmin={isTempleAdmin}
          unsaveProfileAction={unsaveProfileAction}
          expressInterestAction={expressInterestAction}
          onUnsaved={handleUnsaved}
        />
      ))}
    </div>
  );
}
