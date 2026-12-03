import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Bell, ShieldCheck, FilePenLine, Flag } from "lucide-react";
import { getMyNotifications, markNotificationRead } from "@/lib/notification-actions";
import NotificationsList from "@/components/NotificationsList";
import { USER_ROLES } from "@/lib/verification";
import { getAdminAttentionCounts } from "@/lib/attention-counts";

const ADMIN_ATTENTION_ITEMS = [
  { key: "reviews", href: "/dashboard/admin", icon: ShieldCheck, label: (n) => `${n} ${n === 1 ? "profile is" : "profiles are"} waiting for temple review` },
  { key: "changes", href: "/dashboard/admin/changes", icon: FilePenLine, label: (n) => `${n} ${n === 1 ? "devotee has" : "devotees have"} profile changes to approve` },
  { key: "reports", href: "/dashboard/admin/reports", icon: Flag, label: (n) => `${n} ${n === 1 ? "report needs" : "reports need"} review` },
];

function AdminAttention({ counts }) {
  const items = ADMIN_ATTENTION_ITEMS.filter((item) => counts[item.key] > 0);

  return (
    <section className="mb-8">
      <h2 className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-3">Waiting for review</h2>
      {items.length === 0 ? (
        <div className="sacred-card p-5 rounded-2xl text-sm text-[#6B5B4F]">Nothing is waiting for review right now.</div>
      ) : (
        <ul className="space-y-3">
          {items.map(({ key, href, icon: Icon, label }) => (
            <li key={key}>
              <Link
                href={href}
                className="sacred-card flex items-center gap-4 p-5 rounded-2xl border-l-4 border-[#9B2335] hover:bg-[#FDF8F0]"
              >
                <Icon size={20} className="text-[#9B2335] shrink-0" />
                <span className="flex-1 font-medium">{label(counts[key])}</span>
                <span className="text-sm text-[#9B2335]">Open →</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export const dynamic = 'force-dynamic';

const RELATED_LINK_BUILDERS = {
  PROFILE_SUGGESTION: async (relatedIds) => {
    if (relatedIds.length === 0) return new Map();
    const suggestions = await prisma.profileSuggestion.findMany({
      where: { id: { in: relatedIds } },
      select: { id: true, suggestedProfileId: true },
    });
    return new Map(
      suggestions.map((s) => [s.id, `/dashboard/discover/${s.suggestedProfileId}`])
    );
  },
};

async function attachLinks(notifications) {
  const relatedIdsByType = {};
  notifications.forEach((n) => {
    if (!n.relatedId || !RELATED_LINK_BUILDERS[n.type]) return;
    relatedIdsByType[n.type] = relatedIdsByType[n.type] || [];
    relatedIdsByType[n.type].push(n.relatedId);
  });

  const linkMapsByType = {};
  for (const type of Object.keys(relatedIdsByType)) {
    linkMapsByType[type] = await RELATED_LINK_BUILDERS[type](relatedIdsByType[type]);
  }

  return notifications.map((n) => ({
    ...n,
    href: linkMapsByType[n.type]?.get(n.relatedId) || null,
  }));
}

export default async function NotificationsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');

  const viewer = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });
  const adminCounts = viewer?.role === USER_ROLES.TEMPLE_ADMIN ? await getAdminAttentionCounts() : null;

  const result = await getMyNotifications();
  const notifications = result.success ? await attachLinks(result.data) : [];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Bell size={22} className="text-[#9B2335]" />
          <h1 className="text-3xl font-semibold tracking-tight">Notifications</h1>
        </div>
        <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Back to Overview</Link>
      </div>

      {adminCounts ? <AdminAttention counts={adminCounts} /> : null}

      {!result.success ? (
        <div className="sacred-card p-8 rounded-2xl text-center">
          <p className="text-[#8D1E31]">{result.error}</p>
        </div>
      ) : (
        <NotificationsList notifications={notifications} markNotificationReadAction={markNotificationRead} />
      )}
    </div>
  );
}
