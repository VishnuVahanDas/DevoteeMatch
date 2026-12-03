"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

// Shows a rendered email (HTML string) exactly as the devotee will receive it.
// The iframe is fully sandboxed: no scripts, no navigation, no same-origin
// access, so the preview cannot affect the admin page.
export default function EmailPreviewDialog({ preview, onClose }) {
  useEffect(() => {
    if (!preview) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview, onClose]);

  if (!preview) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Email preview"
      onClick={onClose}
    >
      <div
        className="flex h-full max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E8DFD0] px-5 py-4">
          <div className="min-w-0 text-sm">
            <div className="text-xs uppercase tracking-[2px] text-[#9B2335]">Email preview</div>
            <div className="mt-1 truncate">
              <span className="text-[#6B5B4F]">To: </span>
              {preview.recipientName} &lt;{preview.recipientEmail}&gt;
            </div>
            <div className="truncate">
              <span className="text-[#6B5B4F]">Subject: </span>
              <span className="font-medium">{preview.subject}</span>
            </div>
            {preview.caption ? <div className="mt-1 text-xs text-[#6B5B4F]">{preview.caption}</div> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-full p-2 hover:bg-[#FDF8F0]"
            aria-label="Close preview"
          >
            <X size={18} />
          </button>
        </div>
        <iframe
          title="Email preview"
          srcDoc={preview.html}
          sandbox=""
          className="w-full flex-1 bg-[#FDF8F0]"
        />
        <div className="border-t border-[#E8DFD0] px-5 py-3 text-xs text-[#6B5B4F]">
          Nothing has been sent. Links are disabled in this preview.
        </div>
      </div>
    </div>
  );
}
