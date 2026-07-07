import Link from "next/link";

export default function ViewProfileLink({ userId, className }) {
  return (
    <Link
      href={`/dashboard/discover/${encodeURIComponent(userId)}`}
      className={className || "text-xs px-3 py-1 border border-[#E8DFD0] rounded-full hover:bg-[#FDF8F0]"}
    >
      View Profile
    </Link>
  );
}
