import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { calculateCompatibility, getAge } from "@/lib/matching";
import MatchCard from "@/components/MatchCard";
import Link from "next/link";
import { expressInterest } from "@/lib/actions";
import { USER_ROLES, VERIFICATION_STATUSES, canAccessMatchmaking, getMatchmakingAccessState } from "@/lib/verification";
import { getBlockedUserIdSet } from "@/lib/report-actions";
import { saveProfile, unsaveProfile, getSavedProfileIdSet } from "@/lib/saved-profile-actions";
import { getSuggestedProfileIdSet } from "@/lib/suggestion-actions";
import { hideProfile, unhideProfile, getHiddenProfiles, getHiddenProfileIdSet } from "@/lib/hidden-profile-actions";
import TempleAccessNotice from "@/components/TempleAccessNotice";
import HiddenProfilesSection from "@/components/HiddenProfilesSection";
import PartnerFilterFields from "@/components/PartnerFilterFields";
import { savePartnerFilters } from "@/lib/partner-filter-actions";
import {
  getPartnerFilters,
  createPartnerFilterEvaluator,
  countActiveFilters,
  getFilterableAttributes,
} from "@/lib/partner-filters";
import SavedProfilesSection from "@/components/SavedProfilesSection";
import { buildSavedProfileEntries } from "@/lib/saved-profile-entries";

export const dynamic = 'force-dynamic';

export default async function DiscoverMatches({ searchParams }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return <div>Please log in.</div>;
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
  });

  if (!currentUser) return <div>Error loading profile.</div>;

  const isTempleAdmin = currentUser.role === USER_ROLES.TEMPLE_ADMIN;

  if (!canAccessMatchmaking(currentUser) && !isTempleAdmin) {
    const accessState = getMatchmakingAccessState(currentUser);
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-semibold tracking-tight">Discover Matches</h1>
          <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Back to Overview</Link>
        </div>

        <TempleAccessNotice
          badge={accessState === "awaiting_temple_review" ? "Temple Review Pending" : "Profile Locked"}
          title="Discovery unlocks after temple review."
          description="You are signed in after email confirmation, and you can continue completing your profile. Other devotees stay hidden until temple administration approves your profile details."
          primaryHref="/dashboard/profile"
          primaryLabel="Complete My Profile"
          secondaryHref="/dashboard"
          secondaryLabel="Back to Overview"
        />
      </div>
    );
  }

  // Get search params for filters
  const params = await searchParams;
  const locationSearch = params.location || '';
  const initiatedFilter = params.initiated || 'all'; // all, initiated, open
  const minComp = params.minComp ? parseInt(params.minComp) : 0;
  const view = !isTempleAdmin && (params.view === 'hidden' || params.view === 'saved') ? params.view : 'matches';

  // Blocked relationships are hidden in both directions: if A blocked B, neither sees the other.
  const blockedUserIds = await getBlockedUserIdSet(currentUser.id);
  const savedProfileIds = await getSavedProfileIdSet(currentUser.id);
  const suggestedProfileIds = await getSuggestedProfileIdSet(currentUser.id);
  // "Not interested" profiles are hidden from this user's Discover only (one-way).
  const hiddenProfileIds = await getHiddenProfileIdSet(currentUser.id);

  // Tab counts exclude blocked users, matching what each list actually shows.
  const tabCounts = {
    saved: [...savedProfileIds].filter((id) => !blockedUserIds.has(id)).length,
    hidden: [...hiddenProfileIds].filter((id) => !blockedUserIds.has(id)).length,
  };

  if (view === 'saved') {
    const savedProfiles = await buildSavedProfileEntries(currentUser, { isTempleAdmin });

    return (
      <div>
        <DiscoverHeader />
        <DiscoverTabs view={view} counts={{ ...tabCounts, saved: savedProfiles.length }} />
        <SavedProfilesSection
          initialSavedProfiles={savedProfiles}
          isTempleAdmin={isTempleAdmin}
          unsaveProfileAction={unsaveProfile}
          expressInterestAction={expressInterest}
        />
      </div>
    );
  }

  if (view === 'hidden') {
    const hiddenResult = await getHiddenProfiles();
    const hiddenRows = hiddenResult.success ? hiddenResult.data : [];
    const hiddenProfiles = hiddenRows.map((row) => ({
      hiddenRecordId: row.id,
      profile: row.hiddenProfile,
      age: getAge(row.hiddenProfile.dob),
      compatibility: calculateCompatibility(currentUser, row.hiddenProfile),
    }));

    return (
      <div>
        <DiscoverHeader />
        <DiscoverTabs view={view} counts={{ ...tabCounts, hidden: hiddenProfiles.length }} />
        <HiddenProfilesSection
          initialHiddenProfiles={hiddenProfiles}
          unhideProfileAction={unhideProfile}
        />
      </div>
    );
  }

  // Fetch public profiles only. Temple admins never appear in discover results.
  let potentialMatches = await prisma.user.findMany({
    where: {
      id: { notIn: [currentUser.id, ...blockedUserIds, ...hiddenProfileIds] },
      gender: { not: currentUser.gender },
      role: { not: USER_ROLES.TEMPLE_ADMIN },
      verificationStatus: VERIFICATION_STATUSES.TEMPLE_VERIFIED,
    },
    select: {
      id: true,
      name: true,
      dob: true,
      city: true,
      location: true,
      temple: true,
      isInitiated: true,
      chantingRounds: true,
      profilePhoto: true,
      lastSeen: true,
      // Used server-side only for partner filters; stripped before reaching the client.
      height: true,
      maritalStatus: true,
      education: true,
      isVegan: true,
      preferences: true,
    },
    take: 100,
  });

  // Filter out existing connections
  const existingConnections = await prisma.connection.findMany({
    where: {
      OR: [
        { senderId: currentUser.id },
        { receiverId: currentUser.id },
      ],
    },
    select: { senderId: true, receiverId: true },
  });

  const connectedIds = new Set();
  existingConnections.forEach((c) => {
    connectedIds.add(c.senderId);
    connectedIds.add(c.receiverId);
  });

  potentialMatches = potentialMatches.filter((m) => !connectedIds.has(m.id));

  // Saved partner filters (Must match / Preferred). Temple admins browse unfiltered.
  const partnerFilters = getPartnerFilters(currentUser.preferences);
  const activeFilterCount = isTempleAdmin ? 0 : countActiveFilters(partnerFilters, currentUser);
  const evaluatePartnerFilters = isTempleAdmin ? null : createPartnerFilterEvaluator(partnerFilters, currentUser);

  const filtered = potentialMatches
    .map((user) => {
      // Strip private fields (full questionnaire, etc.) before anything reaches the client.
      const { height, maritalStatus, education, isVegan, preferences, ...publicFields } = user;
      const filterResult = evaluatePartnerFilters
        ? evaluatePartnerFilters(user)
        : { excluded: false, preferredMet: 0, preferredTotal: 0 };
      const compatibility = calculateCompatibility(currentUser, publicFields);
      return { match: { ...publicFields, compatibility }, filterResult };
    })
    .filter(({ match, filterResult }) => {
      if (filterResult.excluded) return false;

      if (locationSearch) {
        const loc = (match.city || match.location || match.temple || '').toLowerCase();
        if (!loc.includes(locationSearch.toLowerCase())) return false;
      }

      if (initiatedFilter === 'initiated' && !match.isInitiated) return false;
      if (initiatedFilter === 'open' && match.isInitiated) return false;

      if (match.compatibility < minComp) return false;

      return true;
    })
    // More "Preferred" matches first, then by compatibility.
    .sort((a, b) =>
      (b.filterResult.preferredMet - a.filterResult.preferredMet) ||
      (b.match.compatibility - a.match.compatibility)
    );

  const filtersNotice = params.filters === 'saved'
    ? 'Partner preferences saved.'
    : params.filters === 'rate_limited'
      ? 'Too many updates. Please wait a moment.'
      : null;

  return (
    <div>
      <DiscoverHeader />
      {!isTempleAdmin && <DiscoverTabs view={view} counts={tabCounts} />}

      {filtersNotice ? (
        <div role="status" className="mb-4 rounded-2xl border border-[#C9A961]/40 bg-[#FFF7E6] px-4 py-3 text-sm text-[#3E2C22]">
          {filtersNotice}
        </div>
      ) : null}

      {/* Saved partner preferences (Must match / Preferred / No preference) */}
      {!isTempleAdmin ? (
        <details className="sacred-card rounded-2xl mb-4 group" open={params.filters === 'saved' || undefined}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5 sm:p-6 [&::-webkit-details-marker]:hidden">
            <div>
              <div className="font-medium">Partner preferences</div>
              <div className="text-xs text-[#6B5B4F]">
                {activeFilterCount > 0
                  ? `${activeFilterCount} active · age, height, marital status, diet, mother tongue, education, community, gotra`
                  : 'None set · age, height, marital status, diet, mother tongue, education, community, gotra'}
              </div>
            </div>
            <span className="text-sm text-[#9B2335] whitespace-nowrap">
              <span className="group-open:hidden">Edit ▾</span>
              <span className="hidden group-open:inline">Close ▴</span>
            </span>
          </summary>
          <form action={savePartnerFilters} className="px-5 pb-5 sm:px-6 sm:pb-6">
            <input type="hidden" name="return_location" value={locationSearch} />
            <input type="hidden" name="return_initiated" value={initiatedFilter} />
            <input type="hidden" name="return_minComp" value={minComp ? String(minComp) : ''} />
            <PartnerFilterFields
              filters={partnerFilters}
              viewerHasGotra={Boolean(getFilterableAttributes(currentUser).gotra)}
            />
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="submit" className="sacred-button sacred-button-primary px-6 py-2 rounded-full text-sm">
                Save &amp; apply
              </button>
              <span className="self-center text-xs text-[#6B5B4F]">Also updates Partner Preferences in My Profile.</span>
            </div>
          </form>
        </details>
      ) : null}

      {/* Quick filters (not saved) */}
      <form method="GET" className="sacred-card p-5 sm:p-6 rounded-2xl mb-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="text-sm text-[#6B5B4F] block mb-1">Location / Temple</label>
          <input type="text" name="location" defaultValue={locationSearch} placeholder="Vrindavan, Mumbai..." className="sacred-input w-full rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm text-[#6B5B4F] block mb-1">Initiation Status</label>
          <select name="initiated" defaultValue={initiatedFilter} className="sacred-input w-full rounded-xl px-3 py-2 text-sm">
            <option value="all">All</option>
            <option value="initiated">Only Initiated</option>
            <option value="open">Open to Non-Initiated</option>
          </select>
        </div>
        <div>
          <label className="text-sm text-[#6B5B4F] block mb-1">Min Compatibility %</label>
          <input type="number" name="minComp" defaultValue={minComp || 0} min="0" max="100" className="sacred-input w-full rounded-xl px-3 py-2 text-sm" />
        </div>

        <div className="sm:col-span-3 flex gap-3">
          <button type="submit" data-testid="apply-filters" className="sacred-button sacred-button-primary px-6 py-2 rounded-full text-sm">
            Apply Filters
          </button>
          <Link href="/dashboard/discover" className="px-6 py-2 text-sm border border-[#E8DFD0] rounded-full hover:bg-[#FDF8F0]">
            Clear
          </Link>
        </div>
      </form>

      <div className="mb-4 text-sm text-[#6B5B4F]">
        Showing {filtered.length} spiritually compatible devotees
      </div>

      {filtered.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-6">
          {filtered.map(({ match, filterResult }) => (
            <MatchCard
              key={match.id}
              match={match}
              currentUser={currentUser}
              expressInterestAction={expressInterest}
              isSaved={savedProfileIds.has(match.id)}
              saveProfileAction={saveProfile}
              unsaveProfileAction={unsaveProfile}
              isSuggested={suggestedProfileIds.has(match.id)}
              hideProfileAction={hideProfile}
              unhideProfileAction={unhideProfile}
              preferenceMatch={filterResult.preferredTotal > 0 ? filterResult : null}
            />
          ))}
        </div>
      ) : (
        <div className="sacred-card p-8 rounded-2xl text-center">
          <p className="text-[#6B5B4F]">No matches found with current filters. Try switching some partner preferences from &ldquo;Must match&rdquo; to &ldquo;Preferred&rdquo;, or broadening the quick filters.</p>
        </div>
      )}
    </div>
  );
}

function DiscoverHeader() {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
      <h1 className="text-3xl font-semibold tracking-tight">Discover Matches</h1>
      <Link href="/dashboard" className="text-sm text-[#9B2335] hover:underline">← Back to Overview</Link>
    </div>
  );
}

function DiscoverTabs({ view, counts }) {
  const tabClass = (active) =>
    `px-4 py-2 rounded-full text-sm border ${
      active
        ? 'border-[#9B2335] bg-[#FFF0F1] text-[#9B2335] font-medium'
        : 'border-[#E8DFD0] text-[#6B5B4F] hover:bg-[#FDF8F0]'
    }`;

  return (
    <div className="flex flex-wrap gap-2 mb-6" role="tablist">
      <Link href="/dashboard/discover" role="tab" aria-selected={view === 'matches'} className={tabClass(view === 'matches')}>
        Matches
      </Link>
      <Link href="/dashboard/discover?view=saved" role="tab" aria-selected={view === 'saved'} className={tabClass(view === 'saved')}>
        Saved ({counts.saved})
      </Link>
      <Link href="/dashboard/discover?view=hidden" role="tab" aria-selected={view === 'hidden'} className={tabClass(view === 'hidden')}>
        Not interested ({counts.hidden})
      </Link>
    </div>
  );
}
