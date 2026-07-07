import { NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const LAST_SEEN_COOKIE = "last-seen-updated";
const THROTTLE_MS = 15 * 60 * 1000; // 15 minutes

// Runs on (almost) every request, so each check below is ordered cheapest-first:
// no session cookie -> skip; throttle marker still fresh -> skip; only a stale/absent
// marker pays for a real session lookup + Prisma write, and that write is pushed to
// the background via waitUntil so it never adds latency to the response.
export async function proxy(request, event) {
  const sessionCookie = getSessionCookie(request, { cookiePrefix: "devoteematch" });
  if (!sessionCookie) {
    return NextResponse.next();
  }

  const throttleMarker = request.cookies.get(LAST_SEEN_COOKIE)?.value;
  const lastUpdatedAt = throttleMarker ? Number(throttleMarker) : 0;
  if (Date.now() - lastUpdatedAt < THROTTLE_MS) {
    return NextResponse.next();
  }

  const response = NextResponse.next();
  response.cookies.set(LAST_SEEN_COOKIE, String(Date.now()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: THROTTLE_MS / 1000,
  });

  event.waitUntil(
    auth.api
      .getSession({ headers: request.headers })
      .then((session) => {
        if (!session?.user?.id) return;
        return prisma.user.update({
          where: { id: session.user.id },
          data: { lastSeen: new Date() },
        });
      })
      .catch((err) => {
        console.error("proxy: lastSeen update failed", err);
      })
  );

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
