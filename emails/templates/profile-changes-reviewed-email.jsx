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

export default function ProfileChangesReviewedEmail({ name = "Devotee", approved = true, reason = "", url }) {
  const previewText = approved
    ? "Your DevoteeMatch profile changes are now visible"
    : "Your DevoteeMatch profile changes were not approved";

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

          <Heading style={h1}>
            {approved ? `Your changes are live, ${name}` : `Your changes were not approved, ${name}`}
          </Heading>

          {approved ? (
            <Text style={text}>
              The temple administration has reviewed and approved the recent changes to your profile. Devotees browsing Discover will now see your updated details.
            </Text>
          ) : (
            <>
              <Text style={text}>
                The temple administration reviewed the recent changes to your profile and did not approve them. Your previously approved profile is still visible to other devotees, unchanged.
              </Text>
              {reason ? (
                <Text style={text}>
                  <strong>Reason:</strong> {reason}
                </Text>
              ) : null}
              <Text style={text}>
                You can update your profile and submit the changes again at any time.
              </Text>
            </>
          )}

          {url ? (
            <Section style={buttonContainer}>
              <Button href={url} style={button}>
                View My Profile
              </Button>
            </Section>
          ) : null}

          <Hr style={hr} />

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

