import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import Link from "next/link";
import MessageInput from "@/components/MessageInput";
import MessageThread from "@/components/MessageThread";
import { canAccessMatchmaking, getMatchmakingAccessState } from "@/lib/verification";
import TempleAccessNotice from "@/components/TempleAccessNotice";
import ViewProfileLink from "@/components/ViewProfileLink";
import PresenceBadge from "@/components/PresenceBadge";
import SeenTicks from "@/components/SeenTicks";
import { markConversationSeen } from "@/lib/socket";
import { toClientMessage } from "@/lib/message-format";

export const dynamic = 'force-dynamic';

export default async function Messages({ searchParams }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return <div>Please log in to view messages.</div>;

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
        <div className="flex justify-between mb-4">
          <h1 className="text-3xl font-semibold tracking-tight">Messages</h1>
          <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Overview</Link>
        </div>

        <TempleAccessNotice
          badge={accessState === "awaiting_temple_review" ? "Temple Review Pending" : "Profile Locked"}
          title="Messaging unlocks after temple review."
          description="You can continue completing your profile now. Direct messages stay hidden until the temple administration verifies your profile details."
          primaryHref="/dashboard/profile"
          primaryLabel="Complete My Profile"
          secondaryHref="/dashboard"
          secondaryLabel="Back to Overview"
        />
      </div>
    );
  }

  const params = await searchParams;
  const selectedConnectionId = params.connectionId;

  const connections = await prisma.connection.findMany({
    where: {
      status: 'ACCEPTED',
      OR: [
        { senderId: userId },
        { receiverId: userId },
      ],
    },
    include: {
      sender: { select: { id: true, name: true, lastSeen: true } },
      receiver: { select: { id: true, name: true, lastSeen: true } },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  let selectedConnection = null;
  let messages = [];

  if (selectedConnectionId) {
    selectedConnection = await prisma.connection.findFirst({
      where: {
        id: selectedConnectionId,
        status: 'ACCEPTED',
        OR: [{ senderId: userId }, { receiverId: userId }],
      },
      include: {
        sender: { select: { id: true, name: true, lastSeen: true } },
        receiver: { select: { id: true, name: true, lastSeen: true } },
      },
    });

    if (selectedConnection) {
      // Opening the thread means the user has seen everything the other person sent.
      // Membership was verified by the findFirst above. Failure here must never block
      // the conversation from loading, so it's best-effort.
      try {
        await markConversationSeen(selectedConnectionId, userId);
      } catch (err) {
        console.error('markConversationSeen error', err);
      }

      const rows = await prisma.message.findMany({
        where: { connectionId: selectedConnectionId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true, connectionId: true, senderId: true, content: true, createdAt: true,
          seenAt: true, editedAt: true, deletedAt: true,
        },
      });
      messages = rows.map(toClientMessage);
    }
  }

  const otherUser = selectedConnection 
    ? (selectedConnection.sender.id === userId ? selectedConnection.receiver : selectedConnection.sender)
    : null;

  // On mobile only one pane shows at a time: the conversation list, or (once a
  // connection is picked via ?connectionId=) the thread. Both panes stay visible
  // side-by-side from md upward, same as before.
  const showListOnMobile = !selectedConnectionId;

  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      <div className="flex justify-between mb-4">
        <h1 className="text-3xl font-semibold tracking-tight">Messages</h1>
        <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Overview</Link>
      </div>

      <div className="flex-1 flex border border-[#E8DFD0] rounded-2xl overflow-hidden bg-white">
        <div className={`w-full md:w-72 border-r border-[#E8DFD0] overflow-y-auto ${showListOnMobile ? 'block' : 'hidden md:block'}`}>
          <div className="p-4 border-b border-[#E8DFD0] font-medium text-sm">Your Sacred Connections</div>

          {connections.length > 0 ? (
            connections.map((conn) => {
              const other = conn.sender.id === userId ? conn.receiver : conn.sender;
              const lastMsg = conn.messages[0];
              const isSelected = conn.id === selectedConnectionId;

              return (
                <div
                  key={conn.id}
                  className={`px-4 py-3 border-b border-[#E8DFD0] hover:bg-[#FDF8F0] ${isSelected ? 'bg-[#FDF8F0]' : ''}`}
                >
                  <Link href={`/dashboard/messages?connectionId=${conn.id}`} className="block">
                    <div className="font-medium">{other.name}</div>
                    <PresenceBadge userId={other.id} lastSeen={other.lastSeen} className="text-xs text-[#6B5B4F]/70 flex" />
                    <div className="text-xs text-[#6B5B4F] truncate flex items-center gap-1">
                      {lastMsg && lastMsg.senderId === userId && !lastMsg.deletedAt && (
                        <SeenTicks seen={Boolean(lastMsg.seenAt)} className={`shrink-0 ${lastMsg.seenAt ? 'text-sky-600' : 'text-[#6B5B4F]/60'}`} />
                      )}
                      <span className={`truncate ${lastMsg?.deletedAt ? 'italic' : ''}`}>
                        {!lastMsg ? 'No messages yet' : lastMsg.deletedAt ? 'Message deleted' : lastMsg.content}
                      </span>
                    </div>
                  </Link>
                  <ViewProfileLink userId={other.id} className="inline-block mt-1 text-xs text-[#9B2335] hover:underline" />
                </div>
              );
            })
          ) : (
            <div className="p-4 text-sm text-[#6B5B4F]">
              No accepted connections yet.<br />
              Go to Discover to express interest.
            </div>
          )}
        </div>

        <div className={`flex-1 flex-col min-w-0 ${showListOnMobile ? 'hidden md:flex' : 'flex'}`}>
          {selectedConnection && otherUser ? (
            <>
              <div className="p-4 border-b border-[#E8DFD0] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Link
                    href="/dashboard/messages"
                    className="md:hidden shrink-0 text-sm text-[#9B2335] hover:underline"
                    aria-label="Back to conversations"
                  >
                    ← Back
                  </Link>
                  <div className="min-w-0">
                    <div className="font-medium truncate">Conversation with {otherUser.name}</div>
                    <PresenceBadge userId={otherUser.id} lastSeen={otherUser.lastSeen} />
                  </div>
                </div>
                <ViewProfileLink userId={otherUser.id} />
              </div>

              <MessageThread
                initialMessages={messages}
                connectionId={selectedConnection.id}
                currentUserId={userId}
              />

              <MessageInput connectionId={selectedConnection.id} messagingDisabled={currentUser.messagingDisabled} />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-[#6B5B4F] text-center px-4">
              Select a connection from the sidebar to start chatting.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
