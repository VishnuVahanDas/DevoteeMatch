"use client";

import { useFormStatus } from "react-dom";

// Save button for the My Profile form: shows progress while the save runs.
export default function ProfileSubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="sacred-button sacred-button-primary px-8 py-3 rounded-full text-sm font-medium disabled:opacity-70 disabled:cursor-wait"
    >
      {pending ? "Saving…" : "Save Changes"}
    </button>
  );
}
