"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Input";
import { DevotionalLogo, LotusIcon } from "@/components/DevotionalLogo";
import { ArrowLeft } from "lucide-react";
import { signIn } from "@/lib/auth-client";
import { Suspense } from "react";

function isEmailVerificationError(error) {
  const code = String(error?.code || error?.body?.code || error?.data?.code || "").toUpperCase();
  const message = String(error?.message || error?.body?.message || error?.data?.message || "").toLowerCase();

  return code === "EMAIL_NOT_VERIFIED" || message.includes("email not verified") || message.includes("confirm your email");
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
  const isEmailVerified = searchParams.get("verified") === "1";
  const isAccountDeleted = searchParams.get("deleted") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const result = await signIn.email({
        email,
        password,
      });

      if (result.error) {
        if (isEmailVerificationError(result.error)) {
          toast.error("Please confirm your email address before signing in. Check your inbox (or Mailpit at http://localhost:8025 in local dev).");
          router.push(`/check-email?email=${encodeURIComponent(email)}&reason=login-unverified`);
          return;
        }

        toast.error("The email or password you entered is incorrect. Please try again.");
      } else {
        toast.success("Hare Krishna! Welcome back.");
        router.push(callbackUrl);
      }
    } catch (err) {
      toast.error("Unable to sign in at this moment. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FDF8F0] flex items-center justify-center px-4 sm:px-6 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <Link href="/" className="inline-block mb-6">
            <DevotionalLogo size="lg" showTagline />
          </Link>
          <h1 className="text-4xl font-semibold tracking-tight">Hare Kṛṣṇa </h1>
          <p className="mt-2 text-[#6B5B4F]">Sign in after confirming your email to continue your sacred search</p>
        </div>

        {isEmailVerified && (
          <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            Your email has been verified. You can sign in now.
          </div>
        )}

        {isAccountDeleted && (
          <div className="mb-6 rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] px-4 py-3 text-sm text-[#8D1E31]">
            Your account was deleted permanently. You can create a new profile if you return later.
          </div>
        )}

        <div className="sacred-card p-8 rounded-2xl">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <Label>Email</Label>
              <Input 
                type="email" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                placeholder="you@devotee.com" 
                required 
              />
            </div>

            <div>
              <Label>Password</Label>
              <Input 
                type="password" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                placeholder="Your password" 
                required 
              />
            </div>

            <Button 
              type="submit" 
              variant="primary" 
              className="w-full" 
              disabled={isLoading}
            >
              {isLoading ? "Signing in..." : "Sign In"}
            </Button>

            <div className="text-center space-y-2">
              <Link 
                href="/forgot-password" 
                className="block text-sm text-[#9B2335] hover:underline"
              >
                Forgot your password?
              </Link>
              <Link
                href="/check-email"
                className="block text-sm text-[#9B2335] hover:underline"
              >
                Need a verification link?
              </Link>
            </div>
          </form>

          <div className="mt-6 text-center text-sm">
            <span className="text-[#6B5B4F]">New to DevoteeMatch? </span>
            <Link href="/signup" className="font-medium text-[#9B2335] hover:underline">
              Create a profile
            </Link>
          </div>
        </div>

        <div className="mt-8 text-center">
          <Link href="/" className="text-sm text-[#6B5B4F] hover:text-[#3F2A1E] inline-flex items-center gap-1.5">
            <ArrowLeft size={15} /> Back to home
          </Link>
        </div>

        <div className="mt-8 text-[10px] text-center text-[#6B5B4F]">
          “The husband and wife who live according to the regulative principles of the scriptures are called dharmic.”<br />— Bhagavad-gītā
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
