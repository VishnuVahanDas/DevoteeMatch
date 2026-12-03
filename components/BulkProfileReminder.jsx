"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Mail } from "lucide-react";
import { sendProfileCompletionReminderToAll } from "@/lib/profile-reminder-actions";

// "Remind everyone" card on Temple Review: emails every devotee who is not
// approved yet, skipping anyone already reminded in the last 24 hours.
export default function BulkProfileReminder({ totalUnapproved, readyNow }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  if (totalUnapproved === 0) return null;

  function sendAll() {
    if (!window.confirm(`Send the "complete your profile" email to ${readyNow} devotee${readyNow === 1 ? "" : "s"} now?`)) {
      return;
    }
    const formData = new FormData();
    formData.set("note", note);

    startTransition(async () => {
      const result = await sendProfileCompletionReminderToAll(formData);
      if (!result?.success) {
        toast.error(result?.error || "Could not send the emails.");
        return;
      }
      const parts = [`Sent ${result.sent} email${result.sent === 1 ? "" : "s"}`];
      if (result.skipped) parts.push(`${result.skipped} skipped (reminded in the last 24 hours)`);
      if (result.failed) parts.push(`${result.failed} failed`);
      (result.failed ? toast.warning : toast.success)(parts.join(", ") + ".");
      setNote("");
      router.refresh();
    });
  }

  return (
    <section className="mb-8 rounded-2xl border border-[#E8DFD0] bg-white p-6">
      <div className="flex items-start gap-3">
        <Mail size={20} className="mt-0.5 shrink-0 text-[#9B2335]" />
        <div className="flex-1">
          <h2 className="text-lg font-semibold">Remind everyone to complete their profile</h2>
          <p className="mt-1 text-sm text-[#6B5B4F]">
            {totalUnapproved} devotee{totalUnapproved === 1 ? " is" : "s are"} not approved yet (email pending or
            waiting for review). {readyNow === totalUnapproved
              ? "All of them can be emailed now."
              : `${readyNow} can be emailed now; ${totalUnapproved - readyNow} ${totalUnapproved - readyNow === 1 ? "was" : "were"} already reminded in the last 24 hours and will be skipped.`}{" "}
            Each email lists that devotee&apos;s own missing items.
          </p>

          <label htmlFor="bulk-reminder-note" className="mt-4 block text-sm font-medium">
            Note for everyone (optional)
          </label>
          <textarea
            id="bulk-reminder-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="e.g. Temple review happens every Sunday. Please complete your profile before then."
            className="mt-1.5 w-full rounded-xl border border-[#E8DFD0] bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A961]"
          />

          <button
            type="button"
            onClick={sendAll}
            disabled={isPending || readyNow === 0}
            className="mt-3 sacred-button sacred-button-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Mail size={16} />
            {isPending ? "Sending…" : `Send to ${readyNow} devotee${readyNow === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </section>
  );
}
