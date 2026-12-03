import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { USER_ROLES } from "@/lib/verification";
import { readSiteStatus, SITE_MODES } from "@/lib/site-status";
import MaintenanceModeForm from "@/components/launch/MaintenanceModeForm";
import { Rocket, Wrench, Globe } from "lucide-react";

export const dynamic = "force-dynamic";

const MODE_META = {
  [SITE_MODES.PRE_LAUNCH]: { label: "Not launched yet", icon: Rocket, className: "bg-[#FDF1D6] text-[#9B5B17]" },
  [SITE_MODES.MAINTENANCE]: { label: "Closed for maintenance", icon: Wrench, className: "bg-red-50 text-red-800" },
  [SITE_MODES.OPEN]: { label: "Open to the public", icon: Globe, className: "bg-emerald-50 text-emerald-900" },
};

export default async function SiteStatusPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });
  if (user?.role !== USER_ROLES.TEMPLE_ADMIN) redirect("/dashboard");

  const status = await readSiteStatus();
  const meta = MODE_META[status.mode];
  const Icon = meta.icon;
  const launchedAtLabel = status.launchedAt
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(status.launchedAt)
    : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-playfair)] text-3xl font-semibold">Site Status</h1>
        <p className="mt-1 text-[#6B5B4F]">Launch DevoteeMatch, or close it for maintenance.</p>
      </div>

      <div className="rounded-2xl border border-[#E8DFD0] bg-white p-6">
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${meta.className}`}>
          <Icon className="h-4 w-4" aria-hidden />
          {meta.label}
        </span>
        {launchedAtLabel ? <p className="mt-3 text-sm text-[#6B5B4F]">Launched {launchedAtLabel}</p> : null}

        <div className="mt-6">
          {status.launched ? (
            <MaintenanceModeForm maintenanceMode={status.maintenanceMode} maintenanceMessage={status.maintenanceMessage} />
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-[#6B5B4F]">
                Visitors currently see only the coming-soon page. Only temple admins can sign in and use the site.
              </p>
              <Link
                href="/launch"
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF9F1C] to-[#9B2335] px-6 py-3 text-sm font-semibold text-white"
              >
                <Rocket className="h-4 w-4" aria-hidden />
                Open the launch ceremony
              </Link>
            </div>
          )}
        </div>
      </div>

      {status.launched ? (
        <Link href="/launch" className="inline-block text-sm text-[#9B2335] underline-offset-4 hover:underline">
          View the launch ceremony page
        </Link>
      ) : null}
    </div>
  );
}
