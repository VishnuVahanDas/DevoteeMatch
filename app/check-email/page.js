"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Input";
import { DevotionalLogo, LotusIcon } from "@/components/DevotionalLogo";
import { ArrowLeft } from "lucide-react";

const VERIFICATION_CALLBACK_URL = "/login?verified=1";

function CheckEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") || "";
  const verificationReason = searchParams.get("reason") || "";
  const isExistingUnverifiedAccount = verificationReason === "existing-unverified" || verificationReason === "login-unverified";
  const [email, setEmail] = useState(initialEmail);
  const [isSending, setIsSending] = useState(false);

  const handleResend = async (e) => {
    e.preventDefault();

    const targetEmail = email.trim();
    if (!targetEmail) {
      toast.error("Enter the email address used during signup.");
      return;
    }

    setIsSending(true);

    try {
      const response = await fetch("/api/resend-verification", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          email: targetEmail,
          callbackURL: VERIFICATION_CALLBACK_URL,
        }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(payload.message || "Unable to send verification link");
      }

      if (payload.verified) {
        toast.info(payload.message || "This email is already verified. Please sign in.");
        router.push("/login?verified=1");
      } else {
        toast.success("Verification link sent. Check your inbox and spam folder.");
      }
    } catch (err) {
      console.error("Verification resend failed", err);
      const detail = err instanceof Error && err.message ? ` ${err.message}` : "";
      toast.error(`We could not send the verification link right now. Please try again.${detail}`);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FDF8F0] flex items-center justify-center px-4 sm:px-6 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <Link href="/" className="inline-block mb-6">
            <DevotionalLogo size="lg" showTagline />
          </Link>
          <LotusIcon size={42} className="mx-auto mb-4 text-[#9B2335]" />
          <h1 className="text-4xl font-semibold tracking-tight">Check your email</h1>
          <p className="mt-2 text-[#6B5B4F]">
            {isExistingUnverifiedAccount
              ? "This account needs email verification before you can sign in. Use the form below to send a fresh verification link."
              : "We sent a verification link during signup. Open it to confirm your email before logging in."}
          </p>
        </div>

        <div className="sacred-card p-8 rounded-2xl">
          <div className="mb-6 space-y-3">
            <p className="text-sm uppercase tracking-[0.2em] text-[#9B2335]">Email verification</p>
            <p className="text-sm leading-7 text-[#6B5B4F]">
              {isExistingUnverifiedAccount ? (
                initialEmail ? (
                  <>
                    An account already exists for <strong className="text-[#3F2A1E]">{initialEmail}</strong>, but the email address is not verified yet. Use the button below to send a fresh verification link, then sign in.
                  </>
                ) : (
                  <>
                    This account already exists, but the email address is not verified yet. Enter the email address to send a fresh verification link.
                  </>
                )
              ) : initialEmail ? (
                <>
                  We sent a verification link to <strong className="text-[#3F2A1E]">{initialEmail}</strong> during signup. Click the link to activate your account, then return to sign in.
                </>
              ) : (
                <>
                  Enter the email address you used for signup and we will send another verification link.
                </>
              )}
            </p>
          </div>

          <form onSubmit={handleResend} className="space-y-5">
            <div>
              <Label>Email address</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </div>

            <Button type="submit" variant="primary" className="w-full" disabled={isSending}>
              {isSending ? "Sending..." : "Resend verification link"}
            </Button>
          </form>

          <p className="mt-4 text-xs leading-6 text-[#6B5B4F]">
            Login remains locked until the email address is verified.
          </p>

          <div className="mt-6 text-center text-sm">
            <Link href="/login" className="text-[#9B2335] hover:underline">
              Back to login
            </Link>
          </div>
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

export default function CheckEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FDF8F0]">Loading...</div>}>
      <CheckEmailContent />
    </Suspense>
  );
}
