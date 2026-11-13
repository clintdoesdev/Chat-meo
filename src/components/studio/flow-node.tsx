import { TriangleAlert } from "lucide-react";
import { Handle, Position, useNodeConnections, type NodeProps } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import { NODE_KIND_ICON } from "@/components/studio/node-icons";
import { useStudioNodeActions } from "@/components/studio/node-actions-context";
import { useNodeIssue } from "@/components/studio/node-issues-context";
import { NODE_KIND_META, type FlowNode, type FlowNodeData, type FlowNodeKind } from "@/lib/flow-types";

// Flow connections are drawn in the accent colour; the "attach a Logic node" handle gets its own.
const HANDLE_COLOR = "var(--color-accent)";
const LOGIC_HANDLE_COLOR = "#a78bfa";
const HANDLE_CLASS = "!h-[10px] !w-[10px] !border-2 !border-surface";
const LONG_PRESS_MS = 500;
const MOVE_CANCEL_PX = 10;
// A quick tap on a touch screen selects the node but doesn't open its settings (that's a
// press-and-hold, so dragging the canvas around never pops a sheet open by accident) — this is
// how long the "press and hold to edit" reminder stays up after such a tap.
const TAP_HINT_VISIBLE_MS = 1600;

function previewText(data: FlowNodeData, kind?: FlowNodeKind): string {
  switch (kind) {
    case "start":
    case "message":
      return data.text || "No message set";
    case "ai":
      return data.systemPrompt || "No system prompt set";
    case "reply":
      return data.text || "No message set";
    case "capture":
      return data.question || "No question set";
    case "webhook":
      return data.url ? `${data.method ?? "POST"} ${data.url}` : "No URL set";
    case "handoff":
    case "silentHandoff":
      return data.note || "No note set";
    case "link":
      return data.url ? (data.linkText ? `${data.linkText} → ${data.url}` : data.url) : "No link set";
    default:
      return "";
  }
}

type BranchItem = { id: string; label: string };

function branchItemsFor(data: FlowNodeData, kind?: FlowNodeKind): BranchItem[] {
  if (kind === "condition") {
    return (data.branches ?? []).map((branch) => ({ id: branch.id, label: branch.label || "Untitled branch" }));
  }
  if (kind === "logic") {
    return (data.rules ?? []).map((rule) => ({
      id: rule.id,
      label: rule.label || (rule.triggers.trim() === "" ? "Anything else" : "Untitled rule"),
    }));
  }
  return [];
}

export function FlowNodeView({ id, data, selected, type }: NodeProps<FlowNode>) {
  const meta = type ? NODE_KIND_META[type] : undefined;
  const color = meta?.color ?? "#FF5C16";
  const Icon = NODE_KIND_ICON[type ?? "message"];
  const branchItems = branchItemsFor(data, type);
  const hasBranchHandles = type === "condition" || type === "logic";
  const logicConnections = useNodeConnections({ id, handleType: "source", handleId: "logic" });
  const canAttachLogic = type === "ai" || type === "reply";
  const hasLogicAttached = canAttachLogic && logicConnections.length > 0;
  const issue = useNodeIssue(id);
  const { openDetails } = useStudioNodeActions();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);
  const tapHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showTapHint, setShowTapHint] = useState(false);

  function clearPressTimer() {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  }

  function flashTapHint() {
    setShowTapHint(true);
    if (tapHintTimerRef.current) clearTimeout(tapHintTimerRef.current);
    tapHintTimerRef.current = setTimeout(() => setShowTapHint(false), TAP_HINT_VISIBLE_MS);
  }

  // React Flow's own pointer handling on the node wrapper calls stopPropagation() on the
  // native pointer/touch event during the bubble phase, which short-circuits React's synthetic
  // event dispatch entirely (React's JSX props depend on the native event bubbling all the way
  // up to React's root listener). So press-and-hold detection is wired via native capture-phase
  // addEventListener instead of onTouchStart/onMouseDown JSX props — capture-phase listeners run
  // top-down before any bubble-phase stopPropagation() can block them.
  //
  // React Flow also takes pointer capture on the node for its own drag handling, which means a
  // "mouseup"/"touchend" fired at release time doesn't reliably bubble (or even dispatch) on
  // this node's own element anymore. So press-start is detected on the node itself, but the
  // move/end tracking that follows is done on `window` (capture phase) instead, which sees the
  // event regardless of which element the browser/React Flow considers its target.
  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;

    function endPress(event: Event) {
      const wasPending = pressTimerRef.current !== null;
      clearPressTimer();
      pressStartRef.current = null;
      window.removeEventListener("touchmove", handleWindowTouchMove, { capture: true });
      window.removeEventListener("touchend", endPress, { capture: true });
      window.removeEventListener("touchcancel", endPress, { capture: true });
      window.removeEventListener("mousemove", handleWindowMouseMove, { capture: true });
      window.removeEventListener("mouseup", endPress, { capture: true });
      // Released before the long-press fired, without dragging: a plain click or tap. With a
      // mouse that opens the node's settings; on a touch screen it only reminds how to.
      if (wasPending && !firedRef.current) {
        if (event.type === "mouseup") openDetails(id);
        else if (event.type === "touchend") flashTapHint();
      }
    }

    function movePress(x: number, y: number) {
      const start = pressStartRef.current;
      if (!start) return;
      if (Math.abs(x - start.x) > MOVE_CANCEL_PX || Math.abs(y - start.y) > MOVE_CANCEL_PX) {
        clearPressTimer();
      }
    }

    function handleWindowTouchMove(event: TouchEvent) {
      const touch = event.touches[0];
      if (touch) movePress(touch.clientX, touch.clientY);
    }
    function handleWindowMouseMove(event: MouseEvent) {
      movePress(event.clientX, event.clientY);
    }

    function startPress(x: number, y: number) {
      pressStartRef.current = { x, y };
      firedRef.current = false;
      clearPressTimer();
      pressTimerRef.current = setTimeout(() => {
        firedRef.current = true;
        if (navigator.vibrate) navigator.vibrate(10);
        openDetails(id);
      }, LONG_PRESS_MS);
    }

    function handleTouchStart(event: TouchEvent) {
      const touch = event.touches[0];
      if (!touch) return;
      startPress(touch.clientX, touch.clientY);
      window.addEventListener("touchmove", handleWindowTouchMove, { capture: true, passive: true });
      window.addEventListener("touchend", endPress, { capture: true, passive: true });
      window.addEventListener("touchcancel", endPress, { capture: true, passive: true });
    }
    function handleMouseDown(event: MouseEvent) {
      if (event.button !== 0) return;
      startPress(event.clientX, event.clientY);
      window.addEventListener("mousemove", handleWindowMouseMove, { capture: true });
      window.addEventListener("mouseup", endPress, { capture: true });
    }

    node.addEventListener("touchstart", handleTouchStart, { capture: true, passive: true });
    node.addEventListener("mousedown", handleMouseDown, { capture: true });

    return () => {
      clearPressTimer();
      if (tapHintTimerRef.current) clearTimeout(tapHintTimerRef.current);
      node.removeEventListener("touchstart", handleTouchStart, { capture: true });
      node.removeEventListener("mousedown", handleMouseDown, { capture: true });
      window.removeEventListener("touchmove", handleWindowTouchMove, { capture: true });
      window.removeEventListener("touchend", endPress, { capture: true });
      window.removeEventListener("touchcancel", endPress, { capture: true });
      window.removeEventListener("mousemove", handleWindowMouseMove, { capture: true });
      window.removeEventListener("mouseup", endPress, { capture: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return (
    <div
      ref={rootRef}
      className={`relative w-[200px] rounded-card border bg-surface p-3 text-[12px] shadow-card transition-[border-color,box-shadow] ${
        selected ? "border-accent shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-accent)_22%,transparent)]" : "border-line-strong"
      }`}
      onContextMenu={(event: React.MouseEvent) => {
        event.preventDefault();
        openDetails(id);
      }}
    >
      {issue && (
        <span
          title={issue}
          aria-label={`Needs attention: ${issue}`}
          className="absolute -right-2 -top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full border-2 border-surface bg-warn text-[#1a1100]"
        >
          <TriangleAlert size={11} strokeWidth={2.5} />
        </span>
      )}

      {showTapHint && (
        <div
          role="tooltip"
          className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-20 w-max max-w-[180px] -translate-x-1/2 rounded-control border border-line-strong bg-surface px-2.5 py-1.5 text-center text-[11.5px] font-medium leading-snug text-text shadow-pop"
        >
          Press and hold to edit
        </div>
      )}

      {type !== "start" && <Handle type="target" position={Position.Left} className={HANDLE_CLASS} style={{ background: HANDLE_COLOR }} />}

      <div className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold">
        <span
          className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-[8px]"
          style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
        >
          <Icon size={15} />
        </span>
        <span className="truncate">{data.label || meta?.label}</span>
      </div>

      {hasBranchHandles ? (
        <div className="mt-2 flex flex-col gap-1.5">
          {branchItems.length === 0 && <p className="text-[11.5px] text-faint">{type === "logic" ? "No rules set" : "No branches set"}</p>}
          {branchItems.map((item) => (
            <div key={item.id} className="relative flex items-center justify-between gap-2 rounded-[7px] bg-surface-2 py-1 pl-2 pr-3 text-[11.5px] ring-1 ring-inset ring-line">
              <span className="truncate text-muted">{item.label}</span>
              <Handle
                type="source"
                position={Position.Right}
                id={item.id}
                className={`${HANDLE_CLASS} !right-[-18px] !top-1/2 !-translate-y-1/2`}
                style={{ background: type === "logic" ? LOGIC_HANDLE_COLOR : HANDLE_COLOR, position: "absolute" }}
              />
            </div>
          ))}
        </div>
      ) : (
        <p className="line-clamp-2 text-[11.5px] leading-snug text-muted">{previewText(data, type)}</p>
      )}

      {canAttachLogic && (
        <NodeTag color={hasLogicAttached ? LOGIC_HANDLE_COLOR : undefined}>
          {hasLogicAttached ? "Logic attached" : "Drag the bottom dot to attach Logic"}
        </NodeTag>
      )}

      {type === "ai" && data.maxReplies && (
        <NodeTag>
          Hands off after {data.maxReplies} {data.maxReplies === 1 ? "reply" : "replies"}
        </NodeTag>
      )}

      {type === "reply" && data.delaySeconds ? <NodeTag>Waits {data.delaySeconds}s before sending</NodeTag> : null}

      {type !== "handoff" && type !== "silentHandoff" && !hasBranchHandles && (
        <Handle type="source" position={Position.Right} className={HANDLE_CLASS} style={{ background: HANDLE_COLOR }} />
      )}

      {canAttachLogic && (
        <Handle
          type="source"
          position={Position.Bottom}
          id="logic"
          className={`${HANDLE_CLASS} !bottom-[-6px] !left-1/2 !-translate-x-1/2`}
          style={{ background: LOGIC_HANDLE_COLOR }}
        />
      )}
    </div>
  );
}

/** A one-line footnote on a node ("Logic attached", "Waits 5s before sending"). */
function NodeTag({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <div
      className="mt-1.5 flex items-center gap-1.5 rounded-[7px] px-2 py-1 text-[11px] font-medium"
      style={color ? { background: `color-mix(in srgb, ${color} 16%, transparent)`, color } : undefined}
    >
      <span className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${color ? "bg-current" : "bg-faint"}`} />
      <span className={color ? "" : "text-muted"}>{children}</span>
    </div>
  );
}
