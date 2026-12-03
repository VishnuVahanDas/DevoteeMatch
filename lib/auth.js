import { betterAuth, APIError } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma.js";
import { sendVerificationEmail, sendEmailChangeVerificationEmail, sendResetPasswordEmail, sendPendingApprovalEmail, sendTempleAuthorityInviteEmail } from "@/emails/send.js";
import { USER_ROLES, VERIFICATION_STATUSES } from "./verification.js";
import { normalizeIndianMobile, isValidIndianMobile } from "./mobile.js";

const configuredAuthBaseURL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL;

/**
 * Peeks at a Better Auth verification JWT's payload (no signature check —
 * the token is verified for real by Better Auth's own /verify-email route)
 * purely to pick the right email copy for signup vs. email-change links.
 */
function peekVerificationTokenPayload(token) {
  try {
    const payloadSegment = String(token).split(".")[1];
    return JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  baseURL: configuredAuthBaseURL,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: false,
    sendResetPassword: async ({ user, url }) => {
      // A temple authority who has never set a password was just added by
      // another authority (lib/temple-authority-actions.js): send the invite
      // copy instead of "reset your password". Decided from stored state, not
      // the URL, so nobody can trigger invite wording for an ordinary account.
      const [account, credential] = await Promise.all([
        prisma.user.findUnique({ where: { id: user.id }, select: { role: true } }),
        prisma.account.findFirst({ where: { userId: user.id, providerId: "credential" }, select: { id: true } }),
      ]);
      if (account?.role === USER_ROLES.TEMPLE_ADMIN && !credential) {
        await sendTempleAuthorityInviteEmail({ to: user.email, url, name: user.name });
        return;
      }

      await sendResetPasswordEmail({
        to: user.email,
        url,
        name: user.name,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: false,
    sendVerificationEmail: async ({ user, url, token }) => {
      const payload = peekVerificationTokenPayload(token);
      if (payload?.requestType === "change-email-verification" && payload?.updateTo) {
        await sendEmailChangeVerificationEmail({
          to: user.email,
          url,
          name: user.name,
        });
        return;
      }

      await sendVerificationEmail({
        to: user.email,
        url,
        name: user.name,
      });
    },
    afterEmailVerification: async (user) => {
      const currentUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { role: true },
      });

      const nextStatus = currentUser?.role === USER_ROLES.TEMPLE_ADMIN
        ? VERIFICATION_STATUSES.TEMPLE_VERIFIED
        : VERIFICATION_STATUSES.VERIFIED;

      await prisma.user.update({
        where: { id: user.id },
        data: { verificationStatus: nextStatus },
      });

      if (nextStatus !== VERIFICATION_STATUSES.TEMPLE_VERIFIED) {
        try {
          await sendPendingApprovalEmail({
            to: user.email,
            name: user.name,
          });
        } catch (emailErr) {
          console.error("afterEmailVerification pending-approval email error", emailErr);
        }
      }
    },
  },
  user: {
    changeEmail: {
      enabled: true,
    },
    deleteUser: {
      enabled: true,
      afterDelete: async (user) => {
        try {
          await prisma.verification.deleteMany({
            where: { value: user.id },
          });
        } catch (cleanupErr) {
          console.error("afterDelete delete-account cleanup error", cleanupErr);
        }
      },
    },
    additionalFields: {
      gender: { type: "string", required: true },
      dob: { type: "date", required: true },
      temple: { type: "string", required: false },
      isInitiated: { type: "boolean", required: false, defaultValue: false },
      chantingRounds: { type: "number", required: false },
      bio: { type: "string", required: false },
      profilePhoto: { type: "string", required: false },
      preferences: { type: "json", required: false },
      location: { type: "string", required: false },
      mobile: { type: "string", required: true },
    },
  },
  advanced: {
    cookiePrefix: "devoteematch",
  },

  // Email confirmation unlocks login.
  // Temple review unlocks discovery and interaction.
  databaseHooks: {
    user: {
      create: {
        before: async (userData) => {
          const mobile = normalizeIndianMobile(userData.mobile);

          if (!isValidIndianMobile(mobile)) {
            throw new APIError("BAD_REQUEST", {
              message: "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.",
            });
          }

          const existing = await prisma.user.findUnique({
            where: { mobile },
            select: { id: true },
          });

          if (existing) {
            throw new APIError("UNPROCESSABLE_ENTITY", {
              message: "This mobile number is already registered.",
            });
          }

          return { data: { ...userData, mobile } };
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { emailVerified: true },
          });

          if (!user || !user.emailVerified) {
            return false;
          }

          return true;
        },
      },
    },
  },
});
