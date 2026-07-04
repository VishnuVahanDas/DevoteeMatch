import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma.js";
import { sendVerificationEmail, sendResetPasswordEmail, sendPendingApprovalEmail } from "@/emails/send.js";
import { USER_ROLES, VERIFICATION_STATUSES } from "./verification.js";

const configuredAuthBaseURL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL;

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
    sendVerificationEmail: async ({ user, url }) => {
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
    },
  },
  advanced: {
    cookiePrefix: "devoteematch",
  },

  // Email confirmation unlocks login.
  // Temple review unlocks discovery and interaction.
  databaseHooks: {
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
