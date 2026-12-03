import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { USER_ROLES } from "@/lib/verification";
import { readSiteStatus } from "@/lib/site-status";
import LaunchCeremony from "@/components/launch/LaunchCeremony";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Launch | DevoteeMatch",
  robots: { index: false, follow: false },
};

export default async function LaunchPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    redirect("/login?callbackUrl=/launch");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });
  if (user?.role !== USER_ROLES.TEMPLE_ADMIN) {
    redirect("/dashboard");
  }

  const status = await readSiteStatus();
  const launchedAtLabel = status.launchedAt
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(status.launchedAt)
    : null;

  return <LaunchCeremony alreadyLaunched={status.launched} launchedAtLabel={launchedAtLabel} />;
}
