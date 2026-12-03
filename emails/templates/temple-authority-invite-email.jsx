import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import * as React from "react";

export default function TempleAuthorityInviteEmail({ url, name = "Prabhu" }) {
  const previewText = "You have been added as a DevoteeMatch temple authority";

  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Text style={brand}>DevoteeMatch</Text>
            <Text style={tagline}>by ISKCON Gorakhpur Grihastha Devotees</Text>
          </Section>

          <Heading style={h1}>Hare Krishna, {name}</Heading>

          <Text style={text}>
            You have been added as a temple authority on DevoteeMatch. Temple authorities
            review and approve devotee profiles. This is a staff account, not a matrimonial
            profile, and it is never shown to devotees.
          </Text>

          <Text style={text}>
            Click the button below to set your password. After that, sign in with this
            email address and your new password.
          </Text>

          <Section style={buttonContainer}>
            <Button
              href={url}
              style={button}
            >
              Set My Password
            </Button>
          </Section>

          <Text style={text}>
            Or paste this link into your browser:
          </Text>
          <Text style={link}>{url}</Text>

          <Hr style={hr} />

          <Text style={footer}>
            This link expires in 1 hour for security. If it has expired, use
            &ldquo;Forgot password&rdquo; on the login page with this email address, or ask
            another temple authority to resend the invite.
          </Text>

          <Text style={footer}>
            If you were not expecting this, you can safely ignore this email.
          </Text>

          <Text style={footer}>
            Jai Srila Prabhupada 🙏
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const main = {
  backgroundColor: "#FDF8F0",
  fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

const container = {
  margin: "0 auto",
  padding: "24px 0 48px",
  maxWidth: "560px",
};

const header = {
  marginBottom: "32px",
};

const brand = {
  fontSize: "28px",
  fontWeight: 600,
  color: "#9B2335",
  margin: "0",
  letterSpacing: "-0.5px",
};

const tagline = {
  fontSize: "12px",
  color: "#6B5B4F",
  margin: "4px 0 0",
  textTransform: "uppercase",
  letterSpacing: "1.5px",
};

const h1 = {
  color: "#3F2A1E",
  fontSize: "24px",
  fontWeight: 600,
  margin: "0 0 16px",
  lineHeight: "1.3",
};

const text = {
  color: "#3F2A1E",
  fontSize: "16px",
  lineHeight: "26px",
  margin: "0 0 16px",
};

const buttonContainer = {
  margin: "24px 0",
};

const button = {
  backgroundColor: "#9B2335",
  color: "#fff",
  fontSize: "16px",
  fontWeight: 500,
  padding: "12px 24px",
  borderRadius: "9999px",
  textDecoration: "none",
  display: "inline-block",
};

const link = {
  color: "#9B2335",
  fontSize: "14px",
  wordBreak: "break-all",
  margin: "0 0 24px",
};

const hr = {
  borderColor: "#E8DFD0",
  margin: "32px 0",
};

const footer = {
  color: "#6B5B4F",
  fontSize: "13px",
  lineHeight: "20px",
  margin: "0 0 8px",
};
