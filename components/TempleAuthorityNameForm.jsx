"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { updateTempleAuthorityName } from "@/lib/temple-authority-actions";

export default function TempleAuthorityNameForm({ name }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateTempleAuthorityName(formData);
      if (!result?.success) {
        toast.error(result?.error || "Could not update your name.");
        return;
      }
      toast.success("Name updated.");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex-1">
        <label htmlFor="authority-own-name" className="block text-sm font-medium mb-1.5">Full name</label>
        <input
          id="authority-own-name"
          name="name"
          defaultValue={name}
          required
          minLength={2}
          maxLength={100}
          className="sacred-input w-full rounded-xl px-4 py-3 text-[15px]"
        />
      </div>
      <Button type="submit" variant="primary" disabled={isPending}>
        {isPending ? "Saving…" : "Save name"}
      </Button>
    </form>
  );
}
