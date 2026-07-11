import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getInteractionOverview, getMatchedProfiles, getInteractionStats } from "@/lib/actions";
import { USER_ROLES, VERIFICATION_STATUSES } from "@/lib/verification";
import ViewProfileLink from "@/components/ViewProfileLink";
import {
  ArrowLeft,
  ArrowRight,
  Heart,
  Clock3,
  XCircle,
  Users,
  TrendingUp,
  BadgeCheck,
  Sparkles,
} from "lucide-react";

export const dynamic = 'force-dynamic';

const STATUS_META = {
  PENDING: { label: 'Pending', icon: Clock3, className: 'bg-[#FDF1D6] text-[#9B5B17]' },
  ACCEPTED: { label: 'Matched', icon: Heart, className: 'bg-emerald-50 text-emerald-900 border border-emerald-200' },
  DECLINED: { label: 'Declined', icon: XCircle, className: 'bg-[#F3F0EA] text-[#6B5B4F]' },
};

const VERIFICATION_META = {
  [VERIFICATION_STATUSES.PENDING]: { label: 'Email Pending', className: 'bg-[#FDF1D6] text-[#9B5B17]' },
  [VERIFICATION_STATUSES.VERIFIED]: { label: 'Ready to Review', className: 'bg-[#EEF6FF] text-[#2C5AA0]' },
  [VERIFICATION_STATUSES.TRUSTED]: { label: 'Trusted Devotee', className: 'bg-[#EEF6FF] text-[#2C5AA0]' },
  [VERIFICATION_STATUSES.TEMPLE_VERIFIED]: { label: 'Temple Verified', className: 'bg-emerald-50 text-emerald-900 border border-emerald-200' },
};

function formatDate(date) {
  return date ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Unknown date';
}

function buildQueryString(params, overrides) {
  const merged = { ...params, ...overrides };
  const search = new URLSearchParams();
  Object.entries(merged).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export default async function AdminInteractionsPage({ searchParams }) {
  const params = await searchParams;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true },
  });

  if (!currentUser || currentUser.role !== USER_ROLES.TEMPLE_ADMIN) {
    redirect('/dashboard');
  }

  const view = params?.view === 'matched' ? 'matched' : 'all';
  const status = typeof params?.status === 'string' ? params.status : '';
  const dateFrom = typeof params?.dateFrom === 'string' ? params.dateFrom : '';
  const dateTo = typeof params?.dateTo === 'string' ? params.dateTo : '';
  const search = typeof params?.search === 'string' ? params.search : '';
  const page = parseInt(params?.page, 10) || 1;

  const filters = { status, dateFrom, dateTo, search, page };

  const [statsResult, listResult] = await Promise.all([
    getInteractionStats(),
    view === 'matched' ? getMatchedProfiles(filters) : getInteractionOverview(filters),
  ]);

  const stats = statsResult?.success ? statsResult.data : null;
  const statsError = statsResult && !statsResult.success ? statsResult.error : '';
  const connections = listResult?.success ? listResult.data : [];
  const listError = listResult && !listResult.success ? listResult.error : '';
  const pagination = listResult?.success ? listResult.pagination : null;

  const persistentParams = { view, status, dateFrom, dateTo, search };

  return (
    <div>
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <Users size={24} className="text-[#9B2335]" />
          <span className="uppercase tracking-[2px] text-sm text-[#9B2335]">Temple Administration</span>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight">Interaction Activity</h1>
        <p className="mt-3 max-w-3xl text-[#6B5B4F] leading-relaxed">
          A read-only view of interest expressed between devotees across the platform &mdash; who reached out to whom,
          which connections became mutual matches, and how activity is trending.
        </p>
      </div>

      <div className="flex items-center justify-between mb-4">
        <span />
        <Link href="/dashboard/admin" className="text-sm text-[#9B2335] hover:underline inline-flex items-center gap-1">
          <ArrowLeft size={14} /> Back to Temple Review
        </Link>
      </div>

      {statsError ? (
        <div className="mb-6 rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] px-4 py-3 text-sm text-[#8D1E31]" role="alert">
          {statsError}
        </div>
      ) : null}

      {stats ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-10">
          <StatCard icon={Sparkles} label="Total Interests" value={stats.total} />
          <StatCard icon={Clock3} label="Pending" value={stats.pending} />
          <StatCard icon={Heart} label="Matched" value={stats.accepted} />
          <StatCard icon={XCircle} label="Declined" value={stats.declined} />
          <StatCard icon={TrendingUp} label="Last 7 Days" value={stats.last7Days} />
          <StatCard icon={TrendingUp} label="Last 30 Days" value={stats.last30Days} />
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2 mb-6">
        <Link
          href={buildQueryString(persistentParams, { view: 'all', page: undefined })}
          className={`px-5 py-2 rounded-full text-sm font-medium border ${view === 'all' ? 'sacred-button sacred-button-primary border-transparent' : 'border-[#E8DFD0] hover:bg-[#FDF8F0]'}`}
        >
          All Interactions
        </Link>
        <Link
          href={buildQueryString(persistentParams, { view: 'matched', status: undefined, page: undefined })}
          className={`px-5 py-2 rounded-full text-sm font-medium border ${view === 'matched' ? 'sacred-button sacred-button-primary border-transparent' : 'border-[#E8DFD0] hover:bg-[#FDF8F0]'}`}
        >
          <span className="inline-flex items-center gap-1.5"><BadgeCheck size={14} /> Matched Profiles</span>
        </Link>
      </div>

      <form method="GET" className="sacred-card p-6 rounded-2xl mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5 items-end">
        <input type="hidden" name="view" value={view} />

        <div className="lg:col-span-2">
          <label className="text-sm text-[#6B5B4F] block mb-1">Search by name, email, or mobile</label>
          <input
            type="text"
            name="search"
            defaultValue={search}
            placeholder="Devotee name, email, or mobile"
            className="sacred-input w-full rounded-xl px-3 py-2 text-sm"
          />
        </div>

        {view === 'all' ? (
          <div>
            <label className="text-sm text-[#6B5B4F] block mb-1">Status</label>
            <select name="status" defaultValue={status} className="sacred-input w-full rounded-xl px-3 py-2 text-sm">
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="ACCEPTED">Matched</option>
              <option value="DECLINED">Declined</option>
            </select>
          </div>
        ) : null}

        <div>
          <label className="text-sm text-[#6B5B4F] block mb-1">From date</label>
          <input type="date" name="dateFrom" defaultValue={dateFrom} className="sacred-input w-full rounded-xl px-3 py-2 text-sm" />
        </div>

        <div>
          <label className="text-sm text-[#6B5B4F] block mb-1">To date</label>
          <input type="date" name="dateTo" defaultValue={dateTo} className="sacred-input w-full rounded-xl px-3 py-2 text-sm" />
        </div>

        <div className="flex gap-3">
          <button type="submit" className="sacred-button sacred-button-primary px-6 py-2 rounded-full text-sm">
            Filter
          </button>
          {(status || dateFrom || dateTo || search) ? (
            <Link
              href={buildQueryString({}, { view, status: undefined, dateFrom: undefined, dateTo: undefined, search: undefined, page: undefined })}
              className="px-6 py-2 text-sm border border-[#E8DFD0] rounded-full hover:bg-[#FDF8F0] inline-flex items-center justify-center"
            >
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      {listError ? (
        <div className="sacred-card p-8 rounded-2xl text-center mb-10">
          <p className="text-[#8D1E31]">{listError}</p>
        </div>
      ) : connections.length > 0 ? (
        <div className="space-y-4 mb-8">
          {connections.map((connection) => (
            <InteractionCard key={connection.id} connection={connection} />
          ))}
        </div>
      ) : (
        <div className="sacred-card p-8 rounded-2xl text-center mb-8">
          <p className="text-[#6B5B4F]">
            {view === 'matched' ? 'No matched profiles yet.' : 'No interactions found for these filters.'}
          </p>
        </div>
      )}

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#6B5B4F]">
            Page {pagination.page} of {pagination.totalPages} &middot; {pagination.totalCount} total
          </span>
          <div className="flex gap-2">
            {pagination.page > 1 ? (
              <Link
                href={buildQueryString(persistentParams, { page: pagination.page - 1 })}
                className="inline-flex items-center gap-1 px-4 py-2 text-sm border border-[#E8DFD0] rounded-full hover:bg-[#FDF8F0]"
              >
                <ArrowLeft size={14} /> Previous
              </Link>
            ) : null}
            {pagination.page < pagination.totalPages ? (
              <Link
                href={buildQueryString(persistentParams, { page: pagination.page + 1 })}
                className="inline-flex items-center gap-1 px-4 py-2 text-sm border border-[#E8DFD0] rounded-full hover:bg-[#FDF8F0]"
              >
                Next <ArrowRight size={14} />
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ParticipantSummary({ profile, roleLabel }) {
  const verificationMeta = VERIFICATION_META[profile?.verificationStatus] || VERIFICATION_META[VERIFICATION_STATUSES.PENDING];

  return (
    <div className="flex items-center gap-3 min-w-0">
      {profile?.profilePhoto ? (
        <img src={profile.profilePhoto} alt={profile.name} className="w-12 h-12 rounded-xl object-cover border border-[#E8DFD0] shrink-0" />
      ) : (
        <div className="w-12 h-12 rounded-xl border border-dashed border-[#E8DFD0] bg-[#FBF4E8] flex items-center justify-center text-xl shrink-0">
          🙏
        </div>
      )}
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-[1.2px] text-[#6B5B4F]/70">{roleLabel}</div>
        <div className="font-medium truncate">{profile?.name || 'Deleted user'}</div>
        {profile ? (
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[1px] ${verificationMeta.className}`}>
            {verificationMeta.label}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function InteractionCard({ connection }) {
  const statusMeta = STATUS_META[connection.status] || STATUS_META.PENDING;
  const StatusIcon = statusMeta.icon;

  return (
    <div className="sacred-card p-6 rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[1.8px] ${statusMeta.className}`}>
          <StatusIcon size={13} /> {statusMeta.label}
        </span>
        <div className="text-xs text-[#6B5B4F] text-right">
          <div>Expressed {formatDate(connection.createdAt)}</div>
          {connection.status !== 'PENDING' ? <div>Updated {formatDate(connection.updatedAt)}</div> : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr,auto,1fr] items-center">
        <ParticipantSummary profile={connection.sender} roleLabel="Expressed Interest" />
        <ArrowRight size={18} className="text-[#9B2335] hidden sm:block justify-self-center" />
        <ParticipantSummary profile={connection.receiver} roleLabel="Received Interest" />
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        {connection.sender ? <ViewProfileLink userId={connection.sender.id} /> : null}
        {connection.receiver ? <ViewProfileLink userId={connection.receiver.id} /> : null}
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="sacred-card p-4 rounded-2xl">
      <div className="flex items-center gap-2 text-xs text-[#6B5B4F]">
        <Icon size={14} className="text-[#9B2335]" />
        <span>{label}</span>
      </div>
      <div className="text-3xl font-semibold tracking-[-1px] mt-2 tabular-nums">{value}</div>
    </div>
  );
}
