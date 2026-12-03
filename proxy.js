import { NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSiteStatus, isSiteOpen } from "@/lib/site-status";
import { USER_ROLES } from "@/lib/verification";

const LAST_SEEN_COOKIE = "last-seen-updated";
const THROTTLE_MS = 15 * 60 * 1000; // 15 minutes

const COMING_SOON_PATH = "/coming-soon";

// While the site is closed (before launch, or in maintenance) these stay reachable
// for everyone, so a temple admin can still sign in and open the site.
const CLOSED_SITE_OPEN_PATHS = [
  COMING_SOON_PATH,
  "/login",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/check-email",
  "/api/auth",
];

function matchesPath(pathname, base) {
  return pathname === base || pathname.startsWith(`${base}/`);
}

async function isTempleAdminRequest(request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user?.id) return false;
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });
    return user?.role === USER_ROLES.TEMPLE_ADMIN;
  } catch (err) {
    console.error("proxy: admin check failed", err);
    return false;
  }
}

// Returns a response that blocks the request, or null to let it through.
async function gateClosedSite(request, sessionCookie) {
  let status;
  try {
    status = await getSiteStatus();
  } catch (err) {
    // If the settings can't be read the database is down and nothing else works either;
    // don't add a second failure on top of it.
    console.error("proxy: site status read failed", err);
    return null;
  }
  if (isSiteOpen(status)) return null;

  const { pathname } = request.nextUrl;
  const isSignUp = pathname.startsWith("/api/auth/sign-up");
  const isOpenPath = !isSignUp && CLOSED_SITE_OPEN_PATHS.some((base) => matchesPath(pathname, base));
  if (isOpenPath) return null;

  if (sessionCookie && (await isTempleAdminRequest(request))) return null;

  const isPageNavigation =
    request.method === "GET" && !pathname.startsWith("/api/") && !request.headers.has("next-action");
  if (!isPageNavigation) {
    return NextResponse.json(
      { error: "DevoteeMatch is not open yet. Please check back soon." },
      { status: 503 }
    );
  }

  return NextResponse.redirect(new URL(COMING_SOON_PATH, request.url));
}

// Runs on (almost) every request. The closed-site gate comes first (one cached
// settings read; a session lookup only while the site is closed). After that each
// check is ordered cheapest-first:
// no session cookie -> skip; throttle marker still fresh -> skip; only a stale/absent
// marker pays for a real session lookup + Prisma write, and that write is pushed to
// the background via waitUntil so it never adds latency to the response.
export async function proxy(request, event) {
  const sessionCookie = getSessionCookie(request, { cookiePrefix: "devoteematch" });

  const blocked = await gateClosedSite(request, sessionCookie);
  if (blocked) return blocked;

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
