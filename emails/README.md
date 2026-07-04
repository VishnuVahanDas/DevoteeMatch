# DevoteeMatch Emails

Transactional emails built with React Email.

## Transport Priority

The helper in `emails/send.js` chooses the first available transport in this order:

1. Authenticated SMTP when `SMTP_HOST` is set
2. Resend when `RESEND_API_KEY` is set
3. Mailpit when `MAILPIT_HOST`/`MAILPIT_PORT` are set locally
4. Log-only fallback if nothing is configured

`SMTP_USER` and `SMTP_PASS` only supply the SMTP login. They do not activate SMTP without `SMTP_HOST`.

## SMTP Setup

`SMTP_HOST` is required for SMTP delivery. `SMTP_USER` and `SMTP_PASS` provide the login, and `EMAIL_FROM` is the sender shown to users and the envelope sender passed to Nodemailer.

```js
const mailOptions = {
  from: process.env.EMAIL_FROM,
  to: "recipient@example.com",
  subject: "Test Email from DevoteeMatch",
  text: "Hare Krishna. Your server SMTP configuration is officially live and working!",
};

transporter.sendMail(mailOptions, (error, info) => {
  if (error) return console.log(error);
  console.log("Message sent: %s", info.messageId);
});
```

Use `SMTP_PASS` or `SMTP_PASSWORD` for your provider secret or app password.

## Local Development
- Emails are logged to stdout (console).
- If Resend is configured, it will be used even in development.
- If Mailpit is running (`MAILPIT_HOST` + `MAILPIT_PORT`), emails are delivered there when no real provider is configured.
- View Mailpit emails at http://localhost:8025 (default Mailpit UI).

Run Mailpit:
```bash
# Using docker-compose (recommended)
docker compose up -d mailpit

# Or run standalone
docker run -d --rm -p 1025:1025 -p 8025:8025 axllent/mailpit
```

Once running, Mailpit UI is available at http://localhost:8025
SMTP is on localhost:1025 (or service name `mailpit:1025` inside Docker network).

## Production
- If `SMTP_HOST` is configured, the helper uses authenticated SMTP.
- Otherwise it falls back to Resend when `RESEND_API_KEY` is set.
- Set `EMAIL_FROM` to a verified sender address for your provider.

## Design Principles (inspired by Postmark)
- Clear, benefit-oriented subject lines
- Recognizable From name ("DevoteeMatch")
- Prominent, single primary CTA
- Short, scannable content
- Security notes + expiry
- Mobile-friendly
- Fallback plain-text version
- Warm, respectful tone appropriate for ISKCON devotees

## Templates
- `verification-email.jsx` - Sent after signup
- `reset-password-email.jsx` - Sent on forgot password

To preview locally you can use the React Email CLI or import in a test page.

## Production SMTP Test

Use the dedicated CLI test script to verify the live Zoho SMTP path with the values from `.env`:

```bash
npm run email:test
```

By default the test mail is sent to `vipul57612@gmail.com`. You can override the recipient or subject without touching the script:

```bash
npm run email:test -- --to someone@example.com --subject "Custom SMTP test"
```

If you only want to verify the rendered output and loaded environment variables without sending mail, use dry-run mode:

```bash
npm run email:test:dry
```

This test script uses authenticated SMTP only. It does not fall back to Resend or Mailpit.

