"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { setMaintenanceMode } from "@/lib/site-actions";

export default function MaintenanceModeForm({ maintenanceMode, maintenanceMessage }) {
  const router = useRouter();
  const [message, setMessage] = useState(maintenanceMessage || "");
  const [isPending, startTransition] = useTransition();

  function submit(enabled) {
    if (enabled && !window.confirm("Close DevoteeMatch for everyone except temple admins?")) {
      return;
    }

    const formData = new FormData();
    formData.set("enabled", enabled ? "1" : "0");
    formData.set("message", message);

    startTransition(async () => {
      const result = await setMaintenanceMode(formData);
      if (!result?.success) {
        toast.error(result?.error || "Could not update maintenance mode.");
        return;
      }
      toast.success(enabled ? "Maintenance mode is on. The site is closed." : "Maintenance mode is off. The site is open again.");
      router.refresh();
    });
  }

  if (maintenanceMode) {
    return (
      <div className="space-y-4">
        {maintenanceMessage ? (
          <p className="rounded-xl bg-[#FDF1D6] p-4 text-sm text-[#7A4A12]">
            Visitors see: <span className="italic">{maintenanceMessage}</span>
          </p>
        ) : null}
        <Button variant="accent" onClick={() => submit(false)} disabled={isPending}>
          {isPending ? "Opening…" : "End maintenance and reopen the site"}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium" htmlFor="maintenance-message">
        Message for visitors (optional)
      </label>
      <textarea
        id="maintenance-message"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={500}
        rows={3}
        placeholder="We'll be back shortly. Thank you for your patience."
        className="w-full rounded-xl border border-[#E8DFD0] bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A961]"
      />
      <Button variant="outline" onClick={() => submit(true)} disabled={isPending}>
        {isPending ? "Closing…" : "Turn on maintenance mode"}
      </Button>
    </div>
  );
}
