"use client";

import { Bell, CheckCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Menu, MenuSeparator } from "@/components/ui/menu";
import { markNotificationsRead } from "@/lib/actions/notifications";
import { timeAgo } from "@/lib/time";

export type NotificationItem = {
  id: string;
  botName: string;
  visitorId: string;
  createdAt: string;
  read: boolean;
};

/** The bell: conversations a bot handed to a human, newest first, each linking straight into
 * that conversation in the Inbox. */
export function NotificationsMenu({ notifications }: { notifications: NotificationItem[] }) {
  const [items, setItems] = useState(notifications);
  const [marking, setMarking] = useState(false);

  useEffect(() => setItems(notifications), [notifications]);

  const unreadCount = items.filter((item) => !item.read).length;

  async function markAllRead() {
    if (marking || unreadCount === 0) return;
    setMarking(true);
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
    await markNotificationsRead();
    setMarking(false);
  }

  return (
    <Menu
      width={340}
      trigger={({ toggle, open }) => (
        <span className="relative">
          <IconButton
            label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
            onClick={toggle}
            active={open}
            aria-haspopup="menu"
            aria-expanded={open}
          >
            <Bell size={17} />
          </IconButton>
          {unreadCount > 0 && (
            <span className="pointer-events-none absolute right-1 top-1 h-2 w-2 rounded-full bg-accent ring-2 ring-bg" aria-hidden="true" />
          )}
        </span>
      )}
    >
      <div className="flex items-center justify-between px-2.5 pb-2 pt-1.5">
        <span className="text-[13px] font-semibold">Notifications</span>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            disabled={marking}
            className="flex items-center gap-1 text-[12px] font-medium text-accent-text transition hover:opacity-80 disabled:opacity-50"
          >
            <CheckCheck size={13} />
            Mark all read
          </button>
        )}
      </div>
      <MenuSeparator />
      {items.length === 0 ? (
        <p className="px-3 py-8 text-center text-[13px] text-muted">
          You&apos;re all caught up.
          <span className="mt-1 block text-[12px] text-faint">Chats that need a human will show up here.</span>
        </p>
      ) : (
        <div className="py-0.5">
          {items.map((item) => (
            <Link
              key={item.id}
              href={`/app/inbox?c=${encodeURIComponent(item.id)}`}
              role="menuitem"
              className="flex items-start gap-2.5 rounded-[9px] px-2.5 py-2 transition-colors hover:bg-surface-2"
            >
              <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                <UserRound size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-[13px]", item.read ? "text-muted" : "font-medium text-text")}>
                  A customer needs you on {item.botName}
                </span>
                <span className="block truncate text-[12px] text-faint">
                  Customer {item.visitorId.slice(0, 8)} · {timeAgo(item.createdAt)}
                </span>
              </span>
              {!item.read && <span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-accent" aria-label="Unread" />}
            </Link>
          ))}
        </div>
      )}
      <MenuSeparator />
      <div className="flex items-center justify-between px-2.5 py-1.5 text-[12.5px]">
        <Link href="/app/inbox" className="font-medium text-accent-text hover:underline">
          Open Inbox
        </Link>
        <Link href="/app/settings?tab=notifications" className="text-muted hover:text-text">
          Notification settings
        </Link>
      </div>
    </Menu>
  );
}
