import { useState, useCallback, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import TerminalPane from "./components/TerminalPane";
import MinimizedBar from "./components/MinimizedBar";
import { newId } from "./ids";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import {
  type Activity,
  type ActivitySource,
  type Pane,
  type PaneKind,
  type PaneSessionReport,
  type SavedState,
  type TodoItem,
  type Theme,
} from "./types";

const DEFAULT_FONT_SIZE = 13;
const MIN_FONT_SIZE = 8;
const MAX_FONT_SIZE = 32;
// Scale of the app's own interface (top bar, pane headers, bottom bar), not the terminals.
const MIN_UI_SCALE = 0.8;
const MAX_UI_SCALE = 2;

type Direction = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";

function makePane(type: PaneKind, existing: Pane[]): Pane {
  const label = type === "claude" ? "Claude" : "Shell";
  const used = existing
    .filter((p) => p.type === type)
    .map((p) => Number(p.title.match(/(\d+)$/)?.[1] ?? 0));
  return {
    id: newId(),
    type,
    title: `${label} ${Math.max(0, ...used) + 1}`,
    sessionId: type === "claude" ? newId() : undefined,
  };
}

function restore(saved: unknown): SavedState | null {
  const s = saved as Partial<SavedState> | null;
  if (!s || s.version !== 1 || !Array.isArray(s.panes)) return null;
  const panes = s.panes.filter(
    (p): p is Pane => typeof p?.id === "string" && (p.type === "claude" || p.type === "shell"),
  );
  if (panes.length === 0) return null;
  return {
    version: 1,
    panes,
    activePaneId: panes.some((p) => p.id === s.activePaneId && !p.minimized)
      ? s.activePaneId!
      : panes.find((p) => !p.minimized)?.id ?? "",
    sidebarOpen: s.sidebarOpen === true,
    todos: Array.isArray(s.todos) ? s.todos : [],
    fontSize: clampFont(typeof s.fontSize === "number" ? s.fontSize : DEFAULT_FONT_SIZE),
    uiScale: clampScale(typeof s.uiScale === "number" ? s.uiScale : 1),
    theme: s.theme === "dark" || s.theme === "light" ? s.theme : undefined,
    zoomedPaneId: typeof s.zoomedPaneId === "string" ? s.zoomedPaneId : undefined,
  };
}

/** Panes shown in the grid: not minimized, and only the zoomed one if any. */
function visiblePanes(panes: Pane[], zoomedPaneId: string): Pane[] {
  const shown = panes.filter((p) => !p.minimized);
  const zoomed = shown.find((p) => p.id === zoomedPaneId);
  return zoomed ? [zoomed] : shown;
}

/** Shows a desktop notification, asking for permission the first time. */
async function notify(title: string, body: string) {
  try {
    let granted = await isPermissionGranted();
    if (!granted) granted = (await requestPermission()) === "granted";
    if (granted) sendNotification({ title, body });
  } catch { /* notifications unavailable */ }
}

/** The desktop's light/dark preference, used until the user picks one. */
function systemTheme(): Theme {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function clampFont(size: number) {
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, size));
}

/** Clamps the interface scale and rounds it to one decimal, so steps stay exact. */
function clampScale(scale: number) {
  return Math.round(Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, scale)) * 10) / 10;
}

function gridColumns(count: number) {
  return count <= 1 ? 1 : 2;
}

/** Index of the pane next to `index` in the grid, or null at an edge. */
function neighbor(index: number, count: number, direction: Direction): number | null {
  const cols = gridColumns(count);
  const row = Math.floor(index / cols);
  const col = index % cols;
  const lastRow = Math.floor((count - 1) / cols);
  switch (direction) {
    case "ArrowLeft":
      return col > 0 ? index - 1 : null;
    case "ArrowRight":
      return col < cols - 1 && index + 1 < count ? index + 1 : null;
    case "ArrowUp":
      return row > 0 ? index - cols : null;
    case "ArrowDown":
      if (index + cols < count) return index + cols;
      // A short last row: drop to its last pane rather than doing nothing.
      return row < lastRow ? count - 1 : null;
  }
}

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [panes, setPanes] = useState<Pane[]>([]);
  const [activePaneId, setActivePaneId] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE);
  const [uiScale, setUiScale] = useState(1);
  const [theme, setTheme] = useState<Theme>(systemTheme);
  const toggleTheme = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const changeFont = useCallback((delta: number | null) => {
    setFontSize((s) => (delta === null ? DEFAULT_FONT_SIZE : clampFont(s + delta)));
  }, []);
  const changeScale = useCallback((delta: number | null) => {
    setUiScale((s) => (delta === null ? 1 : clampScale(s + delta)));
  }, []);

  // Chrome elements read this through `zoom: var(--ui-zoom)`.
  useEffect(() => {
    document.documentElement.style.setProperty("--ui-zoom", String(uiScale));
  }, [uiScale]);
  const [zoomedPaneId, setZoomedPaneId] = useState("");
  const zoomRef = useRef(zoomedPaneId);
  zoomRef.current = zoomedPaneId;

  // Not saved: what each Claude pane is doing, by pane id.
  const [activity, setActivity] = useState<Record<string, Activity>>({});
  const activityRef = useRef(activity);
  activityRef.current = activity;

  const panesRef = useRef(panes);
  panesRef.current = panes;
  const activeRef = useRef(activePaneId);
  activeRef.current = activePaneId;

  useEffect(() => {
    invoke("load_state")
      .catch(() => null)
      .then((saved) => {
        const state = restore(saved);
        if (state) {
          setPanes(state.panes);
          setActivePaneId(state.activePaneId);
          setSidebarOpen(state.sidebarOpen);
          setTodos(state.todos);
          setFontSize(state.fontSize);
          setUiScale(state.uiScale ?? 1);
          if (state.theme) setTheme(state.theme);
          setZoomedPaneId(state.zoomedPaneId ?? "");
        } else {
          const first = makePane("claude", []);
          setPanes([first]);
          setActivePaneId(first.id);
        }
        setLoaded(true);
      });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const state: SavedState = {
      version: 1, panes, activePaneId, sidebarOpen, todos, fontSize, uiScale, theme,
      zoomedPaneId: zoomedPaneId || undefined,
    };
    invoke("save_state", { state }).catch((err) => console.error("save_state failed", err));
  }, [loaded, panes, activePaneId, sidebarOpen, todos, fontSize, uiScale, theme, zoomedPaneId]);

  const addPane = useCallback((type: PaneKind) => {
    const pane = makePane(type, panesRef.current);
    setPanes((prev) => [...prev, pane]);
    setActivePaneId(pane.id);
    setZoomedPaneId(""); // show the new pane
  }, []);

  const toggleZoom = useCallback((id: string) => {
    setZoomedPaneId((z) => (z === id ? "" : id));
    setActivePaneId(id);
  }, []);

  /** Hides a pane in the bottom bar and moves focus to the nearest shown pane. */
  const minimizePane = useCallback((id: string) => {
    const list = panesRef.current;
    const index = list.findIndex((p) => p.id === id);
    if (index < 0) return;
    const next = list.map((p) => (p.id === id ? { ...p, minimized: true } : p));
    setPanes(next);
    if (zoomRef.current === id) setZoomedPaneId("");
    if (activeRef.current === id) {
      const shown = next.filter((p) => !p.minimized);
      const after = next.slice(index + 1).find((p) => !p.minimized);
      setActivePaneId((after ?? shown[shown.length - 1])?.id ?? "");
    }
  }, []);

  const restorePane = useCallback((id: string) => {
    setPanes((prev) => prev.map((p) => (p.id === id ? { ...p, minimized: false } : p)));
    setZoomedPaneId("");
    setActivePaneId(id);
  }, []);

  const removePane = useCallback((id: string) => {
    const prev = panesRef.current;
    const index = prev.findIndex((p) => p.id === id);
    const next = prev.filter((p) => p.id !== id);
    if (next.length === 0) {
      const fresh = makePane("claude", []);
      setPanes([fresh]);
      setActivePaneId(fresh.id);
      return;
    }
    setPanes(next);
    if (zoomRef.current === id) setZoomedPaneId("");
    if (activeRef.current === id) {
      const shown = next.filter((p) => !p.minimized);
      const after = next.slice(index).find((p) => !p.minimized);
      setActivePaneId((after ?? shown[shown.length - 1])?.id ?? "");
    }
  }, []);

  const setPaneCwd = useCallback((id: string, cwd: string) => {
    setPanes((prev) =>
      prev.some((p) => p.id === id && p.cwd !== cwd)
        ? prev.map((p) => (p.id === id ? { ...p, cwd } : p))
        : prev,
    );
  }, []);

  const setPaneTermTitle = useCallback((id: string, termTitle: string | undefined) => {
    setPanes((prev) =>
      prev.some((p) => p.id === id && p.termTitle !== termTitle)
        ? prev.map((p) => (p.id === id ? { ...p, termTitle } : p))
        : prev,
    );
  }, []);

  const setPaneSession = useCallback(
    (id: string, session: PaneSessionReport) => {
      const permissionMode = session.permissionMode ?? undefined;
      setPanes((prev) =>
        prev.some(
          (p) =>
            p.id === id &&
            p.type === "claude" &&
            (p.sessionId !== session.sessionId || (permissionMode && p.permissionMode !== permissionMode)),
        )
          ? prev.map((p) =>
              p.id === id
                ? { ...p, sessionId: session.sessionId, permissionMode: permissionMode ?? p.permissionMode }
                : p,
            )
          : prev,
      );
    },
    [],
  );

  /**
   * Applies an activity report. Hooks are the source of truth. Claude's title
   * only clears a stale "busy" (a turn interrupted with Esc sends no Stop). An
   * exit resets to idle. A turn that ends while the pane is out of view becomes
   * "done"; "done" and "needs you" out of view also raise a notification.
   */
  const reportActivity = useCallback(
    (id: string, next: "idle" | "busy" | "waiting", source: ActivitySource) => {
      const current = activityRef.current[id] ?? "idle";
      if (source === "title" && current !== "busy") return;
      const inView = id === activeRef.current && document.hasFocus();
      let value: Activity = next;
      if (next === "idle" && source !== "exit") {
        if (current === "done") value = "done";
        else if ((current === "busy" || current === "waiting") && !inView) value = "done";
      }
      if (value === current) return;
      activityRef.current = { ...activityRef.current, [id]: value };
      setActivity(activityRef.current);

      if (!inView && (value === "waiting" || value === "done")) {
        const pane = panesRef.current.find((p) => p.id === id);
        const name = pane?.termTitle ?? pane?.title ?? "Claude";
        notify(name, value === "waiting" ? "Claude needs your input" : "Claude finished");
      }
    },
    [],
  );

  // Looking at a pane clears its "done".
  useEffect(() => {
    const clearDone = () => {
      const id = activeRef.current;
      if (activityRef.current[id] === "done" && document.hasFocus()) {
        activityRef.current = { ...activityRef.current, [id]: "idle" };
        setActivity(activityRef.current);
      }
    };
    clearDone();
    window.addEventListener("focus", clearDone);
    return () => window.removeEventListener("focus", clearDone);
  }, [activePaneId]);

  // Capture phase, so app shortcuts win over the focused terminal, which would
  // otherwise consume the keys and send them to the shell.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const handled = (() => {
        if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === "KeyN") {
          addPane("claude");
          return true;
        }
        if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === "KeyT") {
          addPane("shell");
          return true;
        }
        if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === "KeyW") {
          if (activeRef.current) removePane(activeRef.current);
          return true;
        }
        if (e.ctrlKey && e.shiftKey && !e.altKey && (e.code === "Enter" || e.code === "NumpadEnter")) {
          if (activeRef.current) toggleZoom(activeRef.current);
          return true;
        }
        if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === "KeyM") {
          if (activeRef.current) minimizePane(activeRef.current);
          return true;
        }
        if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === "KeyL") {
          toggleTheme();
          return true;
        }
        if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === "Equal") {
          changeScale(0.1);
          return true;
        }
        if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === "Minus") {
          changeScale(-0.1);
          return true;
        }
        if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === "Digit0") {
          changeScale(null);
          return true;
        }
        if (e.ctrlKey && !e.altKey && !e.shiftKey && (e.code === "Equal" || e.code === "NumpadAdd")) {
          changeFont(1);
          return true;
        }
        if (e.ctrlKey && !e.altKey && !e.shiftKey && (e.code === "Minus" || e.code === "NumpadSubtract")) {
          changeFont(-1);
          return true;
        }
        if (e.ctrlKey && !e.altKey && !e.shiftKey && (e.code === "Digit0" || e.code === "Numpad0")) {
          changeFont(null);
          return true;
        }
        if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.startsWith("Arrow")) {
          const list = visiblePanes(panesRef.current, zoomRef.current);
          const index = list.findIndex((p) => p.id === activeRef.current);
          const target = index < 0 ? null : neighbor(index, list.length, e.key as Direction);
          if (target !== null) setActivePaneId(list[target].id);
          return true;
        }
        return false;
      })();
      if (handled) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [addPane, removePane, toggleZoom, minimizePane, changeFont, changeScale, toggleTheme]);

  const shown = visiblePanes(panes, zoomedPaneId);
  const shownIds = new Set(shown.map((p) => p.id));
  const zoomed = shown.length === 1 && shown[0].id === zoomedPaneId;
  const cols = gridColumns(shown.length);
  const rows = Math.max(1, Math.ceil(shown.length / cols));

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Navbar
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        sidebarOpen={sidebarOpen}
        paneCount={panes.length}
        busyCount={panes.filter((p) => activity[p.id] === "busy").length}
        waitingCount={panes.filter((p) => activity[p.id] === "waiting").length}
        sizes={{ fontSize, defaultFontSize: DEFAULT_FONT_SIZE, uiScale, changeFont, changeScale }}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        <Sidebar open={sidebarOpen} todos={todos} onChange={setTodos} />
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <div
          style={{
            flex: 1,
            minHeight: 0,
            padding: "var(--pane-gap)",
            overflow: "hidden",
            display: "grid",
            gap: "var(--pane-gap)",
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          }}
        >
          {loaded && shown.length === 0 && (
            <div style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--text-secondary)",
              fontSize: 13,
              zoom: "var(--ui-zoom)",
            }}>
              All panes are minimized. Click one below to bring it back.
            </div>
          )}
          {/* Every pane stays mounted, hidden or not: unmounting would end its process. */}
          {loaded && panes.map((pane) => (
            <TerminalPane
              key={pane.id}
              pane={pane}
              isActive={pane.id === activePaneId}
              fontSize={fontSize}
              theme={theme}
              onFocus={() => setActivePaneId(pane.id)}
              onClose={() => removePane(pane.id)}
              onSpawned={(cwd) => setPaneCwd(pane.id, cwd)}
              onTitle={(title) => setPaneTermTitle(pane.id, title)}
              onSession={(session) => setPaneSession(pane.id, session)}
              onActivity={(next, source) => reportActivity(pane.id, next, source)}
              activity={activity[pane.id] ?? "idle"}
              hidden={!shownIds.has(pane.id)}
              zoomed={zoomed && pane.id === zoomedPaneId}
              onZoom={() => toggleZoom(pane.id)}
              onMinimize={() => minimizePane(pane.id)}
            />
          ))}
        </div>
        <MinimizedBar
          panes={panes.filter((p) => p.minimized)}
          activity={activity}
          onRestore={restorePane}
        />
        </div>
      </div>
    </div>
  );
}
