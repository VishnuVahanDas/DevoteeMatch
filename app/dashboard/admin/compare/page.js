import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { compareProfiles } from "@/lib/actions";
import { USER_ROLES } from "@/lib/verification";
import { ArrowLeft, Columns3, X } from "lucide-react";

export const dynamic = 'force-dynamic';

const MAX_COMPARE_PROFILES = 4;

function parseIds(raw) {
  if (typeof raw !== 'string') return [];
  return [...new Set(raw.split(',').map((id) => id.trim()).filter(Boolean))].slice(0, MAX_COMPARE_PROFILES);
}

function formatYesNo(value) {
  return value ? 'Yes' : 'No';
}

function formatStatus(status) {
  if (!status) return 'Not provided';
  return status
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function formatSiblings(family) {
  const parts = [];
  if (family.brothers !== null) parts.push(`${family.brothers} brother${family.brothers === 1 ? '' : 's'}`);
  if (family.sisters !== null) parts.push(`${family.sisters} sister${family.sisters === 1 ? '' : 's'}`);
  return parts.length > 0 ? parts.join(', ') : null;
}

function PageHeader() {
  return (
    <div className="mb-8">
      <div className="flex items-center gap-3 mb-2">
        <Columns3 size={24} className="text-[#9B2335]" />
        <span className="uppercase tracking-[2px] text-sm text-[#9B2335]">Temple Administration</span>
      </div>
      <h1 className="text-4xl font-semibold tracking-tight">Compare Profiles</h1>
      <p className="mt-3 max-w-3xl text-[#6B5B4F] leading-relaxed">
        A side-by-side view of selected profiles to help you decide which devotees to recommend to each other.
        This is a read-only tool &mdash; nothing here modifies a profile or sends an interest.
      </p>
    </div>
  );
}

function EmptyState({ message }) {
  return (
    <div>
      <PageHeader />
      <div className="sacred-card p-8 rounded-2xl text-center">
        <p className="text-[#6B5B4F]">{message}</p>
        <Link href="/dashboard/admin" className="mt-4 inline-flex items-center gap-2 text-sm text-[#9B2335] hover:underline">
          <ArrowLeft size={14} /> Back to Temple Review
        </Link>
      </div>
    </div>
  );
}

export default async function ComparePage({ searchParams }) {
  const params = await searchParams;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });

  if (!currentUser || currentUser.role !== USER_ROLES.TEMPLE_ADMIN) {
    redirect('/dashboard');
  }

  const ids = parseIds(params?.ids);

  if (ids.length < 2) {
    return <EmptyState message="Select 2 to 4 profiles from the review queue to compare them side by side." />;
  }

  const result = await compareProfiles(ids);

  if (!result.success) {
    return <EmptyState message={result.error} />;
  }

  const { profiles, matchScores } = result.data;

  return (
    <div>
      <PageHeader />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {profiles.map((profile) => {
          const remaining = ids.filter((id) => id !== profile.id);
          const removeHref = remaining.length >= 2
            ? `/dashboard/admin/compare?ids=${remaining.map(encodeURIComponent).join(',')}`
            : '/dashboard/admin';

          return (
            <span key={profile.id} className="inline-flex items-center gap-2 rounded-full border border-[#E8DFD0] bg-white px-4 py-2 text-sm">
              {profile.name}
              <Link
                href={removeHref}
                className="text-[#8D1E31] hover:opacity-70"
                aria-label={`Remove ${profile.name} from comparison`}
              >
                <X size={14} />
              </Link>
            </span>
          );
        })}
        {profiles.length < MAX_COMPARE_PROFILES ? (
          <Link
            href="/dashboard/admin"
            className="inline-flex items-center gap-2 rounded-full border border-dashed border-[#E8DFD0] px-4 py-2 text-sm text-[#6B5B4F] hover:bg-[#FDF8F0]"
          >
            + Add another profile
          </Link>
        ) : null}
      </div>

      {matchScores.length > 0 ? (
        <div className="sacred-card p-5 rounded-2xl mb-8">
          <div className="text-xs uppercase tracking-[1.8px] text-[#9B2335] mb-3">Pairwise Match Scores</div>
          <div className="flex flex-wrap gap-4">
            {matchScores.map((match) => {
              const a = profiles.find((p) => p.id === match.userIds[0]);
              const b = profiles.find((p) => p.id === match.userIds[1]);
              return (
                <div key={`${match.userIds[0]}-${match.userIds[1]}`} className="rounded-xl border border-[#E8DFD0] px-4 py-3 text-sm min-w-[180px]">
                  <div className="font-medium truncate">{a?.name} &harr; {b?.name}</div>
                  <div className="text-2xl font-semibold tabular-nums mt-1">
                    {match.score}<span className="text-sm text-[#6B5B4F] font-normal">/100</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="sacred-card rounded-2xl overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#E8DFD0]">
              <th className="text-left p-4 text-xs uppercase tracking-[1.2px] text-[#6B5B4F] w-44 align-bottom">Field</th>
              {profiles.map((profile) => (
                <th key={profile.id} className="text-left p-4 min-w-[220px] align-bottom">
                  <div className="flex items-center gap-3">
                    {profile.profilePhoto ? (
                      <img src={profile.profilePhoto} alt={profile.name} className="w-12 h-12 rounded-xl object-cover border border-[#E8DFD0]" />
                    ) : (
                      <div className="w-12 h-12 rounded-xl border border-dashed border-[#E8DFD0] bg-[#FBF4E8] flex items-center justify-center text-xl shrink-0">
                        🙏
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{profile.name}</div>
                      <Link href={`/dashboard/discover/${profile.id}`} className="text-xs text-[#9B2335] hover:underline">
                        View full profile
                      </Link>
                    </div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <CategoryRow label="Personal" span={profiles.length + 1} />
            <FieldRow label="Age" profiles={profiles} render={(p) => p.personal.age} />
            <FieldRow label="Height" profiles={profiles} render={(p) => p.personal.height} />
            <FieldRow label="Marital Status" profiles={profiles} render={(p) => p.personal.maritalStatus} />
            <FieldRow label="Location" profiles={profiles} render={(p) => [p.personal.city, p.personal.country].filter(Boolean).join(', ') || null} />
            <FieldRow label="Education" profiles={profiles} render={(p) => p.personal.education} />
            <FieldRow label="Profession" profiles={profiles} render={(p) => p.personal.profession} />

            <CategoryRow label="Spiritual" span={profiles.length + 1} />
            <FieldRow label="ISKCON Affiliation" profiles={profiles} render={(p) => p.spiritual.iskconAffiliation} />
            <FieldRow label="Temple" profiles={profiles} render={(p) => p.spiritual.temple} />
            <FieldRow label="Initiated" profiles={profiles} render={(p) => formatYesNo(p.spiritual.isInitiated)} />
            <FieldRow label="Spiritual Name" profiles={profiles} render={(p) => p.spiritual.spiritualName} />
            <FieldRow label="Initiating Guru" profiles={profiles} render={(p) => p.spiritual.initiatingGuru} />
            <FieldRow label="Years of Practice" profiles={profiles} render={(p) => p.spiritual.yearsPractice} />
            <FieldRow label="Chanting Rounds" profiles={profiles} render={(p) => p.spiritual.chantingRounds} />
            <FieldRow label="Service Engagement" profiles={profiles} render={(p) => (p.spiritual.serviceEngagement ? formatStatus(p.spiritual.serviceEngagement) : null)} />

            <CategoryRow label="Lifestyle" span={profiles.length + 1} />
            <FieldRow label="Vegetarian" profiles={profiles} render={(p) => formatYesNo(p.lifestyle.isVegetarian)} />
            <FieldRow label="Vegan" profiles={profiles} render={(p) => formatYesNo(p.lifestyle.isVegan)} />

            <CategoryRow label="Family Background" span={profiles.length + 1} />
            <FieldRow label="Father" profiles={profiles} render={(p) => [p.family.fatherName, p.family.fatherOccupation].filter(Boolean).join(' • ') || null} />
            <FieldRow label="Mother" profiles={profiles} render={(p) => [p.family.motherName, p.family.motherOccupation].filter(Boolean).join(' • ') || null} />
            <FieldRow label="Siblings" profiles={profiles} render={(p) => formatSiblings(p.family)} />

            <CategoryRow label="Verification" span={profiles.length + 1} />
            <FieldRow label="Status" profiles={profiles} render={(p) => formatStatus(p.verification.status)} />
            <FieldRow label="Email Verified" profiles={profiles} render={(p) => formatYesNo(p.verification.emailVerified)} />
          </tbody>
        </table>
      </div>

      <div className="mt-6">
        <Link href="/dashboard/admin" className="inline-flex items-center gap-2 text-sm text-[#9B2335] hover:underline">
          <ArrowLeft size={14} /> Back to Temple Review
        </Link>
      </div>
    </div>
  );
}

function CategoryRow({ label, span }) {
  return (
    <tr className="bg-[#FCF8F0]">
      <td colSpan={span} className="px-4 py-2 text-xs uppercase tracking-[1.8px] text-[#9B2335] font-semibold">
        {label}
      </td>
    </tr>
  );
}

function FieldRow({ label, profiles, render }) {
  return (
    <tr className="border-b border-[#F3ECE0]">
      <td className="p-4 text-[#6B5B4F] align-top">{label}</td>
      {profiles.map((profile) => {
        const value = render(profile);
        return (
          <td key={profile.id} className="p-4 align-top">
            {value === null || value === undefined || value === '' ? (
              <span className="text-[#6B5B4F]/50">Not provided</span>
            ) : (
              value
            )}
          </td>
        );
      })}
    </tr>
  );
}
