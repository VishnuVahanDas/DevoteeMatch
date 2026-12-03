import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { USER_ROLES, VERIFICATION_STATUSES } from "@/lib/verification";
import { REVIEWED_USER_FIELDS, describeRevisionChanges } from "@/lib/profile-revision";
import { approveProfileChanges, rejectProfileChanges } from "@/lib/profile-revision-actions";
import { FilePenLine, ArrowLeft, Check, X, ImageIcon } from "lucide-react";

export const dynamic = 'force-dynamic';

function getErrorMessage(code) {
  const messages = {
    review_failed: 'Could not complete the review right now. Please try again.',
    invalid_request: 'This change request is no longer available. Refresh and try again.',
    stale: 'The devotee edited their profile again while you were reviewing. Please review the latest version below.',
    not_authorized: 'You do not have permission to review profile changes.',
    rate_limited: 'Too many attempts. Please wait a moment and try again.',
  };
  return messages[code] || '';
}

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  verificationStatus: true,
  profilePhoto: true,
  preferences: true,
  ...Object.fromEntries(REVIEWED_USER_FIELDS.map((field) => [field, true])),
};

function formatDateTime(date) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export default async function AdminProfileChangesPage({ searchParams }) {
  const params = await searchParams;
  const approved = params?.approved === '1';
  const rejected = params?.rejected === '1';
  const errorMessage = getErrorMessage(params?.error);

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });
  if (!currentUser || currentUser.role !== USER_ROLES.TEMPLE_ADMIN) {
    redirect('/dashboard');
  }

  const [pendingRevisions, pendingPhotos] = await Promise.all([
    prisma.profileRevision.findMany({
      where: { status: 'PENDING' },
      orderBy: { updatedAt: 'asc' },
      select: { id: true, userId: true, changes: true, updatedAt: true },
    }),
    prisma.profilePhoto.findMany({
      where: { approved: false },
      orderBy: [{ userId: 'asc' }, { order: 'asc' }],
      select: { id: true, userId: true, url: true, createdAt: true },
    }),
  ]);

  const userIds = [...new Set([...pendingRevisions.map((r) => r.userId), ...pendingPhotos.map((p) => p.userId)])];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: USER_SELECT })
    : [];
  const usersById = new Map(users.map((u) => [u.id, u]));

  const items = userIds
    .map((userId) => {
      const user = usersById.get(userId);
      if (!user || user.role === USER_ROLES.TEMPLE_ADMIN) return null;
      const revision = pendingRevisions.find((r) => r.userId === userId) || null;
      const photos = pendingPhotos.filter((p) => p.userId === userId);
      const changeRows = revision ? describeRevisionChanges(user, revision.changes) : [];
      const submittedAt = [revision?.updatedAt, ...photos.map((p) => p.createdAt)]
        .filter(Boolean)
        .reduce((latest, d) => (d > latest ? d : latest), new Date(0));
      return { user, revision, photos, changeRows, submittedAt };
    })
    .filter(Boolean)
    .sort((a, b) => a.submittedAt - b.submittedAt);

  return (
    <div>
      {errorMessage ? (
        <div className="mb-6 rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] px-4 py-3 text-sm text-[#8D1E31]" role="alert">
          {errorMessage}
        </div>
      ) : null}

      {approved ? (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
          Changes approved. They are now visible on the devotee&apos;s public profile.
        </div>
      ) : null}

      {rejected ? (
        <div className="mb-6 rounded-2xl border border-[#C9A961]/40 bg-[#FFF7E6] px-4 py-3 text-sm text-[#9B5B17]" role="status">
          Changes rejected. The devotee&apos;s previously approved profile stays as it was, and they have been notified.
        </div>
      ) : null}

      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <FilePenLine size={24} className="text-[#9B2335]" />
          <span className="uppercase tracking-[2px] text-sm text-[#9B2335]">Temple Administration</span>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight">Profile Changes</h1>
        <p className="mt-3 max-w-3xl text-[#6B5B4F] leading-relaxed">
          When a temple-verified devotee edits their profile or adds photos, the changes wait here. Other devotees keep seeing
          the approved version until you approve. Rejecting keeps the approved profile and discards the changes.
        </p>
      </div>

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-semibold tracking-tight">Awaiting review ({items.length})</h2>
        <Link href="/dashboard/admin" className="text-sm text-[#9B2335] hover:underline inline-flex items-center gap-1">
          <ArrowLeft size={14} /> Back to Temple Review
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="sacred-card p-8 rounded-2xl text-center">
          <p className="text-[#6B5B4F]">No profile changes are waiting for review.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {items.map((item) => (
            <ChangeCard key={item.user.id} {...item} />
          ))}
        </div>
      )}
    </div>
  );
}

function ReviewHiddenInputs({ user, revision, photos }) {
  return (
    <>
      <input type="hidden" name="userId" value={user.id} />
      {revision ? (
        <>
          <input type="hidden" name="revisionId" value={revision.id} />
          <input type="hidden" name="revisionVersion" value={revision.updatedAt.toISOString()} />
        </>
      ) : null}
      {photos.map((photo) => (
        <input key={photo.id} type="hidden" name="photoId" value={photo.id} />
      ))}
    </>
  );
}

function ChangeCard({ user, revision, photos, changeRows, submittedAt }) {
  const isPublic = user.verificationStatus === VERIFICATION_STATUSES.TEMPLE_VERIFIED;

  return (
    <div className="sacred-card rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-5">
        <div className="flex items-center gap-4 min-w-0">
          {user.profilePhoto ? (
            <img src={user.profilePhoto} alt={user.name} className="w-14 h-14 rounded-xl object-cover border border-[#E8DFD0] shrink-0" />
          ) : (
            <div className="w-14 h-14 rounded-xl bg-[#F3EADB] shrink-0" />
          )}
          <div className="min-w-0">
            <h3 className="text-lg font-semibold tracking-tight truncate">{user.name}</h3>
            <p className="text-sm text-[#6B5B4F] truncate">{user.email}</p>
            <p className="text-xs text-[#6B5B4F] mt-1">Submitted {formatDateTime(submittedAt)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isPublic ? (
            <span className="rounded-full bg-[#F3F0EA] px-3 py-1 text-xs text-[#6B5B4F]">Profile not currently public</span>
          ) : null}
          <Link
            href={`/dashboard/discover/${user.id}`}
            className="rounded-full border border-[#E8DFD0] px-3 py-1 text-xs hover:bg-[#FDF8F0]"
          >
            View approved profile
          </Link>
        </div>
      </div>

      {changeRows.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-[#E8DFD0] mb-5">
          <table className="w-full text-sm">
            <thead className="bg-[#FDF8F0] text-left text-xs uppercase tracking-wide text-[#6B5B4F]">
              <tr>
                <th className="px-4 py-2 font-medium">Field</th>
                <th className="px-4 py-2 font-medium">Currently public</th>
                <th className="px-4 py-2 font-medium">Proposed</th>
              </tr>
            </thead>
            <tbody>
              {changeRows.map((row) => (
                <tr key={row.key} className="border-t border-[#E8DFD0] align-top">
                  <td className="px-4 py-2 font-medium whitespace-nowrap">{row.label}</td>
                  <td className="px-4 py-2 text-[#6B5B4F] whitespace-pre-line break-words line-through decoration-[#C9A961]/60">{row.before}</td>
                  <td className="px-4 py-2 whitespace-pre-line break-words bg-[#F4FBF5]">{row.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : revision ? (
        <p className="mb-5 text-sm text-[#6B5B4F]">No visible differences from the approved profile.</p>
      ) : null}

      {photos.length > 0 ? (
        <div className="mb-5">
          <p className="text-sm font-medium mb-2 inline-flex items-center gap-2">
            <ImageIcon size={16} className="text-[#9B2335]" /> New photos ({photos.length})
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {photos.map((photo) => (
              <a key={photo.id} href={photo.url} target="_blank" rel="noreferrer" className="block">
                <img src={photo.url} alt="Pending photo" className="w-full aspect-[3/4] object-cover rounded-xl border border-[#E8DFD0]" />
              </a>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex flex-col md:flex-row gap-3 md:items-start">
        <form action={approveProfileChanges}>
          <ReviewHiddenInputs user={user} revision={revision} photos={photos} />
          <button type="submit" className="sacred-button sacred-button-primary inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-medium">
            <Check size={16} /> Approve all
          </button>
        </form>

        <details className="flex-1">
          <summary className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#9B2335] px-6 py-2.5 text-sm font-medium text-[#9B2335] hover:bg-[#FFF7F5] list-none">
            <X size={16} /> Reject…
          </summary>
          <form action={rejectProfileChanges} className="mt-3 space-y-3">
            <ReviewHiddenInputs user={user} revision={revision} photos={photos} />
            <label className="block text-sm text-[#6B5B4F]" htmlFor={`reason-${user.id}`}>
              Reason (sent to the devotee)
            </label>
            <textarea
              id={`reason-${user.id}`}
              name="reason"
              rows={2}
              maxLength={500}
              placeholder="e.g. Please upload a clear, recent photo of yourself."
              className="sacred-input w-full rounded-xl px-3 py-2 text-sm"
            />
            <button type="submit" className="inline-flex items-center gap-2 rounded-full bg-[#9B2335] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#8A1F2E]">
              Reject changes
            </button>
          </form>
        </details>
      </div>
    </div>
  );
}
