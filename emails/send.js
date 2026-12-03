import { Resend } from "resend";
import nodemailer from "nodemailer";
import { render } from "@react-email/render";
import VerificationEmail from "./templates/verification-email.jsx";
import ResetPasswordEmail from "./templates/reset-password-email.jsx";
import TempleAuthorityInviteEmail from "./templates/temple-authority-invite-email.jsx";
import CompleteProfileReminderEmail from "./templates/complete-profile-reminder-email.jsx";
import PendingApprovalEmail from "./templates/pending-approval-email.jsx";
import ProfileApprovedEmail from "./templates/profile-approved-email.jsx";
import ProfileSuggestionEmail from "./templates/profile-suggestion-email.jsx";
import ProfileChangesReviewedEmail from "./templates/profile-changes-reviewed-email.jsx";

const isProd = process.env.NODE_ENV === "production";
const DEFAULT_FROM_EMAIL = "DevoteeMatch <no-reply@devoteematch.local>";

function parseBooleanEnv(value, fallback = false) {
  if (value == null || value === "") return fallback;

  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;

  return fallback;
}

function parsePortEnv(value, fallback) {
  const parsed = Number.parseInt(value || "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getFromEmail() {
  return process.env.EMAIL_FROM || DEFAULT_FROM_EMAIL;
}

function hasSmtpCredentials() {
  return Boolean(process.env.SMTP_USER && (process.env.SMTP_PASS || process.env.SMTP_PASSWORD));
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST;
  if (!host) return null;

  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS || process.env.SMTP_PASSWORD;
  const hasAuth = Boolean(user && pass);
  const port = parsePortEnv(process.env.SMTP_PORT, 587);
  const secure = process.env.SMTP_SECURE != null
    ? parseBooleanEnv(process.env.SMTP_SECURE, port === 465)
    : port === 465;

  return {
    host,
    port,
    secure,
    auth: hasAuth ? { user, pass } : undefined,
  };
}

function createEmailTransport() {
  const smtpConfig = getSmtpConfig();

  if (smtpConfig) {
    return {
      kind: "smtp",
      host: smtpConfig.host,
      port: smtpConfig.port,
      transporter: nodemailer.createTransport({
        host: smtpConfig.host,
        port: smtpConfig.port,
        secure: smtpConfig.secure,
        ...(smtpConfig.auth ? { auth: smtpConfig.auth } : {}),
      }),
    };
  }

  if (process.env.RESEND_API_KEY) {
    return {
      kind: "resend",
      resend: new Resend(process.env.RESEND_API_KEY),
    };
  }

  if (hasSmtpCredentials()) {
    console.warn(
      "⚠️ SMTP_USER/SMTP_PASS are set but SMTP_HOST is missing. Falling back to Mailpit or log-only email delivery."
    );
  }

  if (process.env.MAILPIT_HOST) {
    const host = process.env.MAILPIT_HOST;
    const port = parsePortEnv(process.env.MAILPIT_PORT, 1025);

    return {
      kind: "mailpit",
      host,
      port,
      transporter: nodemailer.createTransport({
        host,
        port,
        secure: parseBooleanEnv(process.env.SMTP_SECURE, false),
      }),
    };
  }

  return { kind: "log-only" };
}

export async function sendEmail({ to, subject, react, url, type }) {
  const html = await render(react);
  const text = await render(react, { plainText: true });
  const from = getFromEmail();
  const emailType = String(type || "email").toUpperCase();

  // Always log to stdout for local debugging
  console.log("\n📧 [EMAIL] ", emailType);
  console.log("To:", to);
  console.log("Subject:", subject);
  if (!isProd) {
    console.log("Link:", url);
    console.log("--- HTML Preview (first 500 chars) ---");
    console.log(html.substring(0, 500) + "...");
    console.log("--------------------------------------\n");
  }

  const transport = createEmailTransport();

  if (transport.kind === "resend") {
    await transport.resend.emails.send({
      from,
      to,
      subject,
      html,
      text,
    });

    console.log("✅ Email sent via Resend");
    return;
  }

  if (transport.kind === "smtp" || transport.kind === "mailpit") {
    try {
      await transport.transporter.sendMail({
        from,
        to,
        subject,
        html,
        text,
        envelope: {
          from,
          to,
        },
      });

      if (transport.kind === "mailpit") {
        console.log(`✅ Email also sent to Mailpit at ${transport.host}:${transport.port} (view at http://localhost:8025)`);
      } else {
        console.log(`✅ Email sent via SMTP at ${transport.host}:${transport.port}`);
      }

      return;
    } catch (err) {
      if (transport.kind === "mailpit") {
        console.log("ℹ️  Mailpit not reachable (that's okay for local dev). Email content logged above.");
        return;
      }

      console.error("❌ SMTP email send failed.", err);
      throw err;
    }
  }

  console.log("ℹ️  No email transport configured. Email content logged above.");
}

// ---------------------------------------------------------------------------
// Email catalogue. Each entry builds the subject and content of one email from
// its props. The send* functions below and the admin preview page
// (/dashboard/admin/emails) both use these builders, so a preview always
// matches what is actually sent.
// ---------------------------------------------------------------------------

const REMINDER_SUBJECT = "Please complete your DevoteeMatch profile";

export const EMAIL_CATALOG = {
  verification: {
    label: "Confirm email (signup)",
    sentWhen: "Right after a devotee signs up, and when they ask to resend it.",
    type: "verification",
    build: ({ url, name }) => ({
      subject: "Verify your email for DevoteeMatch",
      react: VerificationEmail({ url, name }),
    }),
  },
  emailChange: {
    label: "Confirm new email address",
    sentWhen: "When someone changes their email in Account Management.",
    type: "email-change-verification",
    build: ({ url, name }) => ({
      subject: "Confirm your new email address for DevoteeMatch",
      react: VerificationEmail({
        url,
        name,
        previewText: "Confirm the new email address for your DevoteeMatch account",
        heading: `Confirm your new email, ${name}`,
        introText:
          "A change of email address was requested from your DevoteeMatch account. To confirm this " +
          "new address, please verify it below. Your current email stays active until you do.",
        buttonLabel: "Confirm New Email Address",
        footerNote:
          "If you did not request this change, you can safely ignore this email and your current " +
          "email address will remain unchanged. This link will expire in 1 hour for your security.",
      }),
    }),
  },
  pendingApproval: {
    label: "Application under review",
    sentWhen: "After a devotee confirms their email; their profile now waits for temple review.",
    type: "pending-approval",
    build: ({ name }) => ({
      subject: "Your DevoteeMatch application is under review",
      react: PendingApprovalEmail({ name }),
    }),
  },
  completeProfileReminder: {
    label: "Please complete your profile",
    sentWhen: "When a temple authority sends a reminder from Temple Review.",
    type: "profile-reminder",
    build: ({ name, url, missing, note, emailConfirmed }) => ({
      subject: REMINDER_SUBJECT,
      react: CompleteProfileReminderEmail({ name, url, missing, note, emailConfirmed }),
    }),
  },
  profileApproved: {
    label: "Profile approved",
    sentWhen: "When a temple authority approves a profile.",
    type: "profile-approved",
    build: ({ name, url }) => ({
      subject: "Your DevoteeMatch profile has been approved",
      react: ProfileApprovedEmail({ name, url }),
    }),
  },
  profileChangesApproved: {
    label: "Profile changes approved",
    sentWhen: "When a temple authority approves edits a verified devotee made.",
    type: "profile-changes-approved",
    build: ({ name, reason, url }) => ({
      subject: "Your DevoteeMatch profile changes are live",
      react: ProfileChangesReviewedEmail({ name, approved: true, reason, url }),
    }),
  },
  profileChangesRejected: {
    label: "Profile changes not approved",
    sentWhen: "When a temple authority rejects edits; includes the reason they gave.",
    type: "profile-changes-rejected",
    build: ({ name, reason, url }) => ({
      subject: "Your DevoteeMatch profile changes were not approved",
      react: ProfileChangesReviewedEmail({ name, approved: false, reason, url }),
    }),
  },
  profileSuggestion: {
    label: "Recommended profile",
    sentWhen: "When a temple authority suggests a profile to a devotee.",
    type: "profile-suggestion",
    build: ({ name, suggestedName, url }) => ({
      subject: "The temple has recommended a profile for you",
      react: ProfileSuggestionEmail({ name, suggestedName, url }),
    }),
  },
  resetPassword: {
    label: "Reset password",
    sentWhen: 'When anyone uses "Forgot password".',
    type: "reset",
    build: ({ url, name }) => ({
      subject: "Reset your DevoteeMatch password",
      react: ResetPasswordEmail({ url, name }),
    }),
  },
  templeAuthorityInvite: {
    label: "Temple authority invite",
    sentWhen: "When a temple authority adds a new temple authority.",
    type: "reset",
    build: ({ url, name }) => ({
      subject: "You've been added as a DevoteeMatch temple authority",
      react: TempleAuthorityInviteEmail({ url, name }),
    }),
  },
};

async function sendFromCatalog(key, { to, ...props }) {
  const entry = EMAIL_CATALOG[key];
  const { subject, react } = entry.build(props);
  await sendEmail({ to, subject, react, url: props.url, type: entry.type });
}

/** Renders any catalogue email to HTML without sending it (admin previews). */
export async function renderEmailPreview(key, props) {
  const entry = EMAIL_CATALOG[key];
  if (!entry) throw new Error(`Unknown email: ${key}`);
  const { subject, react } = entry.build(props);
  return { subject, html: await render(react) };
}

export async function sendVerificationEmail({ to, url, name }) {
  await sendFromCatalog("verification", { to, url, name });
}

export async function sendEmailChangeVerificationEmail({ to, url, name }) {
  await sendFromCatalog("emailChange", { to, url, name });
}

export async function sendResetPasswordEmail({ to, url, name }) {
  await sendFromCatalog("resetPassword", { to, url, name });
}

export async function sendTempleAuthorityInviteEmail({ to, url, name }) {
  await sendFromCatalog("templeAuthorityInvite", { to, url, name });
}

export async function sendCompleteProfileReminderEmail({ to, name, url, missing, note, emailConfirmed }) {
  await sendFromCatalog("completeProfileReminder", { to, name, url, missing, note, emailConfirmed });
}

/** Renders the reminder exactly as it would be sent, for the admin preview. */
export async function renderCompleteProfileReminderEmail({ name, url, missing, note, emailConfirmed }) {
  return renderEmailPreview("completeProfileReminder", { name, url, missing, note, emailConfirmed });
}

export async function sendPendingApprovalEmail({ to, name }) {
  await sendFromCatalog("pendingApproval", { to, name });
}

export async function sendProfileApprovedEmail({ to, name, url }) {
  await sendFromCatalog("profileApproved", { to, name, url });
}

export async function sendProfileSuggestionEmail({ to, name, suggestedName, url }) {
  await sendFromCatalog("profileSuggestion", { to, name, suggestedName, url });
}

export async function sendProfileChangesReviewedEmail({ to, name, approved, reason, url }) {
  await sendFromCatalog(approved ? "profileChangesApproved" : "profileChangesRejected", { to, name, reason, url });
}
