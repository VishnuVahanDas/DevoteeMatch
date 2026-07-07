function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatLastSeen(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return null;

  const now = new Date();
  if (isSameDay(d, now)) return "Last Active: Today";

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, yesterday)) return "Last Active: Yesterday";

  const day = d.getDate();
  const month = d.toLocaleDateString("en-US", { month: "short" });
  const year = d.getFullYear();
  return `Last Seen ${day} ${month}, ${year}`;
}

export default function LastSeenBadge({ date, className }) {
  if (date == null) return null;

  const label = formatLastSeen(date);
  if (!label) return null;

  return (
    <span className={className || "text-xs text-[#6B5B4F]"}>{label}</span>
  );
}
