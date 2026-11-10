import { prisma } from "./prisma.js";

// Stored on globalThis rather than a module-level variable: server.js loads this file
// as plain Node, while server actions / pages load Next's bundled copy of it. Those are
// two separate module instances, so a plain `let` set in one is invisible to the other.
const IO_KEY = Symbol.for("devoteematch.socket.io");

export function setIO(io) {
  globalThis[IO_KEY] = io;
}

export function getIO() {
  return globalThis[IO_KEY] || null;
}

export function emitNewMessage(connectionId, message) {
  const io = getIO();
  if (io) {
    io.to(`room-${connectionId}`).emit("new-message", message);
  }
}

export function emitMessageUpdated(connectionId, message) {
  const io = getIO();
  if (io) {
    io.to(`room-${connectionId}`).emit("message-updated", message);
  }
}

export function emitMessagesSeen(connectionId, readerId, seenAt) {
  const io = getIO();
  if (io) {
    io.to(`room-${connectionId}`).emit("messages-seen", {
      connectionId,
      readerId,
      seenAt: seenAt.toISOString(),
    });
  }
}

/**
 * Marks every unseen message in a conversation that was sent by the *other* person as
 * seen by `readerId`, then notifies the room so the sender's ticks update live.
 * Callers must already have verified that `readerId` belongs to this connection.
 */
export async function markConversationSeen(connectionId, readerId) {
  const seenAt = new Date();
  const { count } = await prisma.message.updateMany({
    where: { connectionId, senderId: { not: readerId }, seenAt: null },
    data: { seenAt },
  });
  if (count > 0) emitMessagesSeen(connectionId, readerId, seenAt);
  return count;
}

// Duplicated from lib/report-actions.js rather than imported: this module is loaded
// by server.js as plain Node (not through Next's bundler), and report-actions.js pulls
// in next/headers, next/cache, next/navigation and the "@/" alias, none of which resolve
// outside Next's own build/runtime. Only prisma.js is safe to import standalone here.
async function isBlockedBetween(userAId, userBId) {
  if (!userAId || !userBId) return false;
  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: userAId, blockedUserId: userBId },
        { blockerId: userBId, blockedUserId: userAId },
      ],
    },
    select: { id: true },
  });
  return Boolean(block);
}

// Separate from isBlockedBetween on purpose: blocking and admin-disabled messaging
// are independent controls with independent causes, so they're checked (and can be
// debugged) independently rather than folded into one query/condition.
async function isMessagingDisabledForEither(userAId, userBId) {
  if (!userAId || !userBId) return false;
  const disabledUser = await prisma.user.findFirst({
    where: {
      id: { in: [userAId, userBId] },
      messagingDisabled: true,
    },
    select: { id: true },
  });
  return Boolean(disabledUser);
}

// Same reasoning as above: can't import lib/auth.js standalone (it pulls in the "@/emails"
// alias), so session validation goes through Better Auth's own HTTP endpoint instead —
// same signature-verified session check every other part of the app trusts, just called
// over loopback rather than in-process.
async function getSessionForSocket(baseURL, cookieHeader) {
  if (!cookieHeader) return null;
  try {
    const res = await fetch(`${baseURL}/api/auth/get-session`, {
      headers: { cookie: cookieHeader },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.user ? data : null;
  } catch {
    return null;
  }
}

/**
 * Wires up auth + room membership handling for a Socket.IO server instance.
 * Called once from server.js after the Server is created, since Socket.IO needs
 * a raw http.Server to attach to — something App Router Route Handlers (Web
 * Request/Response, no `.socket`) can never provide.
 */
export function attachSocketHandlers(io, { baseURL }) {
  io.on("connection", async (socket) => {
    try {
      // Authenticate using Better Auth session cookie
      const cookieHeader = socket.handshake.headers.cookie || "";
      const session = await getSessionForSocket(baseURL, cookieHeader);

      if (!session?.user) {
        console.log("Socket auth failed - no valid session");
        socket.emit("auth-error", "Authentication required");
        socket.disconnect(true);
        return;
      }

      socket.data.user = session.user;
      console.log(`Socket connected: ${socket.id} user: ${session.user.id}`);

      // Register sensitive listeners ONLY after successful auth
      socket.on("join-room", async (connectionId) => {
        if (!connectionId || typeof connectionId !== "string") {
          socket.emit("auth-error", "Invalid connection ID");
          return;
        }

        // Fresh session + membership check on every join (not closed-over)
        const freshCookie = socket.handshake.headers.cookie || "";
        const freshSession = await getSessionForSocket(baseURL, freshCookie);

        if (!freshSession?.user) {
          socket.emit("auth-error", "Authentication required");
          return;
        }

        // Verify the user is part of this ACCEPTED connection
        const connection = await prisma.connection.findFirst({
          where: {
            id: connectionId,
            status: "ACCEPTED",
            OR: [
              { senderId: freshSession.user.id },
              { receiverId: freshSession.user.id },
            ],
          },
        });

        if (!connection) {
          socket.emit("auth-error", "Not authorized for this conversation");
          return;
        }

        const otherUserId = connection.senderId === freshSession.user.id
          ? connection.receiverId
          : connection.senderId;

        if (await isBlockedBetween(freshSession.user.id, otherUserId)) {
          socket.emit("auth-error", "Not authorized for this conversation");
          return;
        }

        // Independent check from the block check above: admin-disabled messaging
        // has nothing to do with blocking between the two users.
        if (await isMessagingDisabledForEither(freshSession.user.id, otherUserId)) {
          socket.emit("auth-error", "Messaging is currently disabled for your account");
          return;
        }

        socket.join(`room-${connectionId}`);
        socket.data.currentConnectionId = connectionId;
        console.log(`User ${freshSession.user.id} joined room-${connectionId}`);
        socket.emit("room-joined", connectionId);
      });

      // Recipient tells us they're looking at the thread (new message arrived while it
      // was open, or the tab became visible again). Only honoured for the room this
      // socket already joined, which went through the full membership/block checks above.
      socket.on("mark-seen", async (connectionId) => {
        if (
          typeof connectionId !== "string" ||
          socket.data.currentConnectionId !== connectionId ||
          !socket.rooms.has(`room-${connectionId}`)
        ) {
          return;
        }
        try {
          await markConversationSeen(connectionId, socket.data.user.id);
        } catch (err) {
          console.error("mark-seen error:", err);
        }
      });

      socket.on("leave-room", (connectionId) => {
        if (connectionId) {
          socket.leave(`room-${connectionId}`);
          if (socket.data.currentConnectionId === connectionId) {
            delete socket.data.currentConnectionId;
          }
        }
      });

      // The auth check above is an async HTTP round-trip, so the "join-room" listener
      // isn't registered the instant the socket connects. Tell the client once it's safe
      // to emit "join-room" instead of firing on the transport-level "connect" event,
      // which could race ahead of listener registration and be silently dropped.
      socket.emit("authenticated");
    } catch (err) {
      console.error("Socket connection auth error:", err);
      socket.emit("auth-error", "Authentication failed");
      socket.disconnect(true);
      return;
    }

    socket.on("disconnect", (reason) => {
      const userId = socket.data.user?.id || "unknown";
      console.log(`Socket disconnected: ${socket.id} user: ${userId} reason: ${reason}`);
    });
  });
}
