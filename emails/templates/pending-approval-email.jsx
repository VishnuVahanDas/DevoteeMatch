import {
  Body,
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

export default function PendingApprovalEmail({ name = "Devotee" }) {
  const previewText = "Your DevoteeMatch application is now under review";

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

          <Heading style={h1}>Thank you, {name}</Heading>

          <Text style={text}>
            Your email address has been successfully verified. Your profile is now being reviewed by the temple administration.
          </Text>

          <Text style={text}>
            A representative will contact you shortly to verify your details in person. Once approved, you will receive another email and will be able to sign in to discover spiritually compatible matches.
          </Text>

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
