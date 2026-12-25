import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";

const appWindow = getCurrentWindow();

export default function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    appWindow.isMaximized().then(setMaximized);
    const unlisten = appWindow.onResized(() => {
      appWindow.isMaximized().then(setMaximized);
    });
    return () => { unlisten.then((fn) => fn()); };
  }, []);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginLeft: 8 }}>
      <ControlButton label="Minimize" onClick={() => appWindow.minimize()}>
        <line x1="3" y1="8" x2="13" y2="8" />
      </ControlButton>
      <ControlButton
        label={maximized ? "Restore" : "Maximize"}
        onClick={() => appWindow.toggleMaximize()}
      >
        {maximized ? (
          <>
            <rect x="3" y="5.5" width="7.5" height="7.5" rx="1" />
            <path d="M5.5 5.5V4a1 1 0 0 1 1-1H12a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1h-1.5" />
          </>
        ) : (
          <rect x="3.5" y="3.5" width="9" height="9" rx="1" />
        )}
      </ControlButton>
      <ControlButton label="Close" onClick={() => appWindow.close()} danger>
        <path d="M4 4l8 8M12 4l-8 8" />
      </ControlButton>
    </div>
  );
}

interface ControlButtonProps {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}

function ControlButton({ label, onClick, danger, children }: ControlButtonProps) {
  const [hover, setHover] = useState(false);
  const background = hover ? (danger ? "var(--danger)" : "var(--border)") : "var(--bg-hover)";
  const color = hover && danger ? "#fff" : "var(--text)";

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      title={label}
      aria-label={label}
      style={{
        width: 24,
        height: 24,
        borderRadius: "50%",
        border: "none",
        background,
        color,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 0,
        transition: "background 120ms ease",
      }}
    >
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        {children}
      </svg>
    </button>
  );
}
