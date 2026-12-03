import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { acceptConnection, declineConnection } from "@/lib/actions";
import Link from "next/link";
import { canAccessMatchmaking, getMatchmakingAccessState } from "@/lib/verification";
import TempleAccessNotice from "@/components/TempleAccessNotice";
import ViewProfileLink from "@/components/ViewProfileLink";
import LastSeenBadge from "@/components/LastSeenBadge";
import PresenceBadge from "@/components/PresenceBadge";

export const dynamic = 'force-dynamic';

export default async function ConnectionRequests() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return <div>Please log in.</div>;

  const userId = session.user.id;
  const currentUser = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!currentUser) {
    return <div>Error loading profile.</div>;
  }

  if (!canAccessMatchmaking(currentUser)) {
    const accessState = getMatchmakingAccessState(currentUser);
    return (
      <div>
        <div className="flex justify-between mb-6">
          <h1 className="text-3xl font-semibold tracking-tight">Connection Requests</h1>
          <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Overview</Link>
        </div>

        <TempleAccessNotice
          badge={accessState === "awaiting_temple_review" ? "Temple Review Pending" : "Profile Locked"}
          title="Connection requests unlock after temple review."
          description="You can continue completing your profile now. Interests, requests, and connections stay hidden until the temple administration verifies your profile details."
          primaryHref="/dashboard/profile"
          primaryLabel="Complete My Profile"
          secondaryHref="/dashboard"
          secondaryLabel="Back to Overview"
        />
      </div>
    );
  }

  const profileCardSelect = { select: { id: true, name: true, city: true, location: true, lastSeen: true } };

  const received = await prisma.connection.findMany({
    where: { receiverId: userId, status: 'PENDING' },
    include: { sender: profileCardSelect },
    orderBy: { createdAt: 'desc' },
  });

  const sent = await prisma.connection.findMany({
    where: { senderId: userId, status: 'PENDING' },
    include: { receiver: profileCardSelect },
    orderBy: { createdAt: 'desc' },
  });

  const accepted = await prisma.connection.findMany({
    where: {
      status: 'ACCEPTED',
      OR: [{ senderId: userId }, { receiverId: userId }],
    },
    include: { sender: profileCardSelect, receiver: profileCardSelect },
    orderBy: { updatedAt: 'desc' },
  });

  return (
    <div>
      <div className="flex justify-between mb-6">
        <h1 className="text-3xl font-semibold tracking-tight">Connection Requests</h1>
        <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Overview</Link>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <div className="sacred-card p-6 rounded-2xl">
          <h3 className="font-medium mb-4">Received ({received.length})</h3>
          {received.length > 0 ? (
            received.map((conn) => (
              <div key={conn.id} className="border-b border-[#E8DFD0] py-3 last:border-0">
                <div className="font-medium">{conn.sender.name}</div>
                <div className="text-xs text-[#6B5B4F]">{conn.sender.city || conn.sender.location}</div>
                <LastSeenBadge date={conn.sender.lastSeen} className="text-xs text-[#6B5B4F]/70" />
                <div className="flex flex-wrap gap-2 mt-2">
                  <ViewProfileLink userId={conn.sender.id} />
                  <form action={acceptConnection.bind(null, conn.id)}>
                    <button type="submit" className="text-xs px-3 py-1 bg-[#2E6B4A] text-white rounded-full">Accept</button>
                  </form>
                  <form action={declineConnection.bind(null, conn.id)}>
                    <button type="submit" className="text-xs px-3 py-1 border border-[#E8DFD0] rounded-full">Decline Respectfully</button>
                  </form>
                </div>
              </div>
            ))
          ) : <p className="text-sm text-[#6B5B4F]">No pending received interests.</p>}
        </div>

        <div className="sacred-card p-6 rounded-2xl">
          <h3 className="font-medium mb-4">Sent ({sent.length})</h3>
          {sent.length > 0 ? (
            sent.map((conn) => (
              <div key={conn.id} className="border-b border-[#E8DFD0] py-3 last:border-0">
                <div className="font-medium">{conn.receiver.name}</div>
                <div className="text-xs text-[#6B5B4F] mb-2">Interest sent • Awaiting response</div>
                <ViewProfileLink userId={conn.receiver.id} />
              </div>
            ))
          ) : <p className="text-sm text-[#6B5B4F]">No pending sent interests.</p>}
        </div>

        <div className="sacred-card p-6 rounded-2xl">
          <h3 className="font-medium mb-4">Mutual Matches ({accepted.length})</h3>
          {accepted.length > 0 ? (
            accepted.map((conn) => {
              const other = conn.sender.id === userId ? conn.receiver : conn.sender;
              return (
                <div key={conn.id} className="border-b border-[#E8DFD0] py-3 last:border-0">
                  <div className="font-medium">{other.name}</div>
                  <PresenceBadge userId={other.id} lastSeen={other.lastSeen} />
                  <div className="flex flex-wrap gap-2 mt-2 items-center">
                    <ViewProfileLink userId={other.id} />
                    <Link href="/dashboard/messages" className="text-xs text-[#9B2335] hover:underline">Begin Conversation →</Link>
                  </div>
                </div>
              );
            })
          ) : <p className="text-sm text-[#6B5B4F]">No mutual matches yet. Express interest on Discover!</p>}
        </div>
      </div>
    </div>
  );
}
