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

export async function sendVerificationEmail({ to, url, name }) {
  await sendEmail({
    to,
    subject: "Verify your email for DevoteeMatch",
    react: VerificationEmail({ url, name }),
    url,
    type: "verification",
  });
}

export async function sendEmailChangeVerificationEmail({ to, url, name }) {
  await sendEmail({
    to,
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
    url,
    type: "email-change-verification",
  });
}

export async function sendResetPasswordEmail({ to, url, name }) {
  await sendEmail({
    to,
    subject: "Reset your DevoteeMatch password",
    react: ResetPasswordEmail({ url, name }),
    url,
    type: "reset",
  });
}

export async function sendTempleAuthorityInviteEmail({ to, url, name }) {
  await sendEmail({
    to,
    subject: "You've been added as a DevoteeMatch temple authority",
    react: TempleAuthorityInviteEmail({ url, name }),
    url,
    type: "reset",
  });
}

const COMPLETE_PROFILE_REMINDER_SUBJECT = "Please complete your DevoteeMatch profile";

export async function sendCompleteProfileReminderEmail({ to, name, url, missing, note, emailConfirmed }) {
  await sendEmail({
    to,
    subject: COMPLETE_PROFILE_REMINDER_SUBJECT,
    react: CompleteProfileReminderEmail({ name, url, missing, note, emailConfirmed }),
    url,
    type: "profile-reminder",
  });
}

/** Renders the reminder exactly as it would be sent, for the admin preview. */
export async function renderCompleteProfileReminderEmail({ name, url, missing, note, emailConfirmed }) {
  const html = await render(CompleteProfileReminderEmail({ name, url, missing, note, emailConfirmed }));
  return { subject: COMPLETE_PROFILE_REMINDER_SUBJECT, html };
}

export async function sendPendingApprovalEmail({ to, name }) {
  await sendEmail({
    to,
    subject: "Your DevoteeMatch application is under review",
    react: PendingApprovalEmail({ name }),
    type: "pending-approval",
  });
}

export async function sendProfileApprovedEmail({ to, name, url }) {
  await sendEmail({
    to,
    subject: "Your DevoteeMatch profile has been approved",
    react: ProfileApprovedEmail({ name, url }),
    url,
    type: "profile-approved",
  });
}

export async function sendProfileSuggestionEmail({ to, name, suggestedName, url }) {
  await sendEmail({
    to,
    subject: "The temple has recommended a profile for you",
    react: ProfileSuggestionEmail({ name, suggestedName, url }),
    url,
    type: "profile-suggestion",
  });
}

export async function sendProfileChangesReviewedEmail({ to, name, approved, reason, url }) {
  await sendEmail({
    to,
    subject: approved
      ? "Your DevoteeMatch profile changes are live"
      : "Your DevoteeMatch profile changes were not approved",
    react: ProfileChangesReviewedEmail({ name, approved, reason, url }),
    url,
    type: approved ? "profile-changes-approved" : "profile-changes-rejected",
  });
}
