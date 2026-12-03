import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { USER_ROLES, VERIFICATION_STATUSES } from "@/lib/verification";
import PublicProfileView, { PUBLIC_PROFILE_SELECT } from "@/components/PublicProfileView";

export const dynamic = "force-dynamic";

// "View as others see it": renders the signed-in devotee's own profile with
// exactly the fields, photos and approved values another member would see on
// Discover. Pending edits and unapproved photos are intentionally excluded.
export default async function ProfilePreviewPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const profile = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: PUBLIC_PROFILE_SELECT,
  });

  if (!profile) return <div>Error loading profile.</div>;
  if (profile.role === USER_ROLES.TEMPLE_ADMIN) redirect("/dashboard/profile");

  const [pendingRevision, pendingPhotoCount] = await Promise.all([
    prisma.profileRevision.findFirst({
      where: { userId: profile.id, status: "PENDING" },
      select: { id: true },
    }),
    prisma.profilePhoto.count({
      where: { userId: profile.id, approved: false },
    }),
  ]);

  const isPublic = profile.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED;
  const hasPendingChanges = Boolean(pendingRevision) || pendingPhotoCount > 0;

  const notices = [];
  if (!isPublic) {
    notices.push(
      "Your profile is not visible in Discover yet. After temple review approves it, this is how it will look to other devotees."
    );
  }
  if (hasPendingChanges) {
    notices.push(
      "You have edits or photos waiting for temple review. They are not shown here, because others keep seeing your approved profile until the changes are approved."
    );
  }

  return (
    <div>
      <div className="mb-6 rounded-2xl border border-[#C9A961]/50 bg-[#FFF7E6] px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-[2px] text-[#9B2335] font-semibold">Preview mode</div>
          <p className="text-sm text-[#6B5B4F] mt-1">
            This is how your profile appears to other devotees.
          </p>
          {notices.map((notice) => (
            <p key={notice} className="text-sm text-[#9B5B17] mt-2">{notice}</p>
          ))}
        </div>
        <Link
          href="/dashboard/profile"
          className="sacred-button sacred-button-primary px-5 py-2.5 rounded-full text-sm font-medium whitespace-nowrap self-start md:self-center"
        >
          ← Back to edit profile
        </Link>
      </div>

      <PublicProfileView
        profile={profile}
        eyebrow="Your public profile"
        subtitle="Viewed as another devotee would see it."
        sidebarTop={(
          <section className="sacred-card p-6 rounded-2xl">
            <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-2">Compatibility</div>
            <p className="text-sm text-[#6B5B4F] leading-7">
              Each devotee who views your profile also sees a compatibility score between you and them, based on spiritual practice, lifestyle, location and age.
            </p>
          </section>
        )}
        nextStep={(
          <section className="sacred-card p-6 rounded-2xl">
            <h2 className="text-lg font-semibold tracking-tight mb-3">Want to change something?</h2>
            <p className="text-sm text-[#6B5B4F] leading-7">
              Fields showing &ldquo;Not shared&rdquo; are ones you haven&apos;t filled in yet. Adding them helps others get to know you.
            </p>
            <Link href="/dashboard/profile" className="inline-block mt-3 text-sm text-[#9B2335] hover:underline">
              Edit my profile →
            </Link>
          </section>
        )}
      />
    </div>
  );
}
