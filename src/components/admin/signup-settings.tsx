"use client";

import { useActionState, useState } from "react";
import { type AdminActionResult, updateSignupSettings } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/components/ui/cn";

const INITIAL: AdminActionResult = { error: null };

export function SignupSettings({
  accounts,
  disabled,
  signupsOpen,
  signupLimit,
}: {
  accounts: number;
  disabled: number;
  signupsOpen: boolean;
  signupLimit: number | null;
}) {
  const [state, formAction, pending] = useActionState(updateSignupSettings, INITIAL);
  const [open, setOpen] = useState(signupsOpen);
  const full = signupLimit !== null && accounts >= signupLimit;
  const accepting = signupsOpen && !full;
  const spotsLeft = signupLimit === null ? null : Math.max(0, signupLimit - accounts);
  const share = signupLimit ? Math.min(100, Math.round((accounts / signupLimit) * 100)) : 0;

  return (
    <section className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[13.5px] font-semibold">Beta signups</h2>
          <p className="mt-0.5 text-[12.5px] text-faint">Existing accounts are never affected</p>
        </div>
        <span className={cn("rounded-full px-2.5 py-1 text-[11.5px] font-medium", accepting ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn")}>
          {accepting ? "Accepting signups" : !signupsOpen ? "Closed" : "Full"}
        </span>
      </div>

      <div className="mt-4 flex items-baseline gap-2">
        <span className="text-[26px] font-semibold leading-none tabular-nums">{accounts.toLocaleString()}</span>
        <span className="text-[13px] text-muted">
          {signupLimit === null ? "accounts created · no limit" : `of ${signupLimit.toLocaleString()} accounts created`}
        </span>
      </div>
      {signupLimit !== null && (
        <>
          <div className="mt-3 h-2 rounded-full bg-surface-3">
            <div className={cn("h-2 rounded-full", full ? "bg-warn" : "bg-accent")} style={{ width: `${accounts === 0 ? 0 : Math.max(2, share)}%` }} />
          </div>
          <p className="mt-1.5 text-[12px] text-faint">
            {spotsLeft === 0 ? "No spots left — new signups see “beta is full”." : `${spotsLeft?.toLocaleString()} spots left`}
          </p>
        </>
      )}
      {disabled > 0 && <p className="mt-1.5 text-[12px] text-faint">{disabled} disabled (still counted)</p>}

      <form action={formAction} className="mt-4 space-y-3 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-muted">Allow new signups</span>
          <Switch checked={open} onChange={setOpen} label="Allow new signups" />
          <input type="hidden" name="signupsOpen" value={open ? "on" : "off"} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <label className="text-[13px] text-muted" htmlFor="signup-limit">
            Account limit
          </label>
          <input
            id="signup-limit"
            name="signupLimit"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            placeholder="No limit"
            defaultValue={signupLimit ?? ""}
            className={cn(inputClass.replace("w-full", ""), "h-9 w-[130px] text-right")}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className={cn("text-[12.5px]", state.error ? "text-bad" : "text-ok")} role="status">
            {state.error ?? (state.ok && !pending ? "Saved" : "")}
          </p>
          <Button type="submit" variant="primary" size="sm" loading={pending}>
            Save
          </Button>
        </div>
      </form>
    </section>
  );
}
