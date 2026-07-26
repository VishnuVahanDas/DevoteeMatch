"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Input";
import { DevotionalLogo, LotusIcon } from "@/components/DevotionalLogo";
import { ArrowLeft } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const { error } = await authClient.requestPasswordReset({
        email,
        redirectTo: "/reset-password",
      });

      if (error) {
        throw new Error(error.message);
      }

      setSent(true);
      toast.success("If an account exists, a password reset link has been sent to your email.");
    } catch (err) {
      // Still show success message for security (don't reveal if email exists)
      setSent(true);
      toast.success("If an account exists, a password reset link has been sent to your email.");
    } finally {
      setIsLoading(false);
    }
  };

  if (sent) {
    return (
      <div className="min-h-screen bg-[#FDF8F0] flex items-center justify-center px-4 sm:px-6 py-12">
        <div className="w-full max-w-md text-center">
          <Link href="/" className="inline-block mb-6">
            <DevotionalLogo size="lg" showTagline />
          </Link>
          <LotusIcon size={42} className="mx-auto mb-4 text-[#9B2335]" />
          <h1 className="text-3xl font-semibold tracking-tight mb-3">Check your email</h1>
          <p className="text-[#6B5B4F] mb-8">
            We've sent a password reset link to <strong>{email}</strong> if an account exists with that address.
            Please also check your spam folder.
          </p>
          <Link href="/login" className="text-[#9B2335] hover:underline">
            Return to login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FDF8F0] flex items-center justify-center px-4 sm:px-6 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <Link href="/" className="inline-block mb-6">
            <DevotionalLogo size="lg" showTagline />
          </Link>
          <h1 className="text-4xl font-semibold tracking-tight">Forgot your password?</h1>
          <p className="mt-2 text-[#6B5B4F]">We'll email you a link to reset it.</p>
        </div>

        <div className="sacred-card p-8 rounded-2xl">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <Label>Email address</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@devotee.com"
                required
              />
            </div>

            <Button type="submit" variant="primary" className="w-full" disabled={isLoading}>
              {isLoading ? "Sending..." : "Send reset link"}
            </Button>
          </form>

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
