import { Readable } from "node:stream";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { USER_ROLES } from "@/lib/verification";
import { logAdminProfilePdfDownload } from "@/lib/admin-audit";
import { buildProfilePdf } from "@/lib/profile-pdf";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { id } = await params;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true },
  });

  if (!admin || admin.role !== USER_ROLES.TEMPLE_ADMIN) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  let profile;
  try {
    profile = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        gender: true,
        dob: true,
        height: true,
        maritalStatus: true,
        country: true,
        city: true,
        location: true,
        education: true,
        profession: true,
        iskconAffiliation: true,
        temple: true,
        spiritualName: true,
        isInitiated: true,
        dikshaYear: true,
        initiatingGuru: true,
        yearsPractice: true,
        chantingRounds: true,
        sadhanaDetails: true,
        devotionalInterests: true,
        bio: true,
        isVegetarian: true,
        isVegan: true,
        verificationStatus: true,
        createdAt: true,
        profilePhoto: true,
        preferences: true,
      },
    });
  } catch (error) {
    console.error("profile-pdf: failed to load devotee profile", error);
    return Response.json({ error: "Could not load the devotee profile" }, { status: 500 });
  }

  if (!profile) {
    return Response.json({ error: "Devotee profile not found" }, { status: 404 });
  }

  logAdminProfilePdfDownload(admin, profile.id, profile.email);

  let pdfStream;
  try {
    pdfStream = buildProfilePdf(profile);
  } catch (error) {
    console.error("profile-pdf: failed to generate PDF", error);
    return Response.json({ error: "Could not generate the PDF" }, { status: 500 });
  }

  // Stream chunks straight through to the response instead of buffering the
  // whole PDF in memory first — keeps RAM flat per request under PM2 clustering.
  const webStream = Readable.toWeb(pdfStream);

  return new Response(webStream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename=devotee-profile-${profile.id}.pdf`,
      "Cache-Control": "no-store",
    },
  });
}
