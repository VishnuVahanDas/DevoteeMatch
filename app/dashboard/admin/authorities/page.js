import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { USER_ROLES } from "@/lib/verification";
import { listTempleAuthorities } from "@/lib/temple-authority-actions";
import TempleAuthoritiesManager from "@/components/TempleAuthoritiesManager";

export const dynamic = "force-dynamic";

export default async function TempleAuthoritiesPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });
  if (user?.role !== USER_ROLES.TEMPLE_ADMIN) redirect("/dashboard");

  const result = await listTempleAuthorities();
  const authorities = result.success ? result.data : [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-playfair)] text-3xl font-semibold">Temple Authorities</h1>
        <p className="mt-1 text-[#6B5B4F]">
          Temple authorities review and approve devotee profiles. These are staff accounts, not
          matrimonial profiles: they never appear in Discover or anywhere devotees can see them.
        </p>
      </div>

      <TempleAuthoritiesManager authorities={authorities} currentUserId={result.currentUserId} />
    </div>
  );
}
