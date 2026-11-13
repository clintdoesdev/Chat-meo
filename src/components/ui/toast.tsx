import { CircleCheck, TriangleAlert } from "lucide-react";

export function Toast({ message, tone = "ok" }: { message: string; tone?: "ok" | "bad" }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[120] flex justify-center px-4 min-[900px]:bottom-6"
    >
      <span className="flex animate-pop-in items-center gap-2 rounded-full border border-line-strong bg-surface px-4 py-2.5 text-[13px] font-medium text-text shadow-pop">
        {tone === "bad" ? <TriangleAlert size={15} className="text-bad" /> : <CircleCheck size={15} className="text-ok" />}
        {message}
      </span>
    </div>
  );
}
