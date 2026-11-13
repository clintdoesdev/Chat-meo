"use client";

import { Check, Copy, ExternalLink, Monitor, Moon, Sun, TriangleAlert, Upload, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { BotAvatar } from "@/components/app/bot-avatar";
import { ColorPicker } from "@/components/color-picker";
import { Button, IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { FieldError, Hint, Input, Label, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { Spinner } from "@/components/ui/spinner";
import {
  addAllowedDomain,
  getEmbedConfig,
  removeAllowedDomain,
  updateWidgetSettings,
  type ChatAppearance,
  type EmbedConfig,
  type WidgetTheme,
} from "@/lib/actions/embed";
import { buildEmbedSnippet, type WidgetPosition } from "@/lib/embed-snippet";

const SAVE_DEBOUNCE_MS = 600;
const MAX_AVATAR_BYTES = 200_000;

export type BotSettingsTab = "general" | "appearance" | "install";

const TABS: { value: BotSettingsTab; label: string }[] = [
  { value: "general", label: "General" },
  { value: "appearance", label: "Appearance" },
  { value: "install", label: "Share & install" },
];

// A preset is an accent colour plus a chat style. "Telegram" also switches the bubbles and
// wallpaper to Telegram's own look (see widget.css); the others only change the accent.
const PRESETS: { name: string; color: string; theme: WidgetTheme }[] = [
  { name: "Chatmeo", color: "#FF5C16", theme: "DEFAULT" },
  { name: "Ocean", color: "#2F80ED", theme: "DEFAULT" },
  { name: "Violet", color: "#7C5CFF", theme: "DEFAULT" },
  { name: "Rose", color: "#F0447E", theme: "DEFAULT" },
  { name: "Forest", color: "#16A34A", theme: "DEFAULT" },
  { name: "Telegram", color: "#2AABEE", theme: "TELEGRAM" },
];

type Patch = Parameters<typeof updateWidgetSettings>[1];
type SaveState = "idle" | "saving" | "saved" | "error";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <IconButton
      label={copied ? "Copied" : label}
      className="border border-line-strong bg-surface-2"
      size="lg"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        });
      }}
    >
      {copied ? <Check size={16} className="text-ok" /> : <Copy size={16} />}
    </IconButton>
  );
}

/**
 * Everything about one bot outside its flow: name and picture, how its customer chat looks, and
 * how to share or embed it — with a live preview of the chat alongside. Changes save by
 * themselves a moment after you stop typing.
 */
export function BotSettingsModal({
  botId,
  botName,
  defaultTab = "general",
  onClose,
}: {
  botId: string;
  botName: string;
  defaultTab?: BotSettingsTab;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<BotSettingsTab>(defaultTab);
  const [config, setConfig] = useState<EmbedConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState(botName);
  const [avatarInput, setAvatarInput] = useState("");
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [colorInput, setColorInput] = useState("#FF5C16");
  const [messageInput, setMessageInput] = useState("");
  const [domainInput, setDomainInput] = useState("");
  const [domainError, setDomainError] = useState<string | null>(null);
  const [addingDomain, setAddingDomain] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [previewNonce, setPreviewNonce] = useState(0);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Edits made while a save is waiting are merged into it, so changing two fields in quick
  // succession saves both rather than the second replacing the first.
  const pendingPatchRef = useRef<Patch>({});
  const avatarFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    getEmbedConfig(botId).then((result) => {
      if (cancelled) return;
      if ("error" in result) {
        setLoadError(result.error);
        return;
      }
      setConfig(result);
      setNameInput(result.name);
      setAvatarInput(result.avatarUrl ?? "");
      setColorInput(result.primaryColor);
      setMessageInput(result.welcomeMessage ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, [botId]);

  const flush = useCallback(async () => {
    clearTimeout(saveTimerRef.current);
    const patch = pendingPatchRef.current;
    if (Object.keys(patch).length === 0) return;
    pendingPatchRef.current = {};
    setSaveState("saving");
    const result = await updateWidgetSettings(botId, patch);
    if (result.error) {
      setSaveState("error");
      setSaveError(result.error);
      return;
    }
    setSaveError(null);
    setSaveState("saved");
    setPreviewNonce((n) => n + 1);
  }, [botId]);

  // Closing (or unmounting) mid-debounce still saves what was typed.
  useEffect(() => () => void flush(), [flush]);

  function save(patch: Patch, apply?: (prev: EmbedConfig) => EmbedConfig) {
    pendingPatchRef.current = { ...pendingPatchRef.current, ...patch };
    if (apply) setConfig((prev) => (prev ? apply(prev) : prev));
    setSaveState("saving");
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => void flush(), SAVE_DEBOUNCE_MS);
  }

  async function handleAddDomain() {
    const domain = domainInput.trim().toLowerCase();
    if (!domain || addingDomain) return;
    setDomainError(null);
    setAddingDomain(true);
    const result = await addAllowedDomain(botId, domain);
    setAddingDomain(false);
    if (result.error) {
      setDomainError(result.error);
      return;
    }
    setDomainInput("");
    setConfig((prev) =>
      prev ? { ...prev, allowedDomains: prev.allowedDomains.includes(domain) ? prev.allowedDomains : [...prev.allowedDomains, domain], testMode: false } : prev,
    );
  }

  async function handleRemoveDomain(domain: string) {
    await removeAllowedDomain(botId, domain);
    setConfig((prev) => (prev ? { ...prev, allowedDomains: prev.allowedDomains.filter((d) => d !== domain) } : prev));
  }

  function handleAvatarFile(file: File | undefined) {
    if (!file) return;
    setAvatarError(null);
    if (!file.type.startsWith("image/")) {
      setAvatarError("Please choose an image file.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError("That image is too large — try one under 200KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setAvatarInput(dataUrl);
      save({ avatarUrl: dataUrl }, (prev) => ({ ...prev, avatarUrl: dataUrl }));
    };
    reader.onerror = () => setAvatarError("Couldn't read that file — try another image.");
    reader.readAsDataURL(file);
  }

  const directLink = config ? `${origin}/c/${config.publicKey}` : "";
  const snippet = config
    ? buildEmbedSnippet({ origin, publicKey: config.publicKey, primaryColor: config.primaryColor, widgetPosition: config.widgetPosition })
    : "";

  return (
    <Modal
      size="xl"
      title={
        <span className="flex items-center gap-2.5">
          {nameInput || botName}
          <span
            className={cn(
              "inline-flex items-center gap-1 text-[12px] font-normal",
              saveState === "error" ? "text-bad" : "text-faint",
            )}
            aria-live="polite"
          >
            {saveState === "saving" && (
              <>
                <Spinner size={12} /> Saving…
              </>
            )}
            {saveState === "saved" && (
              <>
                <Check size={13} className="text-ok" /> Saved
              </>
            )}
            {saveState === "error" && (saveError ?? "Couldn't save")}
          </span>
        </span>
      }
      description="Bot settings"
      onClose={onClose}
      flush
    >
      {loadError && <p className="p-5 text-[13.5px] text-bad">{loadError}</p>}

      {!config && !loadError && (
        <div className="flex h-[420px] items-center justify-center text-muted">
          <Spinner size={22} />
        </div>
      )}

      {config && (
        <div className="grid min-[860px]:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div role="tablist" className="flex gap-1 border-b border-line px-5">
              {TABS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.value}
                  onClick={() => setTab(item.value)}
                  className={cn(
                    "-mb-px border-b-2 px-2.5 py-3 text-[13.5px] font-medium transition-colors",
                    tab === item.value ? "border-accent text-text" : "border-transparent text-muted hover:text-text",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-5 p-5">
              {tab === "general" && (
                <>
                  <div>
                    <Label htmlFor="bot-name">Name</Label>
                    <Input
                      id="bot-name"
                      value={nameInput}
                      maxLength={80}
                      onChange={(event) => {
                        setNameInput(event.target.value);
                        if (event.target.value.trim()) save({ name: event.target.value }, (prev) => ({ ...prev, name: event.target.value.trim() }));
                      }}
                    />
                    <Hint>Shown at the top of the customer chat.</Hint>
                  </div>

                  <div>
                    <Label htmlFor="bot-avatar">Picture</Label>
                    <div className="flex items-center gap-2.5">
                      <BotAvatar avatarUrl={avatarInput || null} size={40} className="rounded-full" />
                      <input ref={avatarFileRef} type="file" accept="image/*" className="hidden" onChange={(event) => handleAvatarFile(event.target.files?.[0])} />
                      <Button icon={<Upload size={15} />} onClick={() => avatarFileRef.current?.click()} className="h-10">
                        Upload
                      </Button>
                      <Input
                        id="bot-avatar"
                        value={avatarInput.startsWith("data:") ? "" : avatarInput}
                        onChange={(event) => {
                          setAvatarError(null);
                          setAvatarInput(event.target.value);
                          save({ avatarUrl: event.target.value }, (prev) => ({ ...prev, avatarUrl: event.target.value || null }));
                        }}
                        placeholder="or paste an image URL"
                        className="flex-1"
                      />
                      {avatarInput && (
                        <IconButton
                          label="Remove picture"
                          tone="danger"
                          size="lg"
                          onClick={() => {
                            setAvatarInput("");
                            save({ avatarUrl: "" }, (prev) => ({ ...prev, avatarUrl: null }));
                          }}
                        >
                          <X size={16} />
                        </IconButton>
                      )}
                    </div>
                    <FieldError>{avatarError}</FieldError>
                    {!avatarError && <Hint>Also used as the icon when customers install the chat as an app. Up to 200KB.</Hint>}
                  </div>

                  <div>
                    <Label htmlFor="settings-welcome">Welcome message</Label>
                    <Textarea
                      id="settings-welcome"
                      value={messageInput}
                      onChange={(event) => {
                        setMessageInput(event.target.value);
                        save({ welcomeMessage: event.target.value });
                      }}
                      rows={2}
                      placeholder="Leave blank to use your flow's own opening message"
                    />
                    <Hint>Shown first, before the flow starts.</Hint>
                  </div>
                </>
              )}

              {tab === "appearance" && (
                <>
                  <div>
                    <Label htmlFor="settings-color">Accent colour</Label>
                    <div className="flex items-center gap-2.5">
                      <ColorPicker
                        value={colorInput}
                        onChange={(hex) => {
                          setColorInput(hex);
                          save({ primaryColor: hex }, (prev) => ({ ...prev, primaryColor: hex }));
                        }}
                      />
                      <Input
                        id="settings-color"
                        value={colorInput}
                        spellCheck={false}
                        className="w-28 font-mono"
                        onChange={(event) => {
                          const value = event.target.value;
                          setColorInput(value);
                          if (/^#[0-9a-fA-F]{6}$/.test(value)) save({ primaryColor: value }, (prev) => ({ ...prev, primaryColor: value }));
                        }}
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {PRESETS.map((preset) => {
                        const active = colorInput.toLowerCase() === preset.color.toLowerCase() && config.theme === preset.theme;
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setColorInput(preset.color);
                              save({ primaryColor: preset.color, theme: preset.theme }, (prev) => ({ ...prev, primaryColor: preset.color, theme: preset.theme }));
                            }}
                            className={cn(
                              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] font-medium transition-colors",
                              active ? "border-accent/50 bg-accent-soft text-text" : "border-line-strong text-muted hover:text-text",
                            )}
                          >
                            <i className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: preset.color }} />
                            {preset.name}
                          </button>
                        );
                      })}
                    </div>
                    <Hint>Used for the customer&apos;s own messages, buttons and the launcher bubble.</Hint>
                  </div>

                  <div>
                    <Label>Chat mode</Label>
                    <Segmented<ChatAppearance>
                      label="Chat mode"
                      value={config.chatAppearance}
                      onChange={(value) => save({ chatAppearance: value }, (prev) => ({ ...prev, chatAppearance: value }))}
                      options={[
                        { value: "AUTO", label: <><Monitor size={14} /> Auto</> },
                        { value: "LIGHT", label: <><Sun size={14} /> Light</> },
                        { value: "DARK", label: <><Moon size={14} /> Dark</> },
                      ]}
                    />
                    <Hint>Auto follows each customer&apos;s own device setting. Pick Light or Dark to match your site.</Hint>
                  </div>

                  <div>
                    <Label>Launcher position</Label>
                    <Segmented<WidgetPosition>
                      label="Launcher position"
                      value={config.widgetPosition}
                      onChange={(value) => save({ widgetPosition: value }, (prev) => ({ ...prev, widgetPosition: value }))}
                      options={[
                        { value: "BOTTOM_LEFT", label: "Bottom left" },
                        { value: "BOTTOM_RIGHT", label: "Bottom right" },
                      ]}
                    />
                    <Hint>Where the chat bubble sits on your site when embedded.</Hint>
                  </div>
                </>
              )}

              {tab === "install" && (
                <>
                  {config.status !== "LIVE" && (
                    <div className="flex items-start gap-2.5 rounded-control border border-warn/30 bg-warn-soft p-3 text-[13px] text-text">
                      <TriangleAlert size={16} className="mt-0.5 flex-shrink-0 text-warn" />
                      <span>This bot isn&apos;t published yet, so customers will see “This bot isn&apos;t live yet”. Publish its flow in the Studio first.</span>
                    </div>
                  )}

                  <div>
                    <Label>Customer chat link</Label>
                    <div className="flex items-center gap-2">
                      <code className="scroll-none flex h-10 min-w-0 flex-1 items-center overflow-x-auto whitespace-nowrap rounded-control border border-line-strong bg-surface-2 px-3 font-mono text-[12.5px]">
                        {directLink}
                      </code>
                      <a
                        href={directLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Open the customer chat"
                        title="Open the customer chat"
                        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-control border border-line-strong bg-surface-2 text-muted transition-colors hover:bg-surface-3 hover:text-text"
                      >
                        <ExternalLink size={16} />
                      </a>
                      <CopyButton text={directLink} label="Copy chat link" />
                    </div>
                    <Hint>
                      A full-screen chat customers can install like an app. They get a notification whenever you reply from the Inbox.
                    </Hint>
                  </div>

                  <div>
                    <Label>Embed on your website</Label>
                    <div className="flex items-start gap-2">
                      <code className="scroll-thin min-w-0 flex-1 overflow-x-auto whitespace-pre rounded-control border border-line-strong bg-surface-2 px-3 py-2.5 font-mono text-[12px] leading-relaxed">
                        {snippet}
                      </code>
                      <CopyButton text={snippet} label="Copy embed code" />
                    </div>
                    <Hint>
                      Paste this before <code className="font-mono">&lt;/body&gt;</code> on every page that should show the chat bubble.
                    </Hint>
                  </div>

                  <div>
                    <Label htmlFor="settings-domain">Allowed domains</Label>
                    {config.allowedDomains.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {config.allowedDomains.map((domain) => (
                          <span key={domain} className="flex items-center gap-1 rounded-full border border-line-strong bg-surface-2 py-1 pl-3 pr-1 text-[12.5px]">
                            {domain}
                            <button
                              type="button"
                              onClick={() => void handleRemoveDomain(domain)}
                              aria-label={`Remove ${domain}`}
                              className="flex h-5 w-5 items-center justify-center rounded-full text-muted transition-colors hover:bg-bad-soft hover:text-bad"
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Input
                        id="settings-domain"
                        value={domainInput}
                        onChange={(event) => setDomainInput(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void handleAddDomain();
                          }
                        }}
                        placeholder="example.com"
                        className="flex-1"
                      />
                      <Button onClick={() => void handleAddDomain()} loading={addingDomain} className="h-10">
                        Add
                      </Button>
                    </div>
                    <FieldError>{domainError}</FieldError>
                    {!domainError && (
                      <Hint>
                        {config.allowedDomains.length > 0
                          ? "The embedded widget only works on these sites. The chat link above works everywhere."
                          : config.testMode
                            ? "No domains yet, so the widget runs in test mode and works on any site. Add your domain before going live — after that it only works where you allow it."
                            : "No domains are allowed, so the embedded widget won't respond anywhere. Add your site's domain to turn it on."}
                      </Hint>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="border-t border-line bg-surface-2 p-4 min-[860px]:border-l min-[860px]:border-t-0">
            <p className="mb-2.5 text-[12.5px] font-medium text-muted">
              Live preview <span className="font-normal text-faint">· nothing here is saved</span>
            </p>
            <div className="overflow-hidden rounded-card border border-line-strong shadow-card" style={{ height: 520 }}>
              <iframe key={previewNonce} title="Chat preview" src={`/widget/${config.publicKey}?preview=1&_=${previewNonce}`} className="h-full w-full" />
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
