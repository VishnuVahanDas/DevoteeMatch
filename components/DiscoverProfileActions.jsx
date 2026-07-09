'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import ProfileReportBlockMenu from './ProfileReportBlockMenu';
import SaveProfileButton from './SaveProfileButton';

const STATUS_LABELS = {
  sent: 'Interest Sent',
  received: 'Interest Received',
  connected: 'Connected',
};

export default function DiscoverProfileActions({
  profileId,
  profileName,
  expressInterestAction,
  reportUserAction,
  blockUserAction,
  saveProfileAction,
  unsaveProfileAction,
  isSaved = false,
  interestState = 'available',
  isTempleAdmin = false,
}) {
  const [isExpressing, setIsExpressing] = useState(false);
  const [currentState, setCurrentState] = useState(interestState);

  if (isTempleAdmin) {
    return (
      <div className="flex justify-end">
        <Link
          href="/dashboard/discover"
          className="inline-flex items-center rounded-full border border-[#E8DFD0] px-5 py-2.5 text-sm hover:bg-[#FDF8F0]"
        >
          Back to Discover
        </Link>
      </div>
    );
  }

  const handleExpressInterest = async () => {
    if (!expressInterestAction || currentState !== 'available') return;

    setIsExpressing(true);
    try {
      const result = await expressInterestAction(profileId);
      if (result && result.success) {
        setCurrentState('sent');
        toast.success('Your interest has been offered with humility. They will be notified respectfully.');
      } else {
        toast.error((result && result.error) || 'Could not express interest.');
      }
    } catch (error) {
      toast.error('Something went wrong. Please try again.');
    } finally {
      setIsExpressing(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      {currentState === 'available' ? (
        <button
          type="button"
          onClick={handleExpressInterest}
          disabled={isExpressing}
          className="sacred-button sacred-button-primary px-5 py-2.5 rounded-full text-sm font-medium disabled:opacity-60"
        >
          {isExpressing ? 'Sending...' : 'Express Interest'}
        </button>
      ) : (
        <div className="inline-flex items-center rounded-full bg-[#E8DFD0] px-5 py-2.5 text-sm text-[#6B5B4F]">
          {STATUS_LABELS[currentState] || 'Interest Sent'}
        </div>
      )}

      <Link
        href="/dashboard/discover"
        className="inline-flex items-center rounded-full border border-[#E8DFD0] px-5 py-2.5 text-sm hover:bg-[#FDF8F0]"
      >
        Back to Discover
      </Link>

      {saveProfileAction && unsaveProfileAction ? (
        <SaveProfileButton
          profileId={profileId}
          initialSaved={isSaved}
          saveProfileAction={saveProfileAction}
          unsaveProfileAction={unsaveProfileAction}
          variant="full"
        />
      ) : null}

      {reportUserAction && blockUserAction ? (
        <ProfileReportBlockMenu
          profileId={profileId}
          profileName={profileName}
          reportUserAction={reportUserAction}
          blockUserAction={blockUserAction}
        />
      ) : null}
    </div>
  );
}
