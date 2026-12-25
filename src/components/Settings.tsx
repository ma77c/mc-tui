import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { type AppConfig } from "../types";

interface SettingsProps {
  onClose: () => void;
}

export default function Settings({ onClose }: SettingsProps) {
  const [directory, setDirectory] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    invoke<AppConfig>("get_config").then((config) => setDirectory(config.defaultDirectory ?? ""));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [onClose]);

  const save = async () => {
    const value = directory.trim();
    try {
      await invoke("set_config", { config: { defaultDirectory: value || null } });
      setError(null);
      setSaved(true);
    } catch (err) {
      setError(String(err));
      setSaved(false);
    }
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Settings"
      style={{
        position: "absolute",
        top: "calc(var(--navbar-height) - 4px)",
        right: 12,
        width: 340,
        background: "var(--bg)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius)",
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.12)",
        padding: 16,
        zIndex: 10,
        WebkitAppRegion: "no-drag",
      } as React.CSSProperties}
    >
      <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 14 }}>Settings</div>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label style={{ display: "block", fontSize: 12, fontWeight: 500, marginBottom: 6 }}>
          Default directory
        </label>
        <input
          autoFocus
          value={directory}
          onChange={(e) => { setDirectory(e.target.value); setSaved(false); }}
          placeholder="~ (home)"
          spellCheck={false}
          style={{
            width: "100%",
            padding: "7px 10px",
            border: `1px solid ${error ? "var(--danger)" : "var(--border)"}`,
            borderRadius: "var(--radius-sm)",
            fontSize: 13,
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            outline: "none",
            background: "var(--bg-secondary)",
            color: "var(--text)",
          }}
        />
        <div style={{ fontSize: 11, marginTop: 6, minHeight: 16, color: error ? "var(--danger)" : "var(--text-secondary)" }}>
          {error ?? (saved ? "Saved. New panes will open here." : "Where new Claude and shell panes start. Supports ~.")}
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "none",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-sm)",
              padding: "6px 12px",
              fontSize: 12,
              color: "var(--text)",
            }}
          >
            Close
          </button>
          <button
            type="submit"
            style={{
              background: "var(--accent)",
              color: "#fff",
              border: "none",
              borderRadius: "var(--radius-sm)",
              padding: "6px 14px",
              fontSize: 12,
              fontWeight: 500,
            }}
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
