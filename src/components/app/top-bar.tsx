import Link from "next/link";
import { AiStatusIndicator } from "@/components/app/ai-status-indicator";
import { AvatarMenu } from "@/components/app/avatar-menu";
import { NavLinks } from "@/components/app/nav-links";
import { NotificationsMenu, type NotificationItem } from "@/components/app/notifications-menu";
import { PageTitle } from "@/components/app/page-title";
import { MeoMark } from "@/components/meo-mark";

type TopBarProps = {
  name: string;
  email: string;
  notifications: NotificationItem[];
};

/**
 * Phones: logo bar on top + tab bar at the bottom. Desktop: the header row inside the main panel —
 * big page title on the left, AI status, notifications and the account chip on the right (the
 * section links live in the Sidebar).
 */
export function TopBar({ name, email, notifications }: TopBarProps) {
  return (
    <>
      <header className="sticky top-0 z-[60] border-b border-line bg-bg/85 backdrop-blur-md min-[760px]:static min-[760px]:border-0 min-[760px]:bg-transparent min-[760px]:backdrop-blur-none">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-[22px] py-3 min-[760px]:px-8 min-[760px]:pb-1 min-[760px]:pt-6">
          <Link href="/app" className="flex items-center gap-2 text-[15.5px] font-bold min-[760px]:hidden">
            <MeoMark size={24} />
            chatmeo
            <span className="-ml-[3px] mt-1 h-[7px] w-[7px] self-start rounded-full bg-orange" />
          </Link>
          <div className="hidden min-[760px]:block">
            <PageTitle />
          </div>

          <div className="flex items-center gap-2.5">
            <AiStatusIndicator />
            <NotificationsMenu notifications={notifications} />
            <AvatarMenu name={name} email={email} showName />
          </div>
        </div>
      </header>

      <nav
        className="fixed inset-x-0 bottom-0 z-[70] flex justify-around border-t border-line bg-bg/92 px-2.5 py-2 backdrop-blur-md min-[760px]:hidden"
        style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom))" }}
      >
        <NavLinks variant="bottom" />
      </nav>
    </>
  );
}
