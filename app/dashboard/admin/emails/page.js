import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { USER_ROLES } from "@/lib/verification";
import { EMAIL_CATALOG, renderEmailPreview } from "@/emails/send.js";
import EmailTemplatesList from "@/components/EmailTemplatesList";

export const dynamic = "force-dynamic";

// Sample data used only for these previews. Nothing is sent from this page.
function sampleProps(baseURL) {
  const link = (path) => new URL(path, baseURL).toString();
  return {
    verification: { name: "Madhava Das", url: link("/api/auth/verify-email?token=sample") },
    emailChange: { name: "Madhava Das", url: link("/api/auth/verify-email?token=sample") },
    pendingApproval: { name: "Madhava Das" },
    completeProfileReminder: {
      name: "Madhava Das",
      url: link("/dashboard/profile"),
      missing: ["Profile photo", "About me", "Temple", "Family details"],
      note: "Temple review happens every Sunday. Please complete your profile before then.",
      emailConfirmed: true,
    },
    profileApproved: { name: "Madhava Das", url: link("/login") },
    profileChangesApproved: { name: "Madhava Das", reason: "", url: link("/dashboard/profile") },
    profileChangesRejected: {
      name: "Madhava Das",
      reason: "Please upload a clearer photo where your face is visible.",
      url: link("/dashboard/profile"),
    },
    profileSuggestion: { name: "Madhava Das", suggestedName: "Radhika Devi Dasi", url: link("/dashboard/discover/sample") },
    resetPassword: { name: "Madhava Das", url: link("/api/auth/reset-password/sample?callbackURL=%2Freset-password") },
    templeAuthorityInvite: {
      name: "Madhava Das",
      url: link("/api/auth/reset-password/sample?callbackURL=%2Freset-password%3Finvite%3D1"),
    },
  };
}

export default async function EmailTemplatesPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });
  if (user?.role !== USER_ROLES.TEMPLE_ADMIN) redirect("/dashboard");

  const baseURL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const samples = sampleProps(baseURL);

  const emails = await Promise.all(
    Object.entries(EMAIL_CATALOG).map(async ([key, entry]) => {
      const { subject, html } = await renderEmailPreview(key, samples[key] || {});
      return { key, label: entry.label, sentWhen: entry.sentWhen, subject, html };
    })
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-playfair)] text-3xl font-semibold">Emails</h1>
        <p className="mt-1 text-[#6B5B4F]">
          Every email DevoteeMatch sends, shown with sample details. Real emails use the devotee&apos;s own name
          and details. Nothing is sent from this page.
        </p>
      </div>
      <EmailTemplatesList emails={emails} />
    </div>
  );
}
