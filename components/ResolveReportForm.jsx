'use client';

import { CheckCircle2, XCircle } from 'lucide-react';

const DECISION_META = {
  ACTION_TAKEN: {
    label: 'Mark Action Taken',
    icon: CheckCircle2,
    className: 'border-[#9B2335] text-[#9B2335] hover:bg-[#FFF1F0]',
    confirmText: (reportedName) =>
      `Mark this report against ${reportedName || 'this profile'} as action taken?\n\nThis records that the temple administration reviewed the report and took action.`,
  },
  DISMISSED: {
    label: 'Dismiss',
    icon: XCircle,
    className: 'border-[#E8DFD0] text-[#6B5B4F] hover:bg-[#FDF8F0]',
    confirmText: (reportedName) =>
      `Dismiss this report against ${reportedName || 'this profile'}?\n\nThis records that the temple administration reviewed the report and found no action necessary.`,
  },
};

export default function ResolveReportForm({ reportId, reportedName, decision, resolveReportAction }) {
  const meta = DECISION_META[decision];
  if (!meta) return null;
  const Icon = meta.icon;

  const handleSubmit = (event) => {
    const confirmed = window.confirm(meta.confirmText(reportedName));
    if (!confirmed) {
      event.preventDefault();
    }
  };

  return (
    <form action={resolveReportAction} onSubmit={handleSubmit}>
      <input type="hidden" name="reportId" value={reportId} />
      <input type="hidden" name="decision" value={decision} />
      <button
        type="submit"
        className={`w-full inline-flex items-center justify-center gap-2 rounded-full border px-5 py-3 text-sm font-medium transition-colors ${meta.className}`}
      >
        <Icon size={16} /> {meta.label}
      </button>
    </form>
  );
}
