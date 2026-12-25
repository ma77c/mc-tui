import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import "@xterm/xterm/css/xterm.css";
import { type Pane } from "../types";

interface TerminalPaneProps {
  pane: Pane;
  isActive: boolean;
  fontSize: number;
  onFocus: () => void;
  onClose: () => void;
  onSpawned: (cwd: string) => void;
}

export default function TerminalPane({ pane, isActive, fontSize, onFocus, onClose, onSpawned }: TerminalPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const ptyIdRef = useRef<string | null>(null);
  // The process is started once per pane id; these let the mount effect read the
  // latest values without restarting the process when they change.
  const paneRef = useRef(pane);
  paneRef.current = pane;
  const fontSizeRef = useRef(fontSize);
  fontSizeRef.current = fontSize;
  const onSpawnedRef = useRef(onSpawned);
  onSpawnedRef.current = onSpawned;

  const syncSize = () => {
    const terminal = terminalRef.current;
    if (!terminal) return;
    try { fitAddonRef.current?.fit(); } catch { return; /* not laid out */ }
    if (ptyIdRef.current) {
      invoke("resize_pty", { id: ptyIdRef.current, cols: terminal.cols, rows: terminal.rows }).catch(() => {});
    }
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const { type, cwd, sessionId } = paneRef.current;

    const terminal = new Terminal({
      cursorBlink: true,
      cursorStyle: "bar",
      fontSize: fontSizeRef.current,
      fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
      theme: {
        background: "#ffffff",
        foreground: "#333333",
        cursor: "#333333",
        selectionBackground: "#b5d5ff",
        selectionForeground: "#000000",
        black: "#000000",
        red: "#c4265e",
        green: "#00a250",
        yellow: "#a07d00",
        blue: "#2f5af3",
        magenta: "#a550a7",
        cyan: "#0096ab",
        white: "#f0f0f0",
        brightBlack: "#808080",
        brightRed: "#f44747",
        brightGreen: "#17b217",
        brightYellow: "#c4a500",
        brightBlue: "#6871ff",
        brightMagenta: "#cf55cf",
        brightCyan: "#00bfbf",
        brightWhite: "#ffffff",
      },
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.open(containerRef.current);
    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;
    try { fitAddon.fit(); } catch { /* not laid out yet */ }

    let unlisten: (() => void) | null = null;
    let disposed = false;

    const spawnPty = async () => {
      try {
        const result: { id: string; cwd: string } = await invoke("spawn_pane", {
          kind: type,
          cwd: cwd ?? null,
          sessionId: sessionId ?? null,
          cols: terminal.cols,
          rows: terminal.rows,
        });
        // The pane may have unmounted while the process was starting.
        if (disposed) {
          invoke("close_pty", { id: result.id }).catch(() => {});
          return;
        }
        ptyIdRef.current = result.id;
        onSpawnedRef.current(result.cwd);
        // Resizes that happened while the process was starting had no PTY to go to.
        syncSize();

        const stopListening = await listen<number[]>(`pty-output-${result.id}`, (event) => {
          if (event.payload) {
            terminal.write(new Uint8Array(event.payload));
          }
        });
        if (disposed) {
          stopListening();
          return;
        }
        unlisten = stopListening;

        terminal.onData(async (data) => {
          if (ptyIdRef.current) {
            try {
              await invoke("write_pty", { id: ptyIdRef.current, data });
            } catch { /* pty closed */ }
          }
        });
      } catch (err) {
        terminal.writeln(`\x1b[31mFailed to start ${type}: ${err}\x1b[0m`);
      }
    };
    spawnPty();

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(containerRef.current);

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      if (unlisten) unlisten();
      if (ptyIdRef.current) {
        invoke("close_pty", { id: ptyIdRef.current }).catch(() => {});
        ptyIdRef.current = null;
      }
      terminal.dispose();
      terminalRef.current = null;
    };
  }, [pane.id]);

  useEffect(() => {
    const terminal = terminalRef.current;
    if (!terminal || terminal.options.fontSize === fontSize) return;
    terminal.options.fontSize = fontSize;
    syncSize();
  }, [fontSize]);

  useEffect(() => {
    if (isActive && terminalRef.current) {
      terminalRef.current.focus();
    }
  }, [isActive]);

  const isClaude = pane.type === "claude";
  const dirName = pane.cwd?.split("/").filter(Boolean).pop() ?? "/";

  return (
    <div
      onClick={onFocus}
      style={{
        height: "100%",
        minHeight: 0,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        background: "var(--bg)",
        borderRadius: "var(--radius)",
        border: `1.5px solid ${isActive ? "var(--border-focus)" : "var(--border)"}`,
        overflow: "hidden",
        transition: "border-color 150ms ease",
      }}
    >
      <div
        style={{
          height: 32,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 10px",
          background: "var(--bg-secondary)",
          borderBottom: "1px solid var(--border)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <span style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            flexShrink: 0,
            background: isClaude ? "var(--accent)" : "var(--success)",
          }} />
          <span style={{
            fontSize: 12,
            fontWeight: 500,
            color: isActive ? "var(--text)" : "var(--text-secondary)",
            whiteSpace: "nowrap",
          }}>
            {pane.title}
          </span>
          {pane.cwd && (
            <span
              title={pane.cwd}
              style={{
                fontSize: 11,
                color: "var(--text-placeholder)",
                marginLeft: 4,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {dirName}
            </span>
          )}
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          aria-label="Close pane"
          style={{
            background: "none",
            border: "none",
            color: "var(--text-placeholder)",
            fontSize: 15,
            lineHeight: 1,
            padding: "0 2px",
            borderRadius: 3,
          }}
        >
          ×
        </button>
      </div>
      <div ref={containerRef} style={{ flex: 1, minHeight: 0, overflow: "hidden" }} />
    </div>
  );
}
