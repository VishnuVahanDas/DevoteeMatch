"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Input";
import { DevotionalLogo, LotusIcon } from "@/components/DevotionalLogo";
import { authClient } from "@/lib/auth-client";
import { Suspense } from "react";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  // Set by temple-authority invites (lib/temple-authority-actions.js); only changes wording.
  const isInvite = searchParams.get("invite") === "1";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  if (!token) {
    return (
      <div className="min-h-screen bg-[#FDF8F0] flex items-center justify-center px-4 sm:px-6 py-12">
        <div className="text-center">
          <DevotionalLogo size="lg" showTagline />
          <h1 className="mt-6 text-2xl font-semibold">Invalid reset link</h1>
          <p className="mt-2 text-[#6B5B4F]">The password reset link is missing or invalid.</p>
          <Link href="/forgot-password" className="mt-4 inline-block text-[#9B2335] hover:underline">
            Request a new link
          </Link>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }

    setIsLoading(true);

    try {
      const { error } = await authClient.resetPassword({
        token,
        newPassword,
      });

      if (error) {
        throw new Error(error.message || "Failed to reset password.");
      }

      toast.success(isInvite
        ? "Your password is set. Please sign in with your email and new password."
        : "Your password has been reset successfully. Please sign in with your new password.");
      router.push("/login");
    } catch (err) {
      toast.error(err.message || "Failed to reset password. The link may have expired.");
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
          <LotusIcon size={36} className="mx-auto mb-3 text-[#9B2335]" />
          <h1 className="text-4xl font-semibold tracking-tight">{isInvite ? "Set your password" : "Set new password"}</h1>
          <p className="mt-2 text-[#6B5B4F]">
            {isInvite
              ? "Welcome, temple authority. Choose a strong password to activate your account."
              : "Choose a strong new password for your account."}
          </p>
        </div>

        <div className="sacred-card p-8 rounded-2xl">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <Label>New Password</Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                required
                minLength={8}
              />
            </div>

            <div>
              <Label>Confirm New Password</Label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your password"
                required
              />
            </div>

            <Button type="submit" variant="primary" className="w-full" disabled={isLoading}>
              {isLoading ? "Saving password..." : isInvite ? "Set Password" : "Reset Password"}
            </Button>
          </form>
        </div>

        <div className="mt-6 text-center text-sm">
          <Link href="/login" className="text-[#9B2335] hover:underline">
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
