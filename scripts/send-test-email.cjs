#!/usr/bin/env node
/* eslint-env node */

const nodemailer = require("nodemailer");

const DEFAULT_RECIPIENT = "vipul57612@gmail.com";
const DEFAULT_SUBJECT = "DevoteeMatch SMTP integration test";
const DEFAULT_NAME = "Vipul";

function parseBoolean(value, fallback = false) {
  if (value == null || value === "") return fallback;

  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;

  return fallback;
}

function parsePort(value, fallback) {
  const parsed = Number.parseInt(value || "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function readArgValue(argv, flag) {
  const prefix = `${flag}=`;

  for (let index = 2; index < argv.length; index += 1) {
    const current = argv[index];

    if (current === flag) {
      const next = argv[index + 1];
      return next && !next.startsWith("--") ? next : "";
    }

    if (current.startsWith(prefix)) {
      return current.slice(prefix.length);
    }
  }

  return null;
}

function hasFlag(argv, flag) {
  return argv.slice(2).some((current) => current === flag);
}

function readOptions(argv) {
  return {
    to:
      readArgValue(argv, "--to") ||
      process.env.EMAIL_TEST_TO ||
      process.env.TEST_EMAIL_TO ||
      DEFAULT_RECIPIENT,
    subject:
      readArgValue(argv, "--subject") ||
      process.env.EMAIL_TEST_SUBJECT ||
      process.env.TEST_EMAIL_SUBJECT ||
      DEFAULT_SUBJECT,
    name:
      readArgValue(argv, "--name") ||
      process.env.EMAIL_TEST_NAME ||
      process.env.TEST_EMAIL_NAME ||
      DEFAULT_NAME,
    dryRun: hasFlag(argv, "--dry-run") || hasFlag(argv, "--preview"),
  };
}

function requireEnv(name, value) {
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function buildTextEmail(details) {
  return [
    `Hare Krishna ${details.name},`,
    "",
    "This is a production SMTP integration test from DevoteeMatch.",
    "",
    `Subject: ${details.subject}`,
    `Recipient: ${details.to}`,
    `From: ${details.from}`,
    `SMTP host: ${details.smtpHost}:${details.smtpPort}`,
    `Secure TLS: ${details.smtpSecure ? "enabled" : "disabled"}`,
    `Sent at (UTC): ${details.sentAt.toISOString()}`,
    "",
    "If this message arrived, the production SMTP path is working end to end.",
  ].join("\n");
}

function makeRow(label, value) {
  return [
    "<tr>",
    `  <td style=\"padding:12px 0;color:#7b5a46;vertical-align:top;width:40%;\">${escapeHtml(label)}</td>`,
    `  <td style=\"padding:12px 0;color:#22140b;font-weight:600;text-align:right;vertical-align:top;\">${escapeHtml(value)}</td>`,
    "</tr>",
  ].join("\n");
}

function buildHtmlEmail(details) {
  const rows = [
    makeRow("Recipient", details.to),
    makeRow("From", details.from),
    makeRow("Subject", details.subject),
    makeRow("SMTP host", `${details.smtpHost}:${details.smtpPort}`),
    makeRow("Secure TLS", details.smtpSecure ? "enabled" : "disabled"),
    makeRow("Sent at (UTC)", details.sentAt.toISOString()),
  ].join("\n");

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="x-ua-compatible" content="ie=edge" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>DevoteeMatch SMTP integration test</title>
  </head>
  <body style="margin:0;background:#f5efe2;font-family:Arial,Helvetica,sans-serif;color:#2d1c10;">
    <div style="max-width:640px;margin:0 auto;padding:32px 16px;">
      <div style="background:#fffaf3;border:1px solid #ead8bd;border-radius:18px;overflow:hidden;">
        <div style="height:8px;background:linear-gradient(90deg,#6b1f12,#b86a1f,#d8a24c);"></div>
        <div style="padding:32px;">
          <p style="margin:0 0 12px;text-transform:uppercase;letter-spacing:0.16em;color:#8b4b22;font-size:12px;">
            DevoteeMatch
          </p>
          <h1 style="margin:0 0 16px;font-size:28px;line-height:1.2;color:#4a2412;">
            SMTP integration test
          </h1>
          <p style="margin:0 0 20px;font-size:16px;line-height:1.7;">
            Hare Krishna ${escapeHtml(details.name)}, this message confirms that the production SMTP configuration can authenticate and deliver mail.
          </p>
          <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.5;">
${rows}
          </table>
          <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#6b4c35;">
            If this email arrived, the Zoho SMTP connection, sender identity, and deliverability path are working.
          </p>
        </div>
      </div>
    </div>
  </body>
</html>`;
}

function logConfig(details, smtpUser, smtpPassConfigured) {
  console.log("DevoteeMatch SMTP test");
  console.log(`Mode: ${details.dryRun ? "dry-run" : "live"}`);
  console.log(`Recipient: ${details.to}`);
  console.log(`From: ${details.from}`);
  console.log(`SMTP host: ${details.smtpHost}`);
  console.log(`SMTP port: ${details.smtpPort}`);
  console.log(`SMTP secure: ${details.smtpSecure ? "true" : "false"}`);
  console.log(`SMTP user: ${smtpUser}`);
  console.log(`SMTP password configured: ${smtpPassConfigured ? "yes" : "no"}`);
  console.log(`Subject: ${details.subject}`);
  console.log(`Sent at (UTC): ${details.sentAt.toISOString()}`);
}

async function main() {
  const options = readOptions(process.argv);
  const smtpHost = requireEnv("SMTP_HOST", process.env.SMTP_HOST);
  const smtpUser = requireEnv("SMTP_USER", process.env.SMTP_USER);
  const from = requireEnv("EMAIL_FROM", process.env.EMAIL_FROM);
  const smtpPort = parsePort(process.env.SMTP_PORT, 587);
  const smtpSecure =
    process.env.SMTP_SECURE != null
      ? parseBoolean(process.env.SMTP_SECURE, smtpPort === 465)
      : smtpPort === 465;
  const smtpPass = process.env.SMTP_PASS || process.env.SMTP_PASSWORD || "";
  const details = {
    ...options,
    from,
    smtpHost,
    smtpPort,
    smtpSecure,
    sentAt: new Date(),
  };

  logConfig(details, smtpUser, Boolean(smtpPass));

  const text = buildTextEmail(details);
  const html = buildHtmlEmail(details);

  if (options.dryRun) {
    console.log("\n--- Plain text preview ---");
    console.log(text);
    console.log("\n--- HTML preview (first 500 chars) ---");
    console.log(html.slice(0, 500));
    console.log("\nDry-run complete. No email was sent.");
    return;
  }

  if (!smtpPass) {
    throw new Error("SMTP_PASS or SMTP_PASSWORD is required for a live send.");
  }

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  console.log("\nVerifying SMTP connection...");
  await transporter.verify();
  console.log("SMTP connection verified.");

  const info = await transporter.sendMail({
    from,
    to: details.to,
    subject: details.subject,
    text,
    html,
    replyTo: from,
    envelope: {
      from: smtpUser,
      to: details.to,
    },
    headers: {
      "X-DevoteeMatch-Test-Mail": "smtp-integration",
    },
  });

  console.log("\nEmail sent successfully.");
  console.log(`Message ID: ${info.messageId}`);
  console.log(`Accepted: ${Array.isArray(info.accepted) && info.accepted.length ? info.accepted.join(", ") : "(none)"}`);
  console.log(`Rejected: ${Array.isArray(info.rejected) && info.rejected.length ? info.rejected.join(", ") : "(none)"}`);
  if (info.response) {
    console.log(`SMTP response: ${info.response}`);
  }
}

main().catch((error) => {
  console.error("\nEmail test failed.");
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
