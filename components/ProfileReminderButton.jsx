"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Mail } from "lucide-react";
import { sendProfileCompletionReminder, previewProfileCompletionReminder } from "@/lib/profile-reminder-actions";
import EmailPreviewDialog from "@/components/EmailPreviewDialog";

const sentFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

// `onCooldown` is decided on the server (a reminder went out in the last 24 hours).
export default function ProfileReminderButton({ profileId, profileName, lastSentAt, onCooldown: initialCooldown = false }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [sentAt, setSentAt] = useState(lastSentAt);
  const [onCooldown, setOnCooldown] = useState(initialCooldown);
  const [isPending, startTransition] = useTransition();
  const [preview, setPreview] = useState(null);
  const [isPreviewing, startPreview] = useTransition();
  const closePreview = useCallback(() => setPreview(null), []);

  function showPreview() {
    const formData = new FormData();
    formData.set("profileId", profileId);
    formData.set("note", note);
    startPreview(async () => {
      const result = await previewProfileCompletionReminder(formData);
      if (!result?.success) {
        toast.error(result?.error || "Could not load the preview.");
        return;
      }
      setPreview(result);
    });
  }

  const sentDate = sentAt ? new Date(sentAt) : null;

  function send() {
    const formData = new FormData();
    formData.set("profileId", profileId);
    formData.set("note", note);

    startTransition(async () => {
      const result = await sendProfileCompletionReminder(formData);
      if (!result?.success) {
        toast.error(result?.error || "Could not send the email.");
        return;
      }
      toast.success(`Email sent to ${profileName}.`);
      setSentAt(result.sentAt);
      setOnCooldown(true);
      setOpen(false);
      setNote("");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-stretch gap-2">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={onCooldown || isPending}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-[#E8DFD0] px-5 py-3 text-sm font-medium hover:bg-[#FDF8F0] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Mail size={16} /> Request profile completion
        </button>
      ) : (
        <div className="rounded-2xl border border-[#E8DFD0] bg-[#FDF8F0] p-3 text-left w-64 max-w-full">
          <label htmlFor={`reminder-note-${profileId}`} className="block text-xs font-medium text-[#3F2A1E] mb-1">
            Personal note (optional)
          </label>
          <textarea
            id={`reminder-note-${profileId}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="e.g. Please add a clear photo and your temple details."
            className="w-full rounded-xl border border-[#E8DFD0] bg-white p-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A961]"
          />
          <p className="mt-1 text-[11px] text-[#6B5B4F]">The email lists the missing items automatically.</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={send}
              disabled={isPending}
              className="flex-1 sacred-button sacred-button-primary rounded-full px-3 py-2 text-xs font-medium disabled:opacity-60"
            >
              {isPending ? "Sending…" : "Send email"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={isPending}
              className="rounded-full border border-[#E8DFD0] bg-white px-3 py-2 text-xs"
            >
              Cancel
            </button>
          </div>
          <button
            type="button"
            onClick={showPreview}
            disabled={isPreviewing}
            className="mt-2 w-full text-center text-xs font-medium text-[#9B2335] hover:underline disabled:opacity-60"
          >
            {isPreviewing ? "Loading preview…" : "Preview email"}
          </button>
        </div>
      )}
      <EmailPreviewDialog preview={preview} onClose={closePreview} />
      {sentDate ? (
        <p className="text-center text-[11px] text-[#6B5B4F]">
          Last reminder: {sentFormatter.format(sentDate)}
          {onCooldown ? " (can send again after 24 hours)" : ""}
        </p>
      ) : null}
    </div>
  );
}
