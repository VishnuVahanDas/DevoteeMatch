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

export default function VerificationEmail({
  url,
  name = "Devotee",
  heading,
  introText,
  buttonLabel = "Verify Email Address",
  footerNote,
  previewText = "Verify your email to join DevoteeMatch",
}) {
  const resolvedHeading = heading || `Verify your email, ${name}`;
  const resolvedIntro = introText || (
    "Thank you for creating a profile on DevoteeMatch. To complete your registration and " +
    "begin discovering spiritually compatible matches, please verify your email address."
  );
  const resolvedFooterNote = footerNote || (
    "If you did not create an account with DevoteeMatch, you can safely ignore this email. " +
    "This link will expire in 24 hours for your security."
  );

  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={container}>
          {/* Header / Brand */}
          <Section style={header}>
            <Text style={brand}>DevoteeMatch</Text>
            <Text style={tagline}>by ISKCON Gorakhpur Grihastha Devotees</Text>
          </Section>

          <Heading style={h1}>{resolvedHeading}</Heading>

          <Text style={text}>
            {resolvedIntro}
          </Text>

          <Section style={buttonContainer}>
            <Button
              href={url}
              style={button}
            >
              {buttonLabel}
            </Button>
          </Section>

          <Text style={text}>
            Or copy and paste this link into your browser:
          </Text>
          <Text style={link}>{url}</Text>

          <Hr style={hr} />

          <Text style={footer}>
            {resolvedFooterNote}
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
