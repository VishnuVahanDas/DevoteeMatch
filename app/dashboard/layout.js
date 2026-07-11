import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { DevotionalLogo } from "@/components/DevotionalLogo";
import { LayoutDashboard, User, Search, Heart, MessageCircle, ShieldCheck, Settings, Flag, Bookmark, Users, Bell } from "lucide-react";
import SignOutButton from "@/components/SignOutButton";
import { USER_ROLES, canAccessMatchmaking, getMatchmakingAccessState } from "@/lib/verification";
import { getUnreadNotificationCount } from "@/lib/notification-actions";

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
  const unreadNotificationCount = await getUnreadNotificationCount();

  const navItems = [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/dashboard/profile", label: "My Profile", icon: User },
    { href: "/dashboard/account-management", label: "Account Management", icon: Settings },
  ];

  if (canBrowseMatches) {
    navItems.push(
      { href: "/dashboard/discover", label: "Discover Matches", icon: Search },
      { href: "/dashboard/saved", label: "Saved Profiles", icon: Bookmark },
      { href: "/dashboard/requests", label: "Connection Requests", icon: Heart },
      { href: "/dashboard/messages", label: "Messages", icon: MessageCircle },
    );
  }

  if (isTempleAdmin) {
    navItems.push({ href: "/dashboard/admin", label: "Temple Review", icon: ShieldCheck });
    navItems.push({ href: "/dashboard/admin/reports", label: "Reports", icon: Flag });
    navItems.push({ href: "/dashboard/admin/interactions", label: "Interactions", icon: Users });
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
    <div className="min-h-screen flex bg-[#FDF8F0]">
      <aside className="w-72 border-r border-[#E8DFD0] bg-white flex flex-col">
        <div className="p-6 border-b border-[#E8DFD0]">
          <Link href="/dashboard">
            <DevotionalLogo size="sm" showTagline />
          </Link>
        </div>

        <nav className="p-3 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium hover:bg-[#FDF8F0] text-[#3F2A1E] mb-1"
              >
                <Icon size={18} className="text-[#9B2335]" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E8DFD0] mt-auto">
          <div className="px-3 py-2 mb-3">
            <div className="text-xs text-[#6B5B4F]">Signed in as</div>
            <div className="font-medium text-sm truncate">{currentUser?.name}</div>
            <div className="mt-2 inline-flex items-center rounded-full border border-[#C9A961]/40 bg-[#FFF7E6] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[1.8px] text-[#9B2335]">
              {statusBadge}
            </div>
            <p className="mt-2 text-xs leading-5 text-[#6B5B4F]">{statusDescription}</p>
          </div>
          <SignOutButton />
        </div>
      </aside>

      <div className="flex-1 flex flex-col">
        <header className="h-16 border-b border-[#E8DFD0] bg-white/90 flex items-center px-8 justify-between">
          <div className="text-sm text-[#6B5B4F]">
            Hare Krishna, <span className="font-medium text-[#3F2A1E]">{currentUser?.name?.split(" ")[0]}</span> 🙏
          </div>
          <div className="flex items-center gap-4 text-sm">
            <Link
              href="/dashboard/notifications"
              className="relative inline-flex items-center justify-center rounded-full border border-[#E8DFD0] w-9 h-9 hover:bg-[#FDF8F0]"
              aria-label={unreadNotificationCount > 0 ? `Notifications (${unreadNotificationCount} unread)` : 'Notifications'}
            >
              <Bell size={16} className="text-[#9B2335]" />
              {unreadNotificationCount > 0 ? (
                <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full bg-[#9B2335] px-1 text-[10px] font-semibold text-white">
                  {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                </span>
              ) : null}
            </Link>
            <Link href="/dashboard/profile" className="hover:underline">Edit Profile</Link>
          </div>
        </header>

        <main className="flex-1 p-8 overflow-auto">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
