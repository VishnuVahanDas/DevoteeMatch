import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Bell } from "lucide-react";
import { getMyNotifications, markNotificationRead } from "@/lib/notification-actions";
import NotificationsList from "@/components/NotificationsList";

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
