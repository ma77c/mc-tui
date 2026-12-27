import { useCallback, useState } from "react";
import WindowControls from "./WindowControls";
import Settings from "./Settings";
import { type SizeControls } from "../types";

interface NavbarProps {
  onToggleSidebar: () => void;
  sidebarOpen: boolean;
  paneCount: number;
  busyCount: number;
  waitingCount: number;
  sizes: SizeControls;
}

export default function Navbar({ onToggleSidebar, sidebarOpen, paneCount, busyCount, waitingCount, sizes }: NavbarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  return (
    <div
      data-tauri-drag-region
      style={{
        zoom: "var(--ui-zoom)",
        position: "relative",
        height: "var(--navbar-height)",
        background: "var(--bg)",
        borderBottom: "1px solid var(--border)",
        display: "flex",
        alignItems: "center",
        padding: "0 12px",
        gap: 12,
        flexShrink: 0,
        WebkitAppRegion: "drag",
      } as React.CSSProperties}
    >
      <button
        onClick={onToggleSidebar}
        style={{
          background: "none",
          border: "none",
          color: sidebarOpen ? "var(--accent)" : "var(--text-secondary)",
          fontSize: 16,
          padding: "4px 6px",
          borderRadius: "var(--radius-sm)",
          WebkitAppRegion: "no-drag",
          display: "flex",
          alignItems: "center",
          letterSpacing: "1px",
        } as React.CSSProperties}
        title="Toggle sidebar"
      >
        |||
      </button>

      <span style={{
        fontWeight: 600,
        fontSize: 14,
        color: "var(--text)",
      }}>
        mc-tui
      </span>

      <div data-tauri-drag-region style={{ flex: 1, alignSelf: "stretch" }} />

      <div style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        WebkitAppRegion: "no-drag",
      } as React.CSSProperties}>
        {waitingCount > 0 && (
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--danger)" }}>
            {waitingCount} needs you
          </span>
        )}
        {busyCount > 0 && (
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--accent)" }}>
            {busyCount} working
          </span>
        )}
        <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
          {paneCount} {paneCount === 1 ? "pane" : "panes"}
        </span>
        <div style={{
          fontSize: 12,
          color: "var(--text-placeholder)",
          display: "flex",
          gap: 12,
        }}>
          <span><kbd style={kbdStyle}>Ctrl+Shift+N</kbd> claude</span>
          <span><kbd style={kbdStyle}>Ctrl+Shift+T</kbd> shell</span>
        </div>
        <button
          onClick={() => setSettingsOpen((o) => !o)}
          // Keep the panel's outside-click handler from closing it before this toggles.
          onMouseDown={(e) => e.stopPropagation()}
          title="Settings"
          aria-label="Settings"
          style={{
            background: settingsOpen ? "var(--bg-hover)" : "none",
            border: "none",
            borderRadius: "var(--radius-sm)",
            color: settingsOpen ? "var(--accent)" : "var(--text-secondary)",
            padding: 4,
            marginLeft: 4,
            display: "flex",
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
        <WindowControls />
      </div>
      {settingsOpen && <Settings onClose={closeSettings} sizes={sizes} />}
    </div>
  );
}

const kbdStyle: React.CSSProperties = {
  background: "var(--bg-secondary)",
  border: "1px solid var(--border)",
  borderRadius: 3,
  padding: "1px 4px",
  fontSize: 12,
  fontFamily: "inherit",
};
