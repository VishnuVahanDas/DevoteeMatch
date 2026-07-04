"use client";

import { signOut } from "@/lib/auth-client";
import { useRouter } from "next/navigation";

export default function SignOutButton() {
  const router = useRouter();

  const handleSignOut = async () => {
    await signOut();
    router.push("/login");
  };

  return (
    <button
      onClick={handleSignOut}
      className="flex w-full items-center gap-2 text-sm text-[#6B5B4F] hover:text-[#9B2335] px-3 py-2 rounded-lg hover:bg-[#FDF8F0]"
    >
      Sign Out
    </button>
  );
}
