import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const DEFAULT_CALLBACK_URL = "/login?verified=1";

function getSafeCallbackURL(value) {
  if (typeof value !== "string") return DEFAULT_CALLBACK_URL;

  const trimmed = value.trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return DEFAULT_CALLBACK_URL;
  }

  return trimmed;
}

function parseEmail(value) {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase();
}

export async function POST(request) {
  let body = {};

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid resend request." },
      { status: 400 }
    );
  }

  const email = parseEmail(body.email);
  const callbackURL = getSafeCallbackURL(body.callbackURL);

  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { message: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { emailVerified: true },
  });

  if (existingUser?.emailVerified) {
    return NextResponse.json({
      status: true,
      verified: true,
      message: "This email address is already verified. Please sign in.",
    });
  }

  const verificationEndpoint = new URL("/api/auth/send-verification-email", request.url);

  const authResponse = await fetch(verificationEndpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({ email, callbackURL }),
    cache: "no-store",
  });

  const payload = await authResponse.json().catch(() => ({}));

  if (!authResponse.ok) {
    return NextResponse.json(
      {
        status: false,
        message: payload?.message || "Unable to send verification link right now.",
      },
      { status: authResponse.status }
    );
  }

  return NextResponse.json({
    status: true,
    verified: false,
  });
}
