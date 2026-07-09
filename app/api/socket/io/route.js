import { Server } from "socket.io";
import { setIO } from "@/lib/socket";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isBlockedBetween } from "@/lib/report-actions";

let io;

export async function GET(req) {
  if (!io) {
    // @ts-expect-error
    const httpServer = req.socket.server;
    // Enforce single io instance even under HMR (use symbol on the underlying server)
    if (httpServer._devoteeSocketIO) {
      io = httpServer._devoteeSocketIO;
    } else {
      io = new Server(httpServer, {
        path: "/api/socket/io",
        addTrailingSlash: false,
        cors: {
          origin: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
          credentials: true,
        },
      });
      httpServer._devoteeSocketIO = io;
      setIO(io);

      io.on("connection", async (socket) => {
        try {
          // Authenticate using Better Auth session cookie
          const cookieHeader = socket.handshake.headers.cookie || "";
          const headers = new Headers({ cookie: cookieHeader });
          const session = await auth.api.getSession({ headers });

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
            const freshHeaders = new Headers({ cookie: freshCookie });
            const freshSession = await auth.api.getSession({ headers: freshHeaders });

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

            socket.join(`room-${connectionId}`);
            socket.data.currentConnectionId = connectionId;
            console.log(`User ${freshSession.user.id} joined room-${connectionId}`);
          });

          socket.on("leave-room", (connectionId) => {
            if (connectionId) {
              socket.leave(`room-${connectionId}`);
              if (socket.data.currentConnectionId === connectionId) {
                delete socket.data.currentConnectionId;
              }
            }
          });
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
  }

  return new Response(null, { status: 200 });
}

export const dynamic = "force-dynamic";
