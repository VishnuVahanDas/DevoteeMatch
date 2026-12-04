"use client";

import { useEffect, useState } from "react";

const AUTO_HIDE_MS = 7000;

// A floating confirmation shown in the viewport after "Save Changes", so the
// devotee sees the result without scrolling back up to the top of the form.
export default function ProfileSaveToast({ message, tone = "success" }) {
  const [visible, setVisible] = useState(Boolean(message));

  useEffect(() => {
    if (!message) return undefined;

    // Drop the ?saved= / ?error= flag so a refresh doesn't show the toast again.
    const url = new URL(window.location.href);
    url.searchParams.delete("saved");
    url.searchParams.delete("error");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);

    const timer = setTimeout(() => setVisible(false), AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  if (!message || !visible) return null;

  const isError = tone === "error";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      <div
        role={isError ? "alert" : "status"}
        aria-live={isError ? "assertive" : "polite"}
        className={`pointer-events-auto flex max-w-lg items-start gap-3 rounded-2xl border px-5 py-4 text-sm shadow-lg ${
          isError
            ? "border-[#E7C8C4] bg-[#FFF7F5] text-[#8D1E31]"
            : "border-emerald-200 bg-emerald-50 text-emerald-900"
        }`}
      >
        <span aria-hidden="true" className="mt-0.5 font-semibold">{isError ? "!" : "✓"}</span>
        <span className="flex-1">{message}</span>
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="-mr-1 rounded-full px-2 leading-none opacity-70 hover:opacity-100"
          aria-label="Dismiss"
        >
          ×
        </button>
      </div>
    </div>
  );
}
