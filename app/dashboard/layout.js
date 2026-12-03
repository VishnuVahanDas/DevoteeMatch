import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import DashboardShell from "@/components/DashboardShell";
import PresenceProvider from "@/components/PresenceProvider";
import { USER_ROLES, canAccessMatchmaking, getMatchmakingAccessState } from "@/lib/verification";
import { getUnreadNotificationCount } from "@/lib/notification-actions";
import { getAdminAttentionCounts, getMemberAttentionCounts } from "@/lib/attention-counts";

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      role: true,
      emailVerified: true,
      verificationStatus: true,
    },
  });

  if (!currentUser) {
    redirect("/login");
  }

  const isTempleAdmin = currentUser.role === USER_ROLES.TEMPLE_ADMIN;
  const canBrowseMatches = canAccessMatchmaking(currentUser);
  const accessState = getMatchmakingAccessState(currentUser);
  const [unreadNotifications, adminCounts, memberCounts] = await Promise.all([
    getUnreadNotificationCount(),
    isTempleAdmin ? getAdminAttentionCounts() : null,
    canBrowseMatches ? getMemberAttentionCounts(currentUser.id) : null,
  ]);

  // For temple authorities the bell also counts pending review work, which is
  // listed under "Waiting for review" on the notifications page.
  const unreadNotificationCount = unreadNotifications + (adminCounts?.total || 0);

  const navItems = [
    { href: "/dashboard", label: "Overview", icon: "LayoutDashboard" },
    { href: "/dashboard/profile", label: "My Profile", icon: "User" },
    { href: "/dashboard/account-management", label: "Account Management", icon: "Settings" },
  ];

  if (canBrowseMatches) {
    navItems.push(
      { href: "/dashboard/discover", label: "Discover Matches", icon: "Search" },
      { href: "/dashboard/saved", label: "Saved Profiles", icon: "Bookmark" },
      { href: "/dashboard/requests", label: "Connection Requests", icon: "Heart", badge: memberCounts?.requests },
      { href: "/dashboard/messages", label: "Messages", icon: "MessageCircle", badge: memberCounts?.messages },
    );
  }

  if (isTempleAdmin) {
    navItems.push({ href: "/dashboard/admin", label: "Temple Review", icon: "ShieldCheck", badge: adminCounts.reviews });
    navItems.push({ href: "/dashboard/admin/changes", label: "Profile Changes", icon: "FilePenLine", badge: adminCounts.changes });
    navItems.push({ href: "/dashboard/admin/reports", label: "Reports", icon: "Flag", badge: adminCounts.reports });
    navItems.push({ href: "/dashboard/admin/interactions", label: "Interactions", icon: "Users" });
    navItems.push({ href: "/dashboard/admin/authorities", label: "Temple Authorities", icon: "UserCog" });
    navItems.push({ href: "/dashboard/admin/emails", label: "Emails", icon: "Mail" });
    navItems.push({ href: "/dashboard/admin/site", label: "Site Status", icon: "Rocket" });
  }

  const statusBadge = isTempleAdmin
    ? "Temple Admin"
    : canBrowseMatches
      ? "Temple Verified"
      : currentUser.emailVerified
        ? "Email Confirmed"
        : "Email Verification Pending";

  const statusDescription = isTempleAdmin
    ? "Temple review tools are available here."
    : canBrowseMatches
      ? "You can browse matches and interact with approved devotees."
      : accessState === "awaiting_temple_review"
        ? "You can complete your profile now. Discovery, interests, and messaging unlock after temple review."
        : "Please confirm your email to activate your account.";

  return (
    <DashboardShell
      navItems={navItems}
      currentUser={currentUser}
      statusBadge={statusBadge}
      statusDescription={statusDescription}
      unreadNotificationCount={unreadNotificationCount}
    >
      {/* Only matchmaking-enabled users have matches, so only they need presence. */}
      <PresenceProvider enabled={canBrowseMatches}>{children}</PresenceProvider>
    </DashboardShell>
  );
}
