import { useState, useCallback, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import TerminalPane from "./components/TerminalPane";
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
} from "./types";

const DEFAULT_FONT_SIZE = 13;
const MIN_FONT_SIZE = 8;
const MAX_FONT_SIZE = 32;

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
    activePaneId: panes.some((p) => p.id === s.activePaneId) ? s.activePaneId! : panes[0].id,
    sidebarOpen: s.sidebarOpen === true,
    todos: Array.isArray(s.todos) ? s.todos : [],
    fontSize: clampFont(typeof s.fontSize === "number" ? s.fontSize : DEFAULT_FONT_SIZE),
  };
}

/** Shows a desktop notification, asking for permission the first time. */
async function notify(title: string, body: string) {
  try {
    let granted = await isPermissionGranted();
    if (!granted) granted = (await requestPermission()) === "granted";
    if (granted) sendNotification({ title, body });
  } catch { /* notifications unavailable */ }
}

function clampFont(size: number) {
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, size));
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
    const state: SavedState = { version: 1, panes, activePaneId, sidebarOpen, todos, fontSize };
    invoke("save_state", { state }).catch((err) => console.error("save_state failed", err));
  }, [loaded, panes, activePaneId, sidebarOpen, todos, fontSize]);

  const addPane = useCallback((type: PaneKind) => {
    const pane = makePane(type, panesRef.current);
    setPanes((prev) => [...prev, pane]);
    setActivePaneId(pane.id);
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
    if (activeRef.current === id) {
      setActivePaneId(next[Math.min(index, next.length - 1)].id);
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
        if (e.ctrlKey && !e.altKey && (e.code === "Equal" || e.code === "NumpadAdd")) {
          setFontSize((s) => clampFont(s + 1));
          return true;
        }
        if (e.ctrlKey && !e.altKey && (e.code === "Minus" || e.code === "NumpadSubtract")) {
          setFontSize((s) => clampFont(s - 1));
          return true;
        }
        if (e.ctrlKey && !e.altKey && !e.shiftKey && (e.code === "Digit0" || e.code === "Numpad0")) {
          setFontSize(DEFAULT_FONT_SIZE);
          return true;
        }
        if (e.altKey && !e.ctrlKey && !e.shiftKey && e.key.startsWith("Arrow")) {
          const list = panesRef.current;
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
  }, [addPane, removePane]);

  const cols = gridColumns(panes.length);
  const rows = Math.max(1, Math.ceil(panes.length / cols));

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Navbar
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        sidebarOpen={sidebarOpen}
        paneCount={panes.length}
        busyCount={panes.filter((p) => activity[p.id] === "busy").length}
        waitingCount={panes.filter((p) => activity[p.id] === "waiting").length}
      />
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        <Sidebar open={sidebarOpen} todos={todos} onChange={setTodos} />
        <div
          style={{
            flex: 1,
            padding: "var(--pane-gap)",
            overflow: "hidden",
            display: "grid",
            gap: "var(--pane-gap)",
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          }}
        >
          {loaded && panes.map((pane) => (
            <TerminalPane
              key={pane.id}
              pane={pane}
              isActive={pane.id === activePaneId}
              fontSize={fontSize}
              onFocus={() => setActivePaneId(pane.id)}
              onClose={() => removePane(pane.id)}
              onSpawned={(cwd) => setPaneCwd(pane.id, cwd)}
              onTitle={(title) => setPaneTermTitle(pane.id, title)}
              onSession={(session) => setPaneSession(pane.id, session)}
              onActivity={(next, source) => reportActivity(pane.id, next, source)}
              activity={activity[pane.id] ?? "idle"}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
