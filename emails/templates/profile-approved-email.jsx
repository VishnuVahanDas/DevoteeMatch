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

export default function ProfileApprovedEmail({ name = "Devotee", url }) {
  const previewText = "Your DevoteeMatch profile has been approved";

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

          <Heading style={h1}>Your profile is approved, {name}</Heading>

          <Text style={text}>
            The temple administration has approved your profile. You can now sign in and appear in public discovery for spiritually compatible matches.
          </Text>

          <Text style={text}>
            If you still need to complete email verification, please finish that step first. Otherwise, you can continue directly to your dashboard.
          </Text>

          {url ? (
            <Section style={buttonContainer}>
              <Button href={url} style={button}>
                Sign In to DevoteeMatch
              </Button>
            </Section>
          ) : null}

          <Hr style={hr} />

          <Text style={footer}>
            If you did not create an account with DevoteeMatch, you can safely ignore this email.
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

