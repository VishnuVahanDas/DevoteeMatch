import Link from "next/link";

export default function TempleAccessNotice({
  badge = "Temple review pending",
  title,
  description,
  primaryHref = "/dashboard/profile",
  primaryLabel = "Complete My Profile",
  secondaryHref,
  secondaryLabel = "Back to Overview",
}) {
  return (
    <div className="sacred-card p-8 rounded-2xl border border-[#E8DFD0] bg-white">
      <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-3">{badge}</div>
      <h2 className="text-2xl font-semibold tracking-tight mb-3">{title}</h2>
      <p className="text-[#6B5B4F] leading-7 max-w-2xl">{description}</p>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href={primaryHref}
          className="sacred-button sacred-button-primary px-6 py-3 rounded-full text-sm font-medium"
        >
          {primaryLabel}
        </Link>
        {secondaryHref ? (
          <Link
            href={secondaryHref}
            className="px-6 py-3 rounded-full border border-[#E8DFD0] text-sm hover:bg-[#FDF8F0]"
          >
            {secondaryLabel}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
