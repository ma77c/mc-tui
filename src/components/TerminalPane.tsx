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
  onFocus: () => void;
  onClose: () => void;
}

export default function TerminalPane({ pane, isActive, onFocus, onClose }: TerminalPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const ptyIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const terminal = new Terminal({
      cursorBlink: true,
      cursorStyle: "bar",
      fontSize: 13,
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
    setTimeout(() => fitAddon.fit(), 0);

    terminalRef.current = terminal;

    let unlisten: (() => void) | null = null;

    const spawnPty = async () => {
      try {
        const cols = terminal.cols;
        const rows = terminal.rows;
        const cmd = pane.type === "claude" ? "spawn_claude" : "spawn_shell";
        const result: { id: string } = await invoke(cmd, { cols, rows });
        ptyIdRef.current = result.id;

        unlisten = await listen<number[]>(`pty-output-${result.id}`, (event) => {
          if (terminal && event.payload) {
            terminal.write(new Uint8Array(event.payload));
          }
        });

        terminal.onData(async (data) => {
          if (ptyIdRef.current) {
            try {
              await invoke("write_pty", { id: ptyIdRef.current, data });
            } catch { /* pty closed */ }
          }
        });
      } catch (err) {
        terminal.writeln(`\x1b[31mFailed to start ${pane.type}: ${err}\x1b[0m`);
      }
    };
    spawnPty();

    const resizeObserver = new ResizeObserver(() => {
      try {
        fitAddon.fit();
        if (ptyIdRef.current) {
          invoke("resize_pty", {
            id: ptyIdRef.current,
            cols: terminal.cols,
            rows: terminal.rows,
          }).catch(() => {});
        }
      } catch { /* not visible */ }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      if (unlisten) unlisten();
      if (ptyIdRef.current) {
        invoke("close_pty", { id: ptyIdRef.current }).catch(() => {});
        ptyIdRef.current = null;
      }
      terminal.dispose();
    };
  }, [pane.type, pane.id]);

  useEffect(() => {
    if (isActive && terminalRef.current) {
      terminalRef.current.focus();
    }
  }, [isActive]);

  const isClaude = pane.type === "claude";

  return (
    <div
      onClick={onFocus}
      style={{
        height: "100%",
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
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: isClaude ? "var(--accent)" : "var(--success)",
          }} />
          <span style={{
            fontSize: 12,
            fontWeight: 500,
            color: isActive ? "var(--text)" : "var(--text-secondary)",
          }}>
            {pane.title}
          </span>
          <span style={{
            fontSize: 10,
            color: "var(--text-placeholder)",
            marginLeft: 4,
          }}>
            {isClaude ? "claude session" : "bash"}
          </span>
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); onClose(); }}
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
      <div ref={containerRef} style={{ flex: 1, overflow: "hidden" }} />
    </div>
  );
}
