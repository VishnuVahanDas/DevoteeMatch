'use client';

import LastSeenBadge from '@/components/LastSeenBadge';
import { usePresence } from '@/components/PresenceProvider';

// "● Online" while a match has DevoteeMatch open, otherwise the usual "Last Active…".
export default function PresenceBadge({ userId, lastSeen, className = 'text-xs text-[#6B5B4F]/70' }) {
  const presence = usePresence(userId);

  if (presence?.online) {
    return (
      <span className={`inline-flex items-center gap-1.5 ${className}`} data-testid="presence-online">
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
        </span>
        <span className="font-medium text-green-700">Online</span>
      </span>
    );
  }

  // Prefer the live "went offline at" time over the possibly-stale DB value.
  return <LastSeenBadge date={presence?.lastSeen || lastSeen} className={className} />;
}
