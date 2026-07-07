import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

export const { signIn, signUp, signOut, useSession } = authClient;

// Additional methods used for auth flows
export const { requestPasswordReset, resetPassword, sendVerificationEmail, verifyEmail, changeEmail } = authClient;
