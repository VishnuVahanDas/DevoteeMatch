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

export default function CompleteProfileReminderEmail({
  name = "Devotee",
  url,
  missing = [],
  note = "",
  emailConfirmed = true,
}) {
  const previewText = "Please complete your DevoteeMatch profile";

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
            Thank you for joining DevoteeMatch. The temple team would like to review your profile, but some
            important details are still missing. A complete profile helps us verify you and helps other
            devotees understand you better.
          </Text>

          {missing.length > 0 ? (
            <>
              <Text style={text}>Please add:</Text>
              <ul style={list}>
                {missing.map((item) => (
                  <li key={item} style={listItem}>{item}</li>
                ))}
              </ul>
            </>
          ) : null}

          {note ? (
            <Section style={noteBox}>
              <Text style={noteLabel}>Message from the temple team</Text>
              <Text style={noteText}>{note}</Text>
            </Section>
          ) : null}

          {!emailConfirmed ? (
            <Text style={text}>
              You have not confirmed your email address yet, so you cannot sign in. Open the link below and
              click &ldquo;Resend verification email&rdquo;, then use the link in that email to confirm. After
              that you can sign in and complete your profile.
            </Text>
          ) : null}

          {url ? (
            <Section style={buttonContainer}>
              <Button href={url} style={button}>
                {emailConfirmed ? "Complete My Profile" : "Confirm My Email"}
              </Button>
            </Section>
          ) : null}

          <Hr style={hr} />

          <Text style={footer}>
            You are receiving this because you created a DevoteeMatch profile. If you no longer wish to use
            DevoteeMatch, you can delete your account from Account Management.
          </Text>

          <Text style={footer}>Jai Srila Prabhupada 🙏</Text>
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


const list = {
  color: "#3F2A1E",
  fontSize: "16px",
  lineHeight: "26px",
  margin: "0 0 16px",
  paddingLeft: "24px",
};

const listItem = {
  margin: "0 0 4px",
};

const noteBox = {
  backgroundColor: "#FFF7E6",
  border: "1px solid #E8DFD0",
  borderRadius: "12px",
  padding: "12px 16px",
  margin: "0 0 16px",
};

const noteLabel = {
  color: "#9B2335",
  fontSize: "12px",
  textTransform: "uppercase",
  letterSpacing: "1.5px",
  margin: "0 0 6px",
};

const noteText = {
  color: "#3F2A1E",
  fontSize: "15px",
  lineHeight: "24px",
  margin: "0",
  whiteSpace: "pre-wrap",
};
