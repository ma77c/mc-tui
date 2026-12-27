import { ACTIVITY_LABEL, dotColor, paneName } from "../activity";
import { type Activity, type Pane } from "../types";

interface MinimizedBarProps {
  panes: Pane[];
  activity: Record<string, Activity>;
  onRestore: (id: string) => void;
}

/** Bottom bar listing minimized panes as pills; clicking one brings it back. */
export default function MinimizedBar({ panes, activity, onRestore }: MinimizedBarProps) {
  if (panes.length === 0) return null;
  return (
    <div
      style={{
        zoom: "var(--ui-zoom)",
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "0 var(--pane-gap) var(--pane-gap)",
        overflowX: "auto",
        flexShrink: 0,
      }}
    >
      {panes.map((pane) => {
        const state = activity[pane.id] ?? "idle";
        const isClaude = pane.type === "claude";
        const label = isClaude ? ACTIVITY_LABEL[state] : null;
        const needsYou = isClaude && state === "waiting";
        return (
          <button
            key={pane.id}
            onClick={() => onRestore(pane.id)}
            title={`Restore ${paneName(pane)}`}
            className="minimized-pill"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              maxWidth: 240,
              height: 30,
              padding: "0 10px",
              borderRadius: 15,
              border: `1px solid ${needsYou ? "var(--danger)" : "var(--border)"}`,
              background: "var(--bg)",
              color: "var(--text)",
              fontSize: 14,
              flexShrink: 0,
            }}
          >
            <span
              className={isClaude && state === "busy" ? "mc-pulse" : undefined}
              style={{ width: 8, height: 8, borderRadius: "50%", flexShrink: 0, background: dotColor(pane, state) }}
            />
            <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: 500 }}>
              {paneName(pane)}
            </span>
            <span style={{ fontSize: 12, color: "var(--text-placeholder)", flexShrink: 0 }}>
              {label ?? (isClaude ? "Claude" : "Shell")}
            </span>
          </button>
        );
      })}
    </div>
  );
}
