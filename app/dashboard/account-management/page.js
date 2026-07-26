import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import Link from "next/link";
import AccountManagementSection from "@/components/AccountManagementSection";
import BlockedUsersSection from "@/components/BlockedUsersSection";
import { getBlockedUsers, unblockUser } from "@/lib/report-actions";

export const dynamic = 'force-dynamic';

function getSearchParamValue(searchParams, key) {
  const value = searchParams?.[key];
  return Array.isArray(value) ? value[0] : value;
}

export default async function AccountManagementPage({ searchParams }) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    return <div>Please log in.</div>;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true, mobile: true },
  });

  if (!user) {
    return <div>Error loading account settings.</div>;
  }

  const resolvedSearchParams = (await searchParams) || {};
  const passwordChanged = getSearchParamValue(resolvedSearchParams, 'passwordChanged') === '1';
  const passwordError = getSearchParamValue(resolvedSearchParams, 'passwordError') || '';
  const deleteError = getSearchParamValue(resolvedSearchParams, 'deleteError') || '';
  const mobileUpdated = getSearchParamValue(resolvedSearchParams, 'mobileUpdated') === '1';
  const mobileError = getSearchParamValue(resolvedSearchParams, 'mobileError') || '';
  const emailChangeRequested = getSearchParamValue(resolvedSearchParams, 'emailChangeRequested') === '1';
  const emailChangeError = getSearchParamValue(resolvedSearchParams, 'emailChangeError') || '';
  const emailChanged = getSearchParamValue(resolvedSearchParams, 'emailChanged') === '1';

  const blockedUsersResult = await getBlockedUsers();
  const blockedUsers = blockedUsersResult.success ? blockedUsersResult.data : [];

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Account Management</h1>
          <p className="mt-2 text-sm text-[#6B5B4F]">
            Manage your password and permanently delete your DevoteeMatch account from here.
          </p>
        </div>
        <Link href="/dashboard/profile" className="text-sm text-[#9B2335] hover:underline">Back to Profile</Link>
      </div>

      <AccountManagementSection
        email={user.email}
        mobile={user.mobile}
        passwordChanged={passwordChanged}
        passwordError={passwordError}
        deleteError={deleteError}
        mobileUpdated={mobileUpdated}
        mobileError={mobileError}
        emailChangeRequested={emailChangeRequested}
        emailChangeError={emailChangeError}
        emailChanged={emailChanged}
      />

      <BlockedUsersSection
        initialBlockedUsers={blockedUsers}
        unblockUserAction={unblockUser}
      />
    </div>
  );
}
