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

export default function ProfileSuggestionEmail({ name = "Devotee", suggestedName = "a devotee", url }) {
  const previewText = `The temple has recommended a profile for you on DevoteeMatch`;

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

          <Heading style={h1}>A profile has been recommended for you, {name}</Heading>

          <Text style={text}>
            The temple administration reviewed your profile and thinks {suggestedName} may be a spiritually
            compatible match worth considering.
          </Text>

          <Text style={text}>
            This is only a recommendation — nothing has been shared or connected automatically. Sign in to view
            the profile and, if it feels right, express interest as you normally would.
          </Text>

          {url ? (
            <Section style={buttonContainer}>
              <Button href={url} style={button}>
                View Recommended Profile
              </Button>
            </Section>
          ) : null}

          <Hr style={hr} />

          <Text style={footer}>
            If you did not expect this recommendation, you can safely ignore this email.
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
