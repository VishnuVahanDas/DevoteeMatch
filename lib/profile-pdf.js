import path from "node:path";
import PDFDocument from "pdfkit";
import { getAge } from "@/lib/matching";
import { getQuestionnaireSections, formatAgeRange } from "@/lib/profile-questionnaire";

// pdfkit's built-in "Helvetica" is the base-14 PDF font, limited to WinAnsi
// encoding. Devotee names and spiritual titles routinely use IAST diacritics
// (e.g. "Vișhnu Vāhan Dās") that fall outside that range and render as mojibake
// under Helvetica, so every piece of text in this document is drawn with
// DejaVu Sans instead — a fully embedded Unicode font with IAST coverage.
//
// The .ttf path is built from process.cwd() rather than require.resolve()
// because Turbopack statically traces (and virtualizes) require.resolve()
// even inside createRequire(), so it no longer returns a real filesystem
// path once this module is bundled. A plain runtime string join is opaque
// to that static analysis and always resolves to the real file on disk.
const dejavuFontsDir = path.join(process.cwd(), "node_modules", "dejavu-fonts-ttf", "ttf");
const FONT_REGULAR = path.join(dejavuFontsDir, "DejaVuSans.ttf");
const FONT_BOLD = path.join(dejavuFontsDir, "DejaVuSans-Bold.ttf");
const FONT_ITALIC = path.join(dejavuFontsDir, "DejaVuSans-Oblique.ttf");

// Sacred palette — keep in sync with the app's Tailwind theme.
const COLORS = {
  cream: "#FAF8F5",
  maroon: "#800020",
  saffron: "#FF9933",
  gold: "#D4AF37",
  ink: "#2A1D16",
  muted: "#6B5B4F",
};

const PAGE_MARGIN = 44;
const HEADER_HEIGHT = 96;
const CONTENT_TOP = HEADER_HEIGHT + 26;
const PHOTO_SIZE = 96;

const STATUS_LABELS = {
  pending: "Email Pending",
  verified: "Ready for Temple Review",
  trusted: "Trusted Devotee",
  temple_verified: "Temple Verified",
};

const FALLBACK = "Not provided";

/**
 * Builds a styled A4 devotee profile PDF and returns the still-open
 * PDFDocument (a Node Readable stream). Caller is responsible for piping it.
 */
export function buildProfilePdf(profile) {
  const doc = new PDFDocument({
    size: "A4",
    autoFirstPage: false,
    bufferPages: true,
    margins: { top: 0, bottom: PAGE_MARGIN, left: 0, right: 0 },
    info: {
      Title: `DevoteeMatch Profile — ${profile.name}`,
      Author: "DevoteeMatch — ISKCON Gorakhpur",
    },
  });

  doc.registerFont("Body", FONT_REGULAR);
  doc.registerFont("Body-Bold", FONT_BOLD);
  doc.registerFont("Body-Italic", FONT_ITALIC);

  // Every page (including the first, since autoFirstPage is disabled)
  // goes through this listener so headings/background survive page breaks
  // caused by long free-text fields overflowing onto later pages.
  doc.on("pageAdded", () => paintPageChrome(doc));
  doc.addPage();

  const sections = getQuestionnaireSections(profile);

  renderIdentityBlock(doc, profile, sections);
  renderSpiritualSection(doc, profile, sections);
  renderPersonalSection(doc, profile, sections);
  renderContactSection(doc, sections);
  renderEducationSection(doc, sections);
  renderCareerSection(doc, sections);
  renderFamilySection(doc, sections);
  renderSocialAstroSection(doc, sections);
  renderPartnerPreferencesSection(doc, sections);
  renderBioSection(doc, profile);

  doc.end();
  return doc;
}

function contentWidth(doc) {
  return doc.page.width - PAGE_MARGIN * 2;
}

function paintPageChrome(doc) {
  const { width, height } = doc.page;

  // A page break can land mid-paragraph (pdfkit auto-paginates long text()
  // calls like the bio). Save the in-flight font/size/color so drawing the
  // header in a different font/size doesn't leak into — and corrupt the
  // line-wrap width of — the paragraph text that resumes right after this.
  const savedFont = doc._font;
  const savedFontSize = doc._fontSize;
  const savedFillColor = doc._fillColor;

  doc.rect(0, 0, width, height).fill(COLORS.cream);
  doc.rect(0, 0, width, HEADER_HEIGHT).fill(COLORS.maroon);

  doc
    .fillColor("#FFFFFF")
    .font("Body-Bold")
    .fontSize(19)
    .text("DevoteeMatch — ISKCON Gorakhpur", PAGE_MARGIN, 34, {
      width: width - PAGE_MARGIN * 2,
      align: "center",
    });

  doc
    .moveTo(PAGE_MARGIN, HEADER_HEIGHT - 8)
    .lineTo(width - PAGE_MARGIN, HEADER_HEIGHT - 8)
    .lineWidth(1.5)
    .strokeColor(COLORS.gold)
    .stroke();

  doc.x = PAGE_MARGIN;
  doc.y = CONTENT_TOP;

  if (savedFont) doc._font = savedFont;
  if (savedFontSize) doc._fontSize = savedFontSize;
  doc.fillColor(...(savedFillColor || [COLORS.ink, 1]));
}

function ensureSpace(doc, needed) {
  const bottom = doc.page.height - PAGE_MARGIN;
  if (doc.y + needed > bottom) {
    doc.addPage(); // repaints chrome and resets doc.x/doc.y via the listener
  }
}

function sectionHeader(doc, title, { accent = false } = {}) {
  ensureSpace(doc, 44);

  const barX = PAGE_MARGIN;
  const barY = doc.y + 2;
  const textX = barX + (accent ? 14 : 0);

  if (accent) {
    doc.rect(barX, barY, 4, 18).fill(COLORS.saffron);
  }

  doc
    .font("Body-Bold")
    .fontSize(14)
    .fillColor(COLORS.maroon)
    .text(title, textX, doc.y, { width: contentWidth(doc) - (accent ? 14 : 0) });

  doc.moveDown(0.35);
  doc
    .moveTo(PAGE_MARGIN, doc.y)
    .lineTo(doc.page.width - PAGE_MARGIN, doc.y)
    .lineWidth(1)
    .strokeColor(COLORS.gold)
    .stroke();
  doc.moveDown(0.6);
  doc.fillColor(COLORS.ink);
}

function normalizeValue(value) {
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

/**
 * Renders label/value pairs two-per-row, wrapping to a new page when needed.
 * Every field is shown — missing values fall back to "Not provided" so an
 * admin can see at a glance exactly what this devotee has and hasn't filled in.
 */
function fieldGrid(doc, fields) {
  if (fields.length === 0) return;

  const gap = 20;
  const width = contentWidth(doc);
  const colWidth = (width - gap) / 2;
  const rowHeight = 36;

  for (let i = 0; i < fields.length; i += 2) {
    ensureSpace(doc, rowHeight);
    const rowY = doc.y;
    const pair = [fields[i], fields[i + 1]].filter(Boolean);

    pair.forEach((field, col) => {
      const x = PAGE_MARGIN + col * (colWidth + gap);
      doc
        .font("Body-Bold")
        .fontSize(8.5)
        .fillColor(COLORS.muted)
        .text(field.label.toUpperCase(), x, rowY, { width: colWidth, characterSpacing: 0.6 });
      doc
        .font("Body")
        .fontSize(11)
        .fillColor(COLORS.ink)
        .text(normalizeValue(field.value) || FALLBACK, x, rowY + 13, { width: colWidth });
    });

    doc.y = rowY + rowHeight;
  }

  doc.x = PAGE_MARGIN;
  doc.moveDown(0.4);
}

/** Renders a list of bordered entry cards (education/career history). */
function entryCards(doc, entries, renderLines) {
  const width = contentWidth(doc);
  const lineHeight = 14;

  entries.forEach((entry) => {
    const lines = renderLines(entry);
    const cardHeight = lines.length * lineHeight + 16;
    ensureSpace(doc, cardHeight + 10);

    const cardY = doc.y;
    doc
      .roundedRect(PAGE_MARGIN, cardY, width, cardHeight, 6)
      .fillAndStroke("#FCF8F0", COLORS.gold);

    let lineY = cardY + 8;
    lines.forEach(({ text, bold, muted }) => {
      doc
        .font(bold ? "Body-Bold" : "Body")
        .fontSize(bold ? 11 : 9.5)
        .fillColor(muted ? COLORS.muted : COLORS.ink)
        .text(text, PAGE_MARGIN + 12, lineY, { width: width - 24 });
      lineY += lineHeight;
    });

    doc.x = PAGE_MARGIN;
    doc.y = cardY + cardHeight + 8;
  });
}

function renderIdentityBlock(doc, profile, sections) {
  const width = contentWidth(doc);
  const hasPhoto = Boolean(profile.profilePhoto);
  const textWidth = hasPhoto ? width - PHOTO_SIZE - 16 : width;
  const blockTop = doc.y;

  if (hasPhoto) {
    const photoX = PAGE_MARGIN + width - PHOTO_SIZE;
    try {
      doc.save();
      doc.rect(photoX, blockTop, PHOTO_SIZE, PHOTO_SIZE).clip();
      doc.image(profile.profilePhoto, photoX, blockTop, { fit: [PHOTO_SIZE, PHOTO_SIZE], align: "center", valign: "center" });
      doc.restore();
      doc
        .rect(photoX, blockTop, PHOTO_SIZE, PHOTO_SIZE)
        .lineWidth(1.5)
        .strokeColor(COLORS.gold)
        .stroke();
    } catch (error) {
      console.error("profile-pdf: skipping unreadable profile photo", error);
    }
  }

  doc
    .font("Body-Bold")
    .fontSize(24)
    .fillColor(COLORS.maroon)
    .text(profile.name, PAGE_MARGIN, blockTop, { width: textWidth });

  if (profile.spiritualName) {
    doc.moveDown(0.1);
    doc
      .font("Body-Italic")
      .fontSize(13)
      .fillColor(COLORS.saffron)
      .text(profile.spiritualName, PAGE_MARGIN, doc.y, { width: textWidth });
  }

  doc.moveDown(0.35);
  const location = sections.location;
  const locationLine = [
    profile.city || location.city || profile.location,
    location.state,
    profile.country || location.country,
  ].filter(Boolean).join(", ") || "Location not provided";
  doc
    .font("Body")
    .fontSize(10.5)
    .fillColor(COLORS.muted)
    .text(`${getAge(profile.dob)} yrs  •  ${profile.gender || "Not specified"}  •  ${locationLine}`, PAGE_MARGIN, doc.y, { width: textWidth });

  doc.moveDown(0.25);
  const submitted = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "Unknown";
  doc
    .font("Body")
    .fontSize(9)
    .fillColor(COLORS.muted)
    .text(`Status: ${STATUS_LABELS[profile.verificationStatus] || "Pending"}  •  Submitted ${submitted}`, PAGE_MARGIN, doc.y, { width: textWidth });

  // The photo column may be taller than the text column (or vice versa) —
  // drop to whichever is lower before drawing the divider rule.
  doc.y = Math.max(doc.y, blockTop + (hasPhoto ? PHOTO_SIZE : 0));

  doc.moveDown(0.9);
  doc
    .moveTo(PAGE_MARGIN, doc.y)
    .lineTo(doc.page.width - PAGE_MARGIN, doc.y)
    .lineWidth(0.75)
    .strokeColor(COLORS.gold)
    .stroke();
  doc.moveDown(0.7);
  doc.x = PAGE_MARGIN;
  doc.fillColor(COLORS.ink);
}

function renderSpiritualSection(doc, profile, sections) {
  const { spiritual } = sections;

  sectionHeader(doc, "Spiritual Profile & Sadhana", { accent: true });

  fieldGrid(doc, [
    { label: "ISKCON Affiliation", value: profile.iskconAffiliation },
    { label: "Temple Association", value: profile.temple || spiritual.temple },
    { label: "Initiation Status", value: spiritual.initiationStatus || (profile.isInitiated ? "Initiated" : "Not Initiated") },
    { label: "Diksha Year", value: profile.dikshaYear },
    { label: "Initiating Guru / Spiritual Master", value: profile.initiatingGuru || spiritual.spiritualMasterName },
    { label: "Years in Devotional Practice", value: profile.yearsPractice ? `${profile.yearsPractice} years` : null },
    { label: "Chanting Rounds", value: (profile.chantingRounds ?? spiritual.chantingRounds) != null ? `${profile.chantingRounds ?? spiritual.chantingRounds} rounds daily` : null },
    { label: "Chanting Since", value: spiritual.chantingSince },
    { label: "Temple Attendance", value: spiritual.templeAttendance },
    { label: "Four Regulative Principles", value: spiritual.fourPrinciples },
    { label: "Counsellor", value: spiritual.counsellorName },
    { label: "Counsellor Number", value: spiritual.counsellorNumber },
    { label: "Devotional Interests", value: profile.devotionalInterests },
  ]);

  ensureSpace(doc, 40);
  doc
    .font("Body-Bold")
    .fontSize(8.5)
    .fillColor(COLORS.muted)
    .text("SADHANA DETAILS", PAGE_MARGIN, doc.y, { width: contentWidth(doc), characterSpacing: 0.6 });
  doc.moveDown(0.2);
  doc
    .font("Body")
    .fontSize(10.5)
    .fillColor(COLORS.ink)
    .text(profile.sadhanaDetails || FALLBACK, PAGE_MARGIN, doc.y, { width: contentWidth(doc), lineGap: 2 });

  doc.moveDown(1);
}

function renderPersonalSection(doc, profile, sections) {
  const { physical, hobbies, location, questionnaire } = sections;
  const basic = questionnaire.basic || {};

  sectionHeader(doc, "Personal & Lifestyle Details");

  fieldGrid(doc, [
    { label: "Age", value: `${getAge(profile.dob)} years` },
    { label: "Gender", value: profile.gender },
    { label: "Marital Status", value: profile.maritalStatus },
    { label: "Surname", value: basic.surname },
    { label: "Mother Tongue", value: basic.motherTongue },
    { label: "Height", value: profile.height || physical.height },
    { label: "Weight", value: physical.weight },
    { label: "Complexion", value: physical.complexion },
    { label: "Disability", value: physical.disability },
    { label: "Education", value: profile.education },
    { label: "Profession", value: profile.profession },
    {
      label: "Location",
      value: [profile.city || location.city, location.state, profile.country || location.country, location.pincode]
        .filter(Boolean).join(", "),
    },
    { label: "Dietary Preference", value: formatDiet(profile) },
    { label: "Diet Type", value: hobbies.diet },
    { label: "Smoking", value: hobbies.smoke },
    { label: "Drinking", value: hobbies.drink },
    { label: "Contact Email", value: profile.email },
    { label: "Contact Mobile", value: profile.mobile },
  ]);

  doc.moveDown(1);
}

function renderContactSection(doc, sections) {
  const { contact } = sections;
  if (Object.keys(contact).length === 0) return;
  if (contact.visibility === "temple_admin") return;

  sectionHeader(doc, "Reference Contact Person");
  fieldGrid(doc, [
    { label: "Name", value: contact.name },
    { label: "Phone", value: contact.phone },
    { label: "Email", value: contact.email },
    { label: "Visibility", value: contact.visibility },
  ]);
  doc.moveDown(1);
}

function renderEmptyNote(doc, text) {
  ensureSpace(doc, 20);
  doc.font("Body").fontSize(10.5).fillColor(COLORS.muted).text(text, PAGE_MARGIN, doc.y, { width: contentWidth(doc) });
}

function renderEducationSection(doc, sections) {
  sectionHeader(doc, "Education History");

  if (sections.education.length === 0) {
    renderEmptyNote(doc, "No education entries yet.");
  } else {
    entryCards(doc, sections.education, (entry) => [
      { text: entry.degree || "Degree not provided", bold: true },
      { text: entry.institute || "Institute not provided" },
      { text: `${entry.startYear || "Start"} – ${entry.endYear || "End"}`, muted: true },
    ]);
  }

  doc.moveDown(0.6);
}

function renderCareerSection(doc, sections) {
  sectionHeader(doc, "Career History");

  if (sections.career.length === 0) {
    renderEmptyNote(doc, "No career entries yet.");
  } else {
    entryCards(doc, sections.career, (entry) => [
      { text: entry.designation || "Designation not provided", bold: true },
      { text: `${entry.employmentType || "Employment type not provided"} • ${entry.workingCity || "Working city not provided"}` },
      {
        text: `${entry.startYear || "Start"} – ${entry.endYear || "End"} • ${entry.annualSalary ? `Annual salary ${entry.annualSalary}` : "Annual salary not provided"}`,
        muted: true,
      },
    ]);
  }

  doc.moveDown(0.6);
}

function renderFamilySection(doc, sections) {
  const { family } = sections;

  sectionHeader(doc, "Family Background");
  fieldGrid(doc, [
    { label: "Father", value: family.fatherName },
    { label: "Father's Occupation", value: family.fatherOccupation },
    { label: "Mother", value: family.motherName },
    { label: "Mother's Occupation", value: family.motherOccupation },
    { label: "Brothers", value: family.brothers },
    { label: "Sisters", value: family.sisters },
  ]);
  doc.moveDown(1);
}

function renderSocialAstroSection(doc, sections) {
  const { socialAstro } = sections;

  sectionHeader(doc, "Social & Astrological Details");
  fieldGrid(doc, [
    { label: "Gotra", value: socialAstro.gotra },
    { label: "Caste", value: socialAstro.caste },
    { label: "Birth Time", value: socialAstro.birthTime },
    { label: "Birth Date", value: socialAstro.birthDate },
    {
      label: "Birth Place",
      value: [socialAstro.birthCity, socialAstro.birthState, socialAstro.birthCountry].filter(Boolean).join(", "),
    },
    { label: "Manglik Status", value: socialAstro.manglikStatus },
  ]);
  doc.moveDown(1);
}

function renderPartnerPreferencesSection(doc, sections) {
  const { partnerPreferences: prefs } = sections;

  sectionHeader(doc, "Partner Preferences", { accent: true });
  fieldGrid(doc, [
    { label: "Age Range", value: formatAgeRange(prefs.ageRange, prefs.ageMin, prefs.ageMax) },
    { label: "Height", value: prefs.height },
    { label: "Weight", value: prefs.weight },
    { label: "Marital Status", value: prefs.maritalStatus },
    { label: "Mother Tongue", value: prefs.motherTongue },
    { label: "Annual Income", value: prefs.annualIncome },
    { label: "Initiation Status", value: prefs.initiationStatus },
    { label: "Disability Status", value: prefs.disabilityStatus },
    { label: "Education Level", value: prefs.educationLevel },
    { label: "Profession Area", value: prefs.professionArea },
  ]);
  doc.moveDown(1);
}

function renderBioSection(doc, profile) {
  sectionHeader(doc, "About");

  const text = profile.bio && profile.bio.trim()
    ? profile.bio.trim()
    : "This devotee has not written a personal bio yet.";

  // No explicit height — pdfkit auto-paginates via the 'pageAdded' listener
  // above, so a long bio flows cleanly across pages instead of being cut off.
  doc
    .font("Body")
    .fontSize(11)
    .fillColor(COLORS.ink)
    .text(text, PAGE_MARGIN, doc.y, {
      width: contentWidth(doc),
      align: "justify",
      lineGap: 3,
    });
}

function formatDiet(profile) {
  if (profile.isVegan) return "Vegan";
  if (profile.isVegetarian) return "Vegetarian";
  return "Non-Vegetarian";
}
