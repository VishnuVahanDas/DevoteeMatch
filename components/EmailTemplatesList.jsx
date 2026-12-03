"use client";

import { useCallback, useState } from "react";
import { Mail } from "lucide-react";
import EmailPreviewDialog from "@/components/EmailPreviewDialog";

export default function EmailTemplatesList({ emails }) {
  const [preview, setPreview] = useState(null);
  const closePreview = useCallback(() => setPreview(null), []);

  return (
    <>
      <ul className="space-y-3">
        {emails.map((email) => (
          <li
            key={email.key}
            className="flex flex-col gap-3 rounded-2xl border border-[#E8DFD0] bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-3">
              <Mail size={18} className="mt-0.5 shrink-0 text-[#9B2335]" />
              <div className="min-w-0">
                <div className="font-medium">{email.label}</div>
                <div className="text-sm text-[#6B5B4F]">Subject: {email.subject}</div>
                <div className="mt-1 text-xs text-[#6B5B4F]">Sent: {email.sentWhen}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setPreview({
                  subject: email.subject,
                  html: email.html,
                  recipientName: "Madhava Das",
                  recipientEmail: "devotee@example.com",
                  caption: "Sample details. Real emails use the devotee's own name and details.",
                })
              }
              className="shrink-0 rounded-full border border-[#E8DFD0] px-5 py-2.5 text-sm font-medium hover:bg-[#FDF8F0]"
            >
              Preview email
            </button>
          </li>
        ))}
      </ul>
      <EmailPreviewDialog preview={preview} onClose={closePreview} />
    </>
  );
}
