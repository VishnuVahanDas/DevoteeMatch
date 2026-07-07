'use client';

import { ShieldOff } from 'lucide-react';

export default function MarkUnverifiedProfileForm({ profileId, profileName, unverifyProfileAction }) {
  const handleSubmit = (event) => {
    const confirmed = window.confirm(
      `Mark ${profileName || 'this'}'s profile as unverified?\n\nThey will no longer be temple verified and their profile will move back to "Ready to Review" until you approve it again.`
    );
    if (!confirmed) {
      event.preventDefault();
    }
  };

  return (
    <form action={unverifyProfileAction} onSubmit={handleSubmit}>
      <input type="hidden" name="profileId" value={profileId} />
      <button
        type="submit"
        className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#9B5B17] px-5 py-3 text-sm font-medium text-[#9B5B17] transition-colors hover:bg-[#FFF7E6]"
      >
        <ShieldOff size={16} /> Mark as Unverified
      </button>
    </form>
  );
}
