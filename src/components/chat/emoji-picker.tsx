"use client";

import { useEffect, useState } from "react";
import { Emoji } from "@/components/emoji";
import { EMOJI_CATEGORIES } from "@/lib/emoji/catalog";
import styles from "./emoji-picker.module.css";

const RECENT_KEY = "chatmeo_recent_emoji";
const MAX_RECENT = 24;

function loadRecent(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

/** WhatsApp-style emoji panel (shown under the message box): category tabs, a "Recent" row
 * remembered per browser, and the 3D emoji images used everywhere else in chat. */
export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState<string>("smileys");

  useEffect(() => {
    const stored = loadRecent();
    setRecent(stored);
    if (stored.length > 0) setActive("recent");
  }, []);

  function pick(emoji: string) {
    onPick(emoji);
    const next = [emoji, ...recent.filter((item) => item !== emoji)].slice(0, MAX_RECENT);
    setRecent(next);
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // Not remembered — the pick itself still worked.
    }
  }

  const tabs = [
    ...(recent.length > 0 ? [{ id: "recent", label: "Recent", icon: "🕒", emojis: recent }] : []),
    ...EMOJI_CATEGORIES,
  ];
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];

  return (
    <div className={styles.picker} role="dialog" aria-label="Emoji">
      <div className={styles.tabs} role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === current.id}
            aria-label={tab.label}
            title={tab.label}
            className={`${styles.tab} ${tab.id === current.id ? styles.tabActive : ""}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setActive(tab.id)}
          >
            <Emoji emoji={tab.icon} size={22} />
          </button>
        ))}
      </div>
      <div className={styles.label}>{current.label}</div>
      <div className={styles.grid}>
        {current.emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            className={styles.cell}
            aria-label={emoji}
            // Keeps focus (and the caret position) in the message box while picking.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick(emoji)}
          >
            <Emoji emoji={emoji} size={30} />
          </button>
        ))}
      </div>
    </div>
  );
}
