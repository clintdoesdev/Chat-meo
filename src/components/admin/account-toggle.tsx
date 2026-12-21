"use client";

import { useState, useTransition } from "react";
import { setAccountDisabled } from "@/app/admin/actions";
import { cn } from "@/components/ui/cn";

/** Disable / Enable button for one business in the admin table. */
export function AccountToggle({ userId, name, disabled }: { userId: string; name: string; disabled: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    if (
      !disabled &&
      !window.confirm(`Disable ${name}? They'll be signed out and their bots will stop replying to customers. You can enable the account again at any time.`)
    ) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await setAccountDisabled(userId, !disabled);
      if (result.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className={cn(
          "h-7 rounded-full border px-3 text-[12px] font-medium transition-colors disabled:opacity-50",
          disabled ? "border-line-strong text-text hover:bg-surface-2" : "border-bad/40 text-bad hover:bg-bad-soft",
        )}
      >
        {pending ? "Saving…" : disabled ? "Enable" : "Disable"}
      </button>
      {error && <span className="text-[11px] text-bad">{error}</span>}
    </div>
  );
}
