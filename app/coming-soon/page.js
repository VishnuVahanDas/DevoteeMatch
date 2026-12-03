import Link from "next/link";
import { redirect } from "next/navigation";
import { LotusIcon } from "@/components/DevotionalLogo";
import DarshanFrame from "@/components/launch/DarshanFrame";
import { DARSHAN, DEDICATION, COMING_SOON_COPY } from "@/components/launch/dedication";
import { getSiteStatus, SITE_MODES } from "@/lib/site-status";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Coming soon | DevoteeMatch",
  description: "DevoteeMatch, a matrimonial service for sincere devotees of Lord Krishna, is opening soon.",
};

export default async function ComingSoonPage() {
  const status = await getSiteStatus();
  if (status.mode === SITE_MODES.OPEN) {
    redirect("/");
  }

  const isMaintenance = status.mode === SITE_MODES.MAINTENANCE;
  const title = isMaintenance ? COMING_SOON_COPY.maintenanceTitle : COMING_SOON_COPY.preLaunchTitle;
  const body = isMaintenance
    ? status.maintenanceMessage || COMING_SOON_COPY.maintenanceBody
    : COMING_SOON_COPY.preLaunchBody;
  const adminHref = isMaintenance ? "/login?callbackUrl=/dashboard/admin/site" : "/login?callbackUrl=/launch";

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#FDF8F0] text-[#3F2A1E]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,170,60,0.18),transparent_60%)]" />

      <main className="relative mx-auto flex max-w-4xl flex-col items-center px-5 pb-16 pt-12 text-center sm:pt-16">
        <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-[#E8DFD0] bg-white px-4 py-1.5 text-sm text-[#6B5B4F]">
          <LotusIcon size={16} className="text-[#FF7A1A]" />
          {DEDICATION.eyebrow}
        </div>

        <div className="grid w-full max-w-2xl grid-cols-2 gap-5 sm:gap-8">
          <DarshanFrame {...DARSHAN.gauraNitai} pranama={null} priority />
          <DarshanFrame {...DARSHAN.prabhupada} pranama={null} title={null} priority />
        </div>

        <h1 className="mt-12 font-[family-name:var(--font-playfair)] text-4xl font-semibold tracking-tight text-[#9B2335] sm:text-5xl">
          {title}
        </h1>
        <p className="mt-5 max-w-xl whitespace-pre-line text-lg leading-relaxed text-[#6B5B4F]">{body}</p>

        <div className="mt-10 text-sm text-[#6B5B4F]/80">
          {DEDICATION.mahamantra.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>

        <Link href={adminHref} className="mt-12 text-xs text-[#6B5B4F]/70 underline-offset-4 hover:underline">
          Temple admin sign in
        </Link>
      </main>
    </div>
  );
}
