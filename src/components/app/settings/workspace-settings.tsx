"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SettingsRow, SettingsSection } from "@/components/app/settings/settings-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type AiStatus = {
  provider: string;
  model: string;
  keyPresent: boolean;
  reachable: { ok: true } | { ok: false; error: string };
};

/** Read-only facts about this Chatmeo workspace: which AI provider answers for the bots' AI
 * nodes (and whether it's reachable right now), and the time zone the dashboard's stats use. */
export function WorkspaceSettings({ timeZone }: { timeZone: string }) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    setFailed(false);
    try {
      const response = await fetch("/api/ai/status", { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      setStatus((await response.json()) as AiStatus);
    } catch {
      setFailed(true);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  const ok = status ? status.keyPresent && status.reachable.ok : false;

  return (
    <>
      <SettingsSection
        title="AI provider"
        description="The model service behind your bots' AI nodes and the Logic node's meaning-based matching. It's configured on the server, so it's the same for every bot."
        aside={
          checking && !status ? (
            <Spinner size={16} className="text-muted" />
          ) : status ? (
            <Badge tone={ok ? "ok" : "bad"} dot>
              {ok ? "Connected" : "Not working"}
            </Badge>
          ) : null
        }
        footer={
          <Button icon={<RefreshCw size={14} />} loading={checking} onClick={() => void check()}>
            Check again
          </Button>
        }
      >
        {failed && <p className="text-[13px] text-bad">Couldn&apos;t run the check. Try again in a moment.</p>}
        {status && (
          <div className="divide-y divide-line">
            <SettingsRow title="Provider">
              <span className="text-[13.5px]">{status.provider}</span>
            </SettingsRow>
            <SettingsRow title="Default model">
              <code className="rounded-[6px] bg-surface-2 px-2 py-1 font-mono text-[12.5px]">{status.model}</code>
            </SettingsRow>
            {!ok && (
              <div className="py-3 last:pb-0">
                <p className="text-[13px] font-medium text-bad">AI replies are failing right now</p>
                <p className="mt-1 break-words text-[12.5px] leading-relaxed text-muted">
                  {status.reachable.ok ? "No API key is configured for this provider." : status.reachable.error}
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                  Until this is fixed, AI nodes fall back to a generic apology and Logic rules only match exact wording.
                </p>
              </div>
            )}
          </div>
        )}
      </SettingsSection>

      <SettingsSection title="Time zone" description="“Today” and the daily charts on your Overview follow this device's time zone.">
        <SettingsRow title="Detected time zone">
          <code className="rounded-[6px] bg-surface-2 px-2 py-1 font-mono text-[12.5px]">{timeZone}</code>
        </SettingsRow>
      </SettingsSection>
    </>
  );
}
