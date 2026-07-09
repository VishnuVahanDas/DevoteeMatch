import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { resolveReport } from "@/lib/report-actions";
import { USER_ROLES } from "@/lib/verification";
import ResolveReportForm from "@/components/ResolveReportForm";
import { Flag, ArrowLeft, Clock3, CheckCircle2, XCircle, Eye } from "lucide-react";

export const dynamic = 'force-dynamic';

const REASON_LABELS = {
  FAKE_PROFILE: 'Fake Profile',
  INAPPROPRIATE_CONTENT: 'Inappropriate Content',
  HARASSMENT: 'Harassment',
  SPAM: 'Spam',
  OTHER: 'Other',
};

const STATUS_META = {
  PENDING: { label: 'Pending Review', icon: Clock3, className: 'bg-[#FDF1D6] text-[#9B5B17]' },
  REVIEWED: { label: 'Reviewed', icon: Eye, className: 'bg-[#EEF6FF] text-[#2C5AA0]' },
  ACTION_TAKEN: { label: 'Action Taken', icon: CheckCircle2, className: 'bg-emerald-50 text-emerald-900 border border-emerald-200' },
  DISMISSED: { label: 'Dismissed', icon: XCircle, className: 'bg-[#F3F0EA] text-[#6B5B4F]' },
};

function getResolveErrorMessage(code) {
  const messages = {
    resolve_failed: 'Could not update this report right now. Please try again.',
    invalid_report: 'This report is no longer available. Refresh the queue and try again.',
    not_authorized: 'You do not have permission to resolve reports.',
    already_resolved: 'This report has already been reviewed.',
    rate_limited: 'Too many attempts. Please wait a moment and try again.',
  };
  return messages[code] || '';
}

export default async function AdminReportsPage({ searchParams }) {
  const params = await searchParams;
  const resolved = params?.resolved === '1';
  const resolveError = getResolveErrorMessage(params?.resolveError);

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true },
  });

  if (!currentUser || currentUser.role !== USER_ROLES.TEMPLE_ADMIN) {
    redirect('/dashboard');
  }

  const allReports = await prisma.report.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      reporter: { select: { id: true, name: true, email: true } },
      reportedUser: { select: { id: true, name: true, email: true, verificationStatus: true } },
      reviewedBy: { select: { id: true, name: true } },
    },
  });

  const pendingReports = allReports.filter((r) => r.status === 'PENDING');
  const resolvedReports = allReports.filter((r) => r.status !== 'PENDING');

  return (
    <div>
      {resolveError ? (
        <div className="mb-6 rounded-2xl border border-[#E7C8C4] bg-[#FFF7F5] px-4 py-3 text-sm text-[#8D1E31]" role="alert">
          {resolveError}
        </div>
      ) : null}

      {resolved ? (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
          Report updated successfully.
        </div>
      ) : null}

      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <Flag size={24} className="text-[#9B2335]" />
          <span className="uppercase tracking-[2px] text-sm text-[#9B2335]">Temple Administration</span>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight">User Reports</h1>
        <p className="mt-3 max-w-3xl text-[#6B5B4F] leading-relaxed">
          Review reports filed by devotees against other profiles. Mark a report as action taken once you have
          intervened (for example, unverifying or removing the reported profile), or dismiss it if no action is needed.
        </p>
      </div>

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-semibold tracking-tight">Pending ({pendingReports.length})</h2>
        <Link href="/dashboard/admin" className="text-sm text-[#9B2335] hover:underline inline-flex items-center gap-1">
          <ArrowLeft size={14} /> Back to Temple Review
        </Link>
      </div>

      {pendingReports.length > 0 ? (
        <div className="space-y-6 mb-12">
          {pendingReports.map((report) => (
            <ReportCard key={report.id} report={report} resolveReportAction={resolveReport} />
          ))}
        </div>
      ) : (
        <div className="sacred-card p-8 rounded-2xl text-center mb-12">
          <p className="text-[#6B5B4F]">No pending reports right now.</p>
        </div>
      )}

      <h2 className="text-2xl font-semibold tracking-tight mb-4">Resolved ({resolvedReports.length})</h2>

      {resolvedReports.length > 0 ? (
        <div className="space-y-6">
          {resolvedReports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>
      ) : (
        <div className="sacred-card p-8 rounded-2xl text-center">
          <p className="text-[#6B5B4F]">No resolved reports yet.</p>
        </div>
      )}
    </div>
  );
}

function ReportCard({ report, resolveReportAction }) {
  const statusMeta = STATUS_META[report.status] || STATUS_META.PENDING;
  const StatusIcon = statusMeta.icon;

  return (
    <div className="sacred-card p-6 rounded-2xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[1.8px] ${statusMeta.className}`}>
              <StatusIcon size={13} /> {statusMeta.label}
            </span>
            <span className="inline-flex items-center rounded-full border border-[#E8DFD0] bg-[#FFF9F2] px-3 py-1 text-xs font-medium text-[#6B5B4F]">
              {REASON_LABELS[report.reason] || report.reason}
            </span>
          </div>

          <h3 className="text-lg font-semibold tracking-tight">
            Reported: {report.reportedUser?.name || 'Deleted user'}
          </h3>
          <p className="text-sm text-[#6B5B4F] mt-1">
            Filed by {report.reporter?.name || 'Deleted user'} ({report.reporter?.email || 'unknown'}) on{' '}
            {report.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </p>

          {report.description ? (
            <div className="mt-4 rounded-2xl border border-[#E8DFD0] bg-[#FFFDF8] p-4">
              <div className="text-xs uppercase tracking-[2px] text-[#9B2335] mb-1">Details</div>
              <p className="text-sm leading-relaxed text-[#3F2A1E] whitespace-pre-line">{report.description}</p>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-3">
            {report.reportedUser ? (
              <Link
                href={`/dashboard/discover/${report.reportedUser.id}`}
                className="inline-flex items-center gap-1.5 text-sm text-[#9B2335] hover:underline"
              >
                <Eye size={14} /> View Reported Profile
              </Link>
            ) : null}
            {report.reporter ? (
              <Link
                href={`/dashboard/discover/${report.reporter.id}`}
                className="inline-flex items-center gap-1.5 text-sm text-[#9B2335] hover:underline"
              >
                <Eye size={14} /> View Reporter Profile
              </Link>
            ) : null}
          </div>

          {report.status !== 'PENDING' ? (
            <p className="mt-4 text-xs text-[#6B5B4F]">
              Reviewed by {report.reviewedBy?.name || 'an admin'} on{' '}
              {report.reviewedAt ? report.reviewedAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'an earlier date'}
            </p>
          ) : null}
        </div>

        {report.status === 'PENDING' && resolveReportAction ? (
          <div className="shrink-0 flex flex-col items-stretch gap-2 w-full sm:w-56">
            <ResolveReportForm
              reportId={report.id}
              reportedName={report.reportedUser?.name}
              decision="ACTION_TAKEN"
              resolveReportAction={resolveReportAction}
            />
            <ResolveReportForm
              reportId={report.id}
              reportedName={report.reportedUser?.name}
              decision="DISMISSED"
              resolveReportAction={resolveReportAction}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
