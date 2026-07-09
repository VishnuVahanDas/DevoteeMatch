'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { ShieldOff, UserX } from 'lucide-react';

export default function BlockedUsersSection({ initialBlockedUsers = [], unblockUserAction }) {
  const [blockedUsers, setBlockedUsers] = useState(initialBlockedUsers);
  const [isPending, startTransition] = useTransition();
  const [pendingId, setPendingId] = useState(null);

  const handleUnblock = (blockedUserId) => {
    setPendingId(blockedUserId);
    startTransition(async () => {
      const result = await unblockUserAction(blockedUserId);
      if (result && result.success) {
        setBlockedUsers((prev) => prev.filter((b) => b.blockedUser.id !== blockedUserId));
        toast.success('User unblocked.');
      } else {
        toast.error((result && result.error) || 'Could not unblock this user.');
      }
      setPendingId(null);
    });
  };

  return (
    <section className="sacred-card mt-8 rounded-2xl p-8">
      <div className="mb-6">
        <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Privacy</div>
        <h2 className="text-2xl font-semibold tracking-tight">Blocked Users</h2>
        <p className="mt-1 text-sm text-[#6B5B4F]">
          Blocked devotees cannot see your profile, send you interest, or message you, and you won&apos;t see them either.
        </p>
      </div>

      {blockedUsers.length === 0 ? (
        <div className="rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] p-6 text-center text-sm text-[#6B5B4F] flex flex-col items-center gap-2">
          <UserX size={20} className="text-[#9B2335]" />
          You haven&apos;t blocked anyone.
        </div>
      ) : (
        <div className="space-y-3">
          {blockedUsers.map(({ blockedUser, createdAt }) => (
            <div
              key={blockedUser.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] px-5 py-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                {blockedUser.profilePhoto ? (
                  <img
                    src={blockedUser.profilePhoto}
                    alt={blockedUser.name}
                    className="w-12 h-12 rounded-full object-cover border border-[#E8DFD0] flex-shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#E8DFD0] flex items-center justify-center text-xl flex-shrink-0">
                    🙏
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-medium truncate">{blockedUser.name}</div>
                  <div className="text-xs text-[#6B5B4F] truncate">
                    {blockedUser.city || blockedUser.location || 'Location not shared'} • Blocked {new Date(createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handleUnblock(blockedUser.id)}
                  disabled={isPending && pendingId === blockedUser.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#9B5B17] px-4 py-2 text-xs font-medium text-[#9B5B17] hover:bg-[#FFF7E6] disabled:opacity-60"
                >
                  <ShieldOff size={13} />
                  {isPending && pendingId === blockedUser.id ? 'Unblocking...' : 'Unblock'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
