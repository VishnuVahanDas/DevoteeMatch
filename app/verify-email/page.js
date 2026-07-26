"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { DevotionalLogo, LotusIcon } from "@/components/DevotionalLogo";
import { ArrowLeft } from "lucide-react";
import { verifyEmail } from "@/lib/auth-client";

const DEFAULT_REDIRECT = "/login?verified=1";

function getSafeInternalRedirect(value, fallback = DEFAULT_REDIRECT) {
  if (typeof value !== "string") return fallback;

  const trimmed = value.trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }

  return trimmed;
}

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const redirectTo = getSafeInternalRedirect(searchParams.get("callbackURL"));
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("Verifying your email address...");

  useEffect(() => {
    let cancelled = false;

    async function runVerification() {
      if (!token) {
        if (!cancelled) {
          setStatus("error");
          setMessage("This verification link is missing its token. Request a new link from the check-email page.");
        }
        return;
      }

      try {
        const { error } = await verifyEmail({
          query: { token },
        });

        if (error) {
          throw new Error(error.message || "Unable to verify email");
        }

        if (!cancelled) {
          setStatus("success");
          setMessage("Your email has been verified. Redirecting you to sign in...");
        }
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          setMessage("We could not verify this link. It may be expired or already used. Request a new verification link.");
        }
      }
    }

    runVerification();

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (status !== "success") return undefined;

    const timer = setTimeout(() => {
      router.replace(redirectTo);
    }, 1200);

    return () => clearTimeout(timer);
  }, [status, router, redirectTo]);

  return (
    <div className="min-h-screen bg-[#FDF8F0] flex items-center justify-center px-4 sm:px-6 py-12">
      <div className="w-full max-w-md text-center">
        <Link href="/" className="inline-block mb-6">
          <DevotionalLogo size="lg" showTagline />
        </Link>
        <LotusIcon size={42} className="mx-auto mb-4 text-[#9B2335]" />
        <h1 className="text-4xl font-semibold tracking-tight">
          {status === "success" ? "Email verified" : "Verify your email"}
        </h1>
        <p className="mt-3 text-[#6B5B4F] leading-7">{message}</p>

        <div className="sacred-card mt-8 p-8 rounded-2xl text-left">
          {status === "loading" && (
            <div className="flex items-center gap-3 text-sm text-[#3F2A1E]">
              <div className="h-4 w-4 rounded-full border-2 border-[#E8DFD0] border-t-[#9B2335] animate-spin" />
              <span>Checking the verification token...</span>
            </div>
          )}

          {status === "success" && (
            <div className="space-y-4">
              <p className="text-sm leading-7 text-[#6B5B4F]">
                You can now sign in with your email and password. If the page does not redirect automatically, use the button below.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button type="button" variant="primary" className="w-full sm:w-auto" onClick={() => router.replace(redirectTo)}>
                  Continue to login
                </Button>
                <Link href="/login" className="inline-flex items-center justify-center rounded-full border border-[#D8C7B0] px-5 py-3 text-sm font-medium text-[#3F2A1E] hover:border-[#9B2335] hover:text-[#9B2335]">
                  Open login
                </Link>
              </div>
            </div>
          )}

          {status === "error" && (
            <div className="space-y-4">
              <p className="text-sm leading-7 text-[#6B5B4F]">
                Verification could not be completed with this link.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Link href="/check-email" className="inline-flex items-center justify-center rounded-full bg-[#9B2335] px-5 py-3 text-sm font-medium text-white hover:bg-[#7e1d2a]">
                  Request a new link
                </Link>
                <Link href="/login" className="inline-flex items-center justify-center rounded-full border border-[#D8C7B0] px-5 py-3 text-sm font-medium text-[#3F2A1E] hover:border-[#9B2335] hover:text-[#9B2335]">
                  Go to login
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 text-center">
          <Link href="/" className="text-sm text-[#6B5B4F] hover:text-[#3F2A1E] inline-flex items-center gap-1.5">
            <ArrowLeft size={15} /> Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FDF8F0]">Loading...</div>}>
      <VerifyEmailContent />
    </Suspense>
  );
}
