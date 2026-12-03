import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { setIO, attachSocketHandlers } from "./lib/socket.js";

try {
  process.loadEnvFile(".env");
} catch (error) {
  if (error.code !== "ENOENT") {
    throw error;
  }
}

const port = parseInt(process.env.PORT || "3000", 10);
const dev = process.env.NODE_ENV !== "production";
const baseURL = `http://127.0.0.1:${port}`;

// After a Server Action calls redirect(), Next renders the target page by
// fetching it with the user's cookies. Without this it fetches
// http://<public host>/..., nginx 301s that to https, and fetch drops the
// cookie on the cross-origin redirect — so the page renders logged-out and
// the dashboard layout bounces the user to /login. Point it at this process.
process.env.__NEXT_PRIVATE_ORIGIN ||= baseURL;

// A raw http.Server is required so Socket.IO can attach directly to it —
// App Router Route Handlers only expose a Web-standard Request (no `.socket`),
// so Socket.IO can never be initialized lazily from within one. Next.js is
// handed this same server via the `httpServer` option so it can still wire up
// its own dev-mode HMR websocket on it (see setupWebSocketHandler in next/dist/server/next.js).
const httpServer = createServer();

const app = next({ dev, httpServer, turbopack: dev });
const handle = app.getRequestHandler();

// Attach Socket.IO's own request/upgrade listeners before Next's, so it can
// claim requests under its `path` first; anything it doesn't recognize falls
// through untouched to Next's handler registered below.
const io = new Server(httpServer, {
  path: "/api/socket/io",
  addTrailingSlash: false,
  cors: {
    origin: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    credentials: true,
  },
});
setIO(io);
attachSocketHandlers(io, { baseURL });

// Socket.IO only intercepts requests for listeners that existed when it attached, so
// this listener (added afterwards) also fires for Socket.IO's own polling requests.
// Letting Next handle those too makes it write a second response to a request
// Socket.IO already answered → ERR_HTTP_HEADERS_SENT and broken socket transports.
const SOCKET_PATH = "/api/socket/io";
httpServer.on("request", (req, res) => {
  if (req.url === SOCKET_PATH || req.url?.startsWith(`${SOCKET_PATH}/`) || req.url?.startsWith(`${SOCKET_PATH}?`)) {
    return;
  }
  handle(req, res);
});

app.prepare().then(() => {
  httpServer.listen(port, () => {
    console.log(`> DevoteeMatch ready on http://localhost:${port} as ${dev ? "development" : process.env.NODE_ENV}`);
  });
});
