"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import {
  addTempleAuthority,
  resendTempleAuthorityInvite,
  removeTempleAuthority,
} from "@/lib/temple-authority-actions";

const dateFormatter = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export default function TempleAuthoritiesManager({ authorities, currentUserId }) {
  const router = useRouter();
  const formRef = useRef(null);
  const [isPending, startTransition] = useTransition();

  function handleAdd(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await addTempleAuthority(formData);
      if (!result?.success) {
        toast.error(result?.error || "Could not add the temple authority.");
        return;
      }
      if (result.warning) {
        toast.warning(result.warning);
      } else {
        toast.success(`Invite sent to ${formData.get("email")}. They can sign in after setting their password.`);
      }
      formRef.current?.reset();
      router.refresh();
    });
  }

  function runForUser(action, userId, successMessage) {
    const formData = new FormData();
    formData.set("userId", userId);
    startTransition(async () => {
      const result = await action(formData);
      if (!result?.success) {
        toast.error(result?.error || "Something went wrong.");
        return;
      }
      toast.success(successMessage);
      router.refresh();
    });
  }

  function handleRemove(authority) {
    if (!window.confirm(`Permanently remove the temple authority account for ${authority.email}? They will no longer be able to sign in.`)) {
      return;
    }
    runForUser(removeTempleAuthority, authority.id, `${authority.email} was removed.`);
  }

  return (
    <>
      <section className="rounded-2xl border border-[#E8DFD0] bg-white p-6">
        <h2 className="text-lg font-semibold">Add a temple authority</h2>
        <p className="mt-1 text-sm text-[#6B5B4F]">
          They will get an email with a link to set their own password. Use an email address that is
          not already registered as a devotee profile.
        </p>

        <form ref={formRef} onSubmit={handleAdd} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="authority-name" className="block text-sm font-medium mb-1.5">Full name</label>
            <input
              id="authority-name"
              name="name"
              required
              minLength={2}
              maxLength={100}
              autoComplete="off"
              placeholder="e.g. Madhava Das"
              className="sacred-input w-full rounded-xl px-4 py-3 text-[15px]"
            />
          </div>
          <div>
            <label htmlFor="authority-email" className="block text-sm font-medium mb-1.5">Email address</label>
            <input
              id="authority-email"
              name="email"
              type="email"
              required
              maxLength={160}
              autoComplete="off"
              placeholder="name@example.com"
              className="sacred-input w-full rounded-xl px-4 py-3 text-[15px]"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" variant="primary" disabled={isPending}>
              {isPending ? "Working…" : "Add and send invite"}
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-[#E8DFD0] bg-white p-6">
        <h2 className="text-lg font-semibold">Current temple authorities ({authorities.length})</h2>
        <ul className="mt-4 divide-y divide-[#F0E8DA]">
          {authorities.map((authority) => {
            const isSelf = authority.id === currentUserId;
            return (
              <li key={authority.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="font-medium">
                    {authority.name}
                    {isSelf ? <span className="ml-2 text-xs text-[#6B5B4F]">(you)</span> : null}
                  </div>
                  <div className="truncate text-sm text-[#6B5B4F]">{authority.email}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    {authority.hasPassword ? (
                      <span className="rounded-full bg-[#EAF6EC] px-2.5 py-0.5 text-[#16794C]">Active</span>
                    ) : (
                      <span className="rounded-full bg-[#FFF3E8] px-2.5 py-0.5 text-[#9B5B17]">Invite sent, password not set yet</span>
                    )}
                    <span className="text-[#6B5B4F]">Added {dateFormatter.format(new Date(authority.createdAt))}</span>
                  </div>
                </div>

                {!isSelf ? (
                  <div className="flex shrink-0 gap-2">
                    {!authority.hasPassword ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        onClick={() => runForUser(resendTempleAuthorityInvite, authority.id, `Invite re-sent to ${authority.email}.`)}
                      >
                        Resend invite
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isPending || authorities.length <= 1}
                      onClick={() => handleRemove(authority)}
                    >
                      Remove
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
