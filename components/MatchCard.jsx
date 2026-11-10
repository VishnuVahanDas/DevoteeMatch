'use client';

import { useState } from 'react';
import { calculateCompatibility, getAge } from '@/lib/matching';
import { toast } from 'sonner';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EyeOff } from 'lucide-react';
import LastSeenBadge from '@/components/LastSeenBadge';
import SaveProfileButton from '@/components/SaveProfileButton';
import TempleRecommendationBadge from '@/components/TempleRecommendationBadge';

export default function MatchCard({
  match,
  currentUser,
  expressInterestAction,
  isSaved = false,
  saveProfileAction,
  unsaveProfileAction,
  isSuggested = false,
  hideProfileAction,
  unhideProfileAction,
  preferenceMatch = null,
}) {
  const router = useRouter();
  const [isExpressing, setIsExpressing] = useState(false);
  const [interestSent, setInterestSent] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [isHiding, setIsHiding] = useState(false);

  const age = getAge(match.dob);
  const compatibility = calculateCompatibility(currentUser, match);
  const isTempleAdmin = currentUser?.role === "temple_admin";

  const handleExpressInterest = async () => {
    if (!expressInterestAction) return;
    setIsExpressing(true);
    try {
      const result = await expressInterestAction(match.id);
      if (result && result.success) {
        setInterestSent(true);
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

  const handleHide = async () => {
    if (!hideProfileAction) return;
    setIsHiding(true);
    try {
      const result = await hideProfileAction(match.id);
      if (result && result.success) {
        setIsHidden(true);
        toast.success(`${match.name} hidden from Discover.`, {
          description: 'Find them under the "Not interested" tab.',
          action: unhideProfileAction
            ? {
                label: 'Undo',
                onClick: async () => {
                  const undo = await unhideProfileAction(match.id);
                  if (undo && undo.success) {
                    setIsHidden(false);
                    router.refresh();
                  } else {
                    toast.error((undo && undo.error) || 'Could not undo.');
                  }
                },
              }
            : undefined,
        });
        router.refresh();
      } else {
        toast.error((result && result.error) || 'Could not hide this profile.');
      }
    } catch (err) {
      toast.error('Something went wrong. Please try again.');
    } finally {
      setIsHiding(false);
    }
  };

  if (isHidden) return null;

  const badges = [];
  if (match.isInitiated) badges.push('Initiated');
  if (match.chantingRounds) badges.push(`${match.chantingRounds} rounds`);
  if (match.temple) badges.push(match.temple);

  return (
    <div className="sacred-card p-6 rounded-2xl flex flex-col">
      <div className="flex items-start gap-4 mb-4">
        {match.profilePhoto ? (
          <img 
            src={match.profilePhoto} 
            alt={match.name} 
            className="w-16 h-16 rounded-full object-cover border border-[#E8DFD0] flex-shrink-0" 
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-[#E8DFD0] flex items-center justify-center text-2xl flex-shrink-0">🙏</div>
        )}
        <div className="flex-1 min-w-0">
          {isSuggested && <TempleRecommendationBadge className="inline-flex items-center gap-1 rounded-full border border-[#C9A961]/40 bg-[#FFF7E6] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[1.2px] text-[#9B2335] mb-1" />}
          <div className="font-medium text-lg leading-snug break-words">{match.name}</div>
          <div className="text-sm text-[#6B5B4F]">{age} • {match.city || match.location || 'Location not set'}</div>
          {match.temple && <div className="text-xs text-[#9B2335] mt-0.5">{match.temple}</div>}
          <LastSeenBadge date={match.lastSeen} className="text-xs text-[#6B5B4F]/70 mt-0.5 block" />
          {preferenceMatch ? (
            <div className={`text-xs mt-1 font-medium ${preferenceMatch.preferredMet === preferenceMatch.preferredTotal ? 'text-[#2F6B3A]' : 'text-[#6B5B4F]'}`}>
              Matches {preferenceMatch.preferredMet} of {preferenceMatch.preferredTotal} preferences
            </div>
          ) : null}
        </div>
        <div className="text-right flex-shrink-0">
            <div className="match-score text-3xl font-semibold tabular-nums tracking-[-1px]">{compatibility}</div>
            <div className="text-[10px] text-[#6B5B4F] -mt-1">compat</div>
        </div>
      </div>

      <div className="flex items-start justify-between gap-2 mb-4">
        <div className="flex flex-wrap gap-1 min-w-0">
          {badges.slice(0, 3).map((badge, i) => (
            <span key={i} className="text-xs px-2 py-0.5 bg-[#FDF8F0] border border-[#E8DFD0] rounded-full text-[#6B5B4F] max-w-full truncate">
              {badge}
            </span>
          ))}
        </div>
        <div className="flex gap-1.5 flex-shrink-0">
          {!isTempleAdmin && saveProfileAction && unsaveProfileAction ? (
            <SaveProfileButton
              profileId={match.id}
              initialSaved={isSaved}
              saveProfileAction={saveProfileAction}
              unsaveProfileAction={unsaveProfileAction}
            />
          ) : null}
          {!isTempleAdmin && hideProfileAction ? (
            <button
              type="button"
              onClick={handleHide}
              disabled={isHiding}
              aria-label="Not interested — hide this profile"
              title="Not interested — hide this profile"
              className="inline-flex items-center justify-center rounded-full border border-[#E8DFD0] text-[#6B5B4F] hover:bg-[#FDF8F0] w-9 h-9 flex-shrink-0 disabled:opacity-60"
            >
              <EyeOff size={16} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-auto flex gap-2">
        <Link 
          href={`/dashboard/discover/${encodeURIComponent(match.id)}`} 
          className="flex-1 text-center text-sm border border-[#E8DFD0] hover:bg-[#FDF8F0] py-2 rounded-full"
        >
          View Profile
        </Link>
        
        {!isTempleAdmin ? (
          interestSent ? (
            <div className="flex-1 text-center text-sm bg-[#E8DFD0] text-[#6B5B4F] py-2 rounded-full">
              Interest Sent
            </div>
          ) : (
            <button 
              onClick={handleExpressInterest}
              disabled={isExpressing}
              className="flex-1 text-sm sacred-button sacred-button-primary py-2 rounded-full disabled:opacity-60"
            >
              {isExpressing ? "Sending..." : "Express Interest"}
            </button>
          )
        ) : null}
      </div>
    </div>
  );
}
