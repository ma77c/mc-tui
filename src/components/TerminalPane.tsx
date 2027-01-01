import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { openUrl } from "@tauri-apps/plugin-opener";
import { TERMINAL_THEMES } from "../terminalThemes";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import "@xterm/xterm/css/xterm.css";
import { ACTIVITY_COLOR, ACTIVITY_LABEL, dotColor, paneName } from "../activity";
import { newId } from "../ids";
import { type Activity, type ActivitySource, type Pane, type PaneSessionReport, type Theme } from "../types";

interface TerminalPaneProps {
  pane: Pane;
  isActive: boolean;
  fontSize: number;
  theme: Theme;
  onFocus: () => void;
  onClose: () => void;
  onSpawned: (cwd: string) => void;
  onTitle: (title: string | undefined) => void;
  /** Claude panes: the session and permission mode the pane is now on. */
  onSession: (session: PaneSessionReport) => void;
  /** Claude panes: what Claude is doing, from hooks, its title, or an exit. */
  onActivity: (activity: "idle" | "busy" | "waiting", source: ActivitySource) => void;
  activity: Activity;
  /** Minimized, or another pane is zoomed. The process keeps running. */
  hidden: boolean;
  zoomed: boolean;
  onZoom: () => void;
  onMinimize: () => void;
}

/** A small icon button for the pane header. */
function HeaderButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onDoubleClick={(e) => e.stopPropagation()}
      aria-label={label}
      title={label}
      className="pane-header-button"
      style={{
        background: "none",
        border: "none",
        color: "var(--text-placeholder)",
        width: 20,
        height: 20,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 4,
        padding: 0,
      }}
    >
      {children}
    </button>
  );
}

const ICON = { width: 12, height: 12, viewBox: "0 0 12 12", fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

/** How long Claude's title must show idle before it overrides a stale "busy". */
const TITLE_IDLE_MS = 2500;


/** A shell that dies this soon after starting failed to start; keep it open. */
const QUICK_EXIT_MS = 2000;

/**
 * Whether a process that ended on its own should close its pane. Claude exits
 * 0 on `/exit`, so anything else is a crash or a startup failure. A shell's
 * `exit` passes on the last command's code, so any code counts, unless the
 * shell died right after starting.
 */
function closesPane(type: Pane["type"], code: number | null, ranMs: number): boolean {
  if (type === "claude") return code === 0;
  return code === 0 || ranMs >= QUICK_EXIT_MS;
}

/** Tidies a title set by the program: Claude Code prefixes a spinner glyph. */
function cleanTitle(raw: string): string | undefined {
  const title = raw.replace(/^[^\p{L}\p{N}]+/u, "").trim();
  return title && title !== "Claude Code" ? title : undefined;
}

/** Opens a web link from a terminal in the default browser. */
function openLink(uri: string) {
  if (!/^https?:\/\//i.test(uri)) return;
  openUrl(uri).catch((err) => console.error("openUrl failed", err));
}

export default function TerminalPane({ pane, isActive, fontSize, theme, onFocus, onClose, onSpawned, onTitle, onSession, onActivity, activity, hidden, zoomed, onZoom, onMinimize }: TerminalPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const ptyIdRef = useRef<string | null>(null);
  // Set when the process ended but the pane stayed open (crash, failed start).
  const [exit, setExit] = useState<{ code: number | null } | null>(null);
  // The process is started once per pane id; these let the mount effect read the
  // latest values without restarting the process when they change.
  const paneRef = useRef(pane);
  paneRef.current = pane;
  const fontSizeRef = useRef(fontSize);
  fontSizeRef.current = fontSize;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const onSpawnedRef = useRef(onSpawned);
  onSpawnedRef.current = onSpawned;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onSessionRef = useRef(onSession);
  onSessionRef.current = onSession;
  const onActivityRef = useRef(onActivity);
  onActivityRef.current = onActivity;
  const onTitleRef = useRef(onTitle);
  onTitleRef.current = onTitle;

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
      // Links the program marks itself (OSC 8), such as the ones Claude prints.
      linkHandler: { activate: (_event, uri) => openLink(uri), allowNonHttpProtocols: false },
      fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
      theme: TERMINAL_THEMES[themeRef.current],
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    // Plain URLs in the output.
    terminal.loadAddon(new WebLinksAddon((_event, uri) => openLink(uri)));
    terminal.open(containerRef.current);
    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;
    // Claude's title starts with a spinner while it works and "✳" when idle. If
    // it stays idle, Claude isn't busy, even if no Stop hook came (Esc).
    let titleIdleTimer: ReturnType<typeof setTimeout> | undefined;
    terminal.onTitleChange((raw) => {
      onTitleRef.current(cleanTitle(raw));
      if (type !== "claude") return;
      clearTimeout(titleIdleTimer);
      if (raw.startsWith("✳")) {
        titleIdleTimer = setTimeout(() => onActivityRef.current("idle", "title"), TITLE_IDLE_MS);
      }
    });
    try { fitAddon.fit(); } catch { /* not laid out yet */ }

    let disposed = false;
    const unlisteners: (() => void)[] = [];
    const track = (stop: () => void) => {
      if (disposed) stop();
      else unlisteners.push(stop);
    };

    // True while the process has ended and Enter would restart it.
    let exited = false;
    terminal.onData(async (data) => {
      if (exited) {
        if (data === "\r") {
          terminal.reset();
          spawnPty();
        }
        return;
      }
      if (ptyIdRef.current) {
        try {
          await invoke("write_pty", { id: ptyIdRef.current, data });
        } catch { /* pty closed */ }
      }
    });

    const stayExited = (message: string, code: number | null) => {
      exited = true;
      if (type === "claude") onActivityRef.current("idle", "exit");
      setExit({ code });
      // The dead program may have left the cursor mid-screen, hidden, or in the
      // alternate screen: reset those and write below everything it drew.
      terminal.write(`\x1b[0m\x1b[?25h\x1b[?1049l\x1b[${terminal.rows};1H\r\n`);
      terminal.writeln(`\x1b[2m${message ? message + " " : ""}Press Enter to restart, or Ctrl+Shift+W to close.\x1b[0m`);
    };

    const spawnPty = async () => {
      exited = false;
      setExit(null);
      const ptyId = newId();
      const stops: (() => void)[] = [];
      // Each listener can be stopped on exit and again on unmount; only once counts.
      const own = (unlisten: () => void) => {
        let done = false;
        const stop = () => { if (!done) { done = true; unlisten(); } };
        stops.push(stop);
        track(stop);
      };
      let startedAt = Date.now();
      try {
        // Subscribe before the process starts, so early output and a quick exit
        // aren't missed.
        own(await listen<number[]>(`pty-output-${ptyId}`, (event) => {
          if (event.payload) {
            terminal.write(new Uint8Array(event.payload));
          }
        }));
        own(await listen<{ code: number | null }>(`pty-exit-${ptyId}`, (event) => {
          const { code } = event.payload;
          if (closesPane(type, code, Date.now() - startedAt)) {
            onCloseRef.current();
            return;
          }
          // Keep the pane so the error stays readable; reap the dead process.
          stops.forEach((stop) => stop());
          invoke("close_pty", { id: ptyId }).catch(() => {});
          if (ptyIdRef.current === ptyId) ptyIdRef.current = null;
          stayExited(`Exited with code ${code ?? "unknown"}.`, code);
        }));
        own(await listen<PaneSessionReport>(
          `pty-session-${ptyId}`,
          (event) => {
            onSessionRef.current(event.payload);
            if (event.payload.activity) onActivityRef.current(event.payload.activity, "hook");
          },
        ));
        if (disposed) return;

        startedAt = Date.now();
        const result: { id: string; cwd: string } = await invoke("spawn_pane", {
          ptyId,
          kind: type,
          cwd: paneRef.current.cwd ?? cwd ?? null,
          sessionId: paneRef.current.sessionId ?? sessionId ?? null,
          permissionMode: paneRef.current.permissionMode ?? null,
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
      } catch (err) {
        stops.forEach((stop) => stop());
        terminal.writeln(`\x1b[31mFailed to start ${type}: ${err}\x1b[0m`);
        stayExited("", null);
      }
    };
    spawnPty();

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(containerRef.current);

    return () => {
      disposed = true;
      clearTimeout(titleIdleTimer);
      resizeObserver.disconnect();
      unlisteners.forEach((stop) => stop());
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
    if (terminalRef.current) terminalRef.current.options.theme = TERMINAL_THEMES[theme];
  }, [theme]);

  useEffect(() => {
    if (isActive && terminalRef.current) {
      terminalRef.current.focus();
    }
  }, [isActive]);

  const isClaude = pane.type === "claude";
  const label = isClaude ? ACTIVITY_LABEL[activity] : null;
  const needsYou = isClaude && activity === "waiting";

  return (
    <div
      onClick={onFocus}
      style={{
        height: "100%",
        minHeight: 0,
        minWidth: 0,
        display: hidden ? "none" : "flex",
        flexDirection: "column",
        background: "var(--bg)",
        borderRadius: "var(--radius)",
        border: `1.5px solid ${needsYou ? "var(--danger)" : isActive ? "var(--border-focus)" : "var(--border)"}`,
        overflow: "hidden",
        transition: "border-color 150ms ease",
      }}
    >
      <div
        onDoubleClick={onZoom}
        title="Double-click to zoom"
        style={{
          zoom: "var(--ui-zoom)",
          height: 36,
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
          <span
            className={isClaude && activity === "busy" ? "mc-pulse" : undefined}
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              flexShrink: 0,
              background: dotColor(pane, activity),
            }}
          />
          <span
            title={paneName(pane)}
            style={{
              fontSize: 14,
              fontWeight: 500,
              color: isActive ? "var(--text)" : "var(--text-secondary)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              minWidth: 0,
            }}
          >
            {paneName(pane)}
          </span>
          <span style={{
            fontSize: 12,
            fontWeight: 500,
            color: "var(--text-placeholder)",
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}>
            {isClaude ? "Claude" : "Shell"}
          </span>
          {label && !exit && (
            <span style={{
              fontSize: 12,
              fontWeight: 600,
              color: ACTIVITY_COLOR[activity],
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}>
              {label}
            </span>
          )}
          {exit && (
            <span style={{
              fontSize: 12,
              fontWeight: 500,
              color: "var(--danger)",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}>
              {exit.code === null ? "stopped" : `exited ${exit.code}`}
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
          <HeaderButton label="Minimize (Ctrl+Shift+M)" onClick={onMinimize}>
            <svg {...ICON}><path d="M2.5 9h7" /></svg>
          </HeaderButton>
          <HeaderButton label={zoomed ? "Unzoom (Ctrl+Shift+Enter)" : "Zoom (Ctrl+Shift+Enter)"} onClick={onZoom}>
            {zoomed ? (
              <svg {...ICON}><path d="M5 1.5V5H1.5M7 10.5V7h3.5M5 5 1.5 1.5M7 7l3.5 3.5" /></svg>
            ) : (
              <svg {...ICON}><path d="M7.5 1.5h3v3M4.5 10.5h-3v-3M10.5 1.5 7 5M1.5 10.5 5 7" /></svg>
            )}
          </HeaderButton>
          <HeaderButton label="Close (Ctrl+Shift+W)" onClick={onClose}>
            <svg {...ICON}><path d="M3 3l6 6M9 3l-6 6" /></svg>
          </HeaderButton>
        </div>
      </div>
      <div ref={containerRef} style={{ flex: 1, minHeight: 0, overflow: "hidden" }} />
    </div>
  );
}
