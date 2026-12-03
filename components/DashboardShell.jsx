"use client";

import { useState } from "react";
import Link from "next/link";
import { DevotionalLogo } from "@/components/DevotionalLogo";
import SignOutButton from "@/components/SignOutButton";
import {
  LayoutDashboard,
  User,
  Search,
  Heart,
  MessageCircle,
  ShieldCheck,
  Settings,
  Flag,
  FilePenLine,
  Bookmark,
  Users,
  Bell,
  Rocket,
  UserCog,
  Mail,
  Menu,
  X,
} from "lucide-react";

const NAV_ICONS = {
  LayoutDashboard,
  User,
  Search,
  Heart,
  MessageCircle,
  ShieldCheck,
  Settings,
  Flag,
  FilePenLine,
  Bookmark,
  Users,
  Rocket,
  UserCog,
  Mail,
};

export default function DashboardShell({
  navItems,
  currentUser,
  statusBadge,
  statusDescription,
  unreadNotificationCount,
  children,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[#FDF8F0]">
      {menuOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`dashboard-sidebar fixed inset-y-0 left-0 z-40 w-72 border-r border-[#E8DFD0] bg-white flex flex-col lg:static lg:z-auto ${menuOpen ? "open" : ""}`}
      >
        <div className="p-6 border-b border-[#E8DFD0] flex items-center justify-between">
          <Link href="/dashboard" onClick={() => setMenuOpen(false)}>
            <DevotionalLogo size="sm" showTagline />
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-[#FDF8F0] text-[#3F2A1E]"
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="p-3 flex-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium hover:bg-[#FDF8F0] text-[#3F2A1E] mb-1"
              >
                <Icon size={18} className="text-[#9B2335]" />
                <span className="flex-1">{item.label}</span>
                {item.badge > 0 ? (
                  <span
                    className="inline-flex items-center justify-center min-w-[22px] h-[22px] rounded-full bg-[#9B2335] px-1.5 text-[11px] font-semibold text-white"
                    aria-label={`${item.badge} waiting`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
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

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-[#E8DFD0] bg-white/90 flex items-center px-4 sm:px-8 justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#E8DFD0] text-[#3F2A1E] shrink-0"
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <div className="text-sm text-[#6B5B4F] truncate">
              Hare Kṛṣṇa, <span className="font-medium text-[#3F2A1E]">{currentUser?.name?.split(" ")[0]}</span> 🙏
            </div>
          </div>
          <div className="flex items-center gap-3 sm:gap-4 text-sm shrink-0">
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
            <Link href="/dashboard/profile" className="hover:underline whitespace-nowrap">Edit Profile</Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 overflow-auto">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
