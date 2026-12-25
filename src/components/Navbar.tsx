interface NavbarProps {
  onToggleSidebar: () => void;
  sidebarOpen: boolean;
  paneCount: number;
}

export default function Navbar({ onToggleSidebar, sidebarOpen, paneCount }: NavbarProps) {
  return (
    <div
      data-tauri-drag-region
      style={{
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

      <div style={{ flex: 1 }} />

      <div style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        WebkitAppRegion: "no-drag",
      } as React.CSSProperties}>
        <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
          {paneCount} {paneCount === 1 ? "pane" : "panes"}
        </span>
        <div style={{
          fontSize: 10,
          color: "var(--text-placeholder)",
          display: "flex",
          gap: 12,
        }}>
          <span><kbd style={kbdStyle}>Ctrl+Shift+N</kbd> claude</span>
          <span><kbd style={kbdStyle}>Ctrl+Shift+T</kbd> shell</span>
        </div>
      </div>
    </div>
  );
}

const kbdStyle: React.CSSProperties = {
  background: "var(--bg-secondary)",
  border: "1px solid var(--border)",
  borderRadius: 3,
  padding: "1px 4px",
  fontSize: 10,
  fontFamily: "inherit",
};
